import fs from 'node:fs';
import path from 'node:path';
import { Bot, InlineKeyboardBuilder } from 'node-telegram-bot-api';
import { fromPath } from 'node-telegram-bot-api/node';
import type { EpisodeMetadata } from '@stickman/shared';
import { config } from '../config.js';
import {
  applyApprovalDecision,
  attachDenialFeedback,
  buildDefaultMetadata,
  getEpisodeRow,
  markPendingApproval,
  updateEpisodeMetadata,
} from './approvalService.js';
import { logger } from './logger.js';
import { getEffectiveSecret } from './settingsStore.js';

interface PendingFeedback {
  episodeId: string;
  lessonId: string;
  createdAt: number;
  autoStartTimer?: ReturnType<typeof setTimeout>;
}

interface PendingMetadataEdit {
  episodeId: string;
  createdAt: number;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatApprovalCaption(
  partNumber: number,
  metadata: EpisodeMetadata,
  revisionCount = 0,
  improvementNote?: string | null,
  isFinalPart = false
): string {
  const tagsLine = [
    ...metadata.hashtags,
    ...metadata.tags.map((t) => `#${t.replace(/\s+/g, '')}`),
  ]
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .slice(0, 10)
    .join(' ');

  const versionLabel = `v${revisionCount + 1}`;
  const partBadge = isFinalPart ? `Part ${partNumber} • Final Part` : `Part ${partNumber}`;
  const header = `<b>${partBadge} (${versionLabel}) — Ready for Approval</b>\n\n`;
  const titleLine = `<b>Title:</b> ${escapeHtml(metadata.title)}\n`;
  const seoLine = metadata.seo
    ? `<b>VidIQ SEO:</b> ${metadata.seo.overall}/100 (Title ${metadata.seo.titleScore} · Desc ${metadata.seo.descriptionScore} · Tags ${metadata.seo.tagsScore})\n`
    : '';
  const improvementLine =
    revisionCount > 0 && improvementNote
      ? `<b>Improvements (${versionLabel}):</b> ${escapeHtml(improvementNote.slice(0, 140))}\n`
      : '';
  const tagsBlock = tagsLine ? `\n<b>Tags:</b> ${escapeHtml(tagsLine)}` : '';

  const maxDescLen = Math.max(
    90,
    980 - header.length - titleLine.length - seoLine.length - improvementLine.length - tagsBlock.length - 20
  );
  const descRaw = metadata.description.trim();
  const descTrimmed =
    descRaw.length > maxDescLen ? `${descRaw.slice(0, maxDescLen - 3)}...` : descRaw;
  const descLine = `<b>Description:</b> ${escapeHtml(descTrimmed)}\n`;

  return `${header}${titleLine}${seoLine}${improvementLine}${descLine}${tagsBlock}`.slice(0, 1024);
}

class TelegramApprovalBot {
  private bot: Bot | null = null;
  private pollingPromise: Promise<void> | null = null;
  private activeToken = '';
  private polling = false;
  private lastError: string | null = null;
  private pendingFeedbackByChat = new Map<string, PendingFeedback>();
  private pendingMetadataByChat = new Map<string, PendingMetadataEdit>();

  isPolling(): boolean {
    return this.polling;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  async stopPolling(): Promise<void> {
    if (this.bot) {
      try {
        this.bot.stop();
        if (this.pollingPromise) {
          await this.pollingPromise.catch(() => {});
        }
        await this.bot.close().catch(() => {});
      } catch {
        // ignore stop errors
      }
      this.bot = null;
      this.pollingPromise = null;
    }
    this.polling = false;
    this.activeToken = '';
  }

  async startOrReloadPolling(): Promise<{ polling: boolean; error: string | null }> {
    const token = getEffectiveSecret('telegram_bot_token', config.telegramBotToken);
    if (!token) {
      await this.stopPolling();
      this.lastError = null;
      return { polling: false, error: null };
    }

    if (this.bot && this.polling && this.activeToken === token) {
      return { polling: true, error: null };
    }

    await this.stopPolling();

    try {
      const bot = new Bot(token);
      this.attachMiddleware(bot);

      await bot.init();
      await bot.api.deleteWebhook({ drop_pending_updates: false }).catch(() => {});

      this.bot = bot;
      this.activeToken = token;
      this.polling = true;
      this.lastError = null;
      let conflictCount = 0;

      this.pollingPromise = bot
        .startPolling(undefined, {
          timeout: 5,
          retry: true,
          retryDelayMs: 2500,
          conflictRetryDelayMs: 4000,
          maxConflictRetries: 25,
          onError: (err: unknown) => {
            const msg = err instanceof Error ? err.message : String(err);
            this.lastError = msg;
            if (/409/.test(msg)) {
              conflictCount += 1;
              // Suppress transient 409 during hot-reload handoff; only warn if persistent
              if (conflictCount === 3) {
                logger.log(
                  'telegram_approval',
                  'Telegram polling waiting for previous poller session to release (409 conflict)...',
                  'warn'
                );
              }
              return;
            }
            conflictCount = 0;
            logger.log('telegram_approval', `Telegram polling error: ${msg}`, 'warn');
          },
        })
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err);
          this.lastError = msg;
          this.polling = false;
          logger.log('telegram_approval', `Telegram polling stopped: ${msg}`, 'error');
        });

      logger.log(
        'telegram_approval',
        `Telegram Bot long-polling active (@${bot.botInfo?.username || 'bot'}, no public webhook required).`,
        'success',
        null,
        null,
        { refresh: true }
      );

      return { polling: true, error: null };
    } catch (err) {
      const message = (err as Error).message || 'Failed to initialize Telegram bot';
      this.lastError = message;
      this.polling = false;
      this.bot = null;
      this.pollingPromise = null;
      logger.log('telegram_approval', `Telegram polling init error: ${message}`, 'error');
      return { polling: false, error: message };
    }
  }

  private getConfiguredChatId(): string {
    return getEffectiveSecret('telegram_chat_id', config.telegramChatId);
  }

  private isAuthorizedChat(chatId: string): boolean {
    const configured = this.getConfiguredChatId();
    if (!configured) return false;
    return configured === chatId;
  }

  private attachMiddleware(bot: Bot): void {
    bot.catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      logger.log('telegram_approval', `Telegram handler error: ${msg}`, 'error');
    });

    bot.on('callback_query', async (ctx) => {
      const query = ctx.callbackQuery;
      if (!query) return;

      const data = query.data || '';
      const chatId = query.message?.chat?.id ? String(query.message.chat.id) : '';
      const messageId = query.message?.message_id;
      const actor = query.from?.username
        ? `@${query.from.username}`
        : query.from?.first_name || 'Telegram User';

      if (!chatId || !this.isAuthorizedChat(chatId)) {
        logger.log(
          'telegram_approval',
          `Ignored callback_query from unauthorized chat (${chatId || 'unknown'}).`,
          'warn'
        );
        await ctx
          .answerCallbackQuery({
            text: 'Unauthorized chat ID. Check TELEGRAM_CHAT_ID in Studio Settings.',
            show_alert: true,
          })
          .catch(() => {});
        return;
      }

      const [prefix, op, episodeId] = data.split(':');
      if (prefix !== 'ap' || !op || !episodeId) {
        await ctx.answerCallbackQuery().catch(() => {});
        return;
      }

      try {
        if (op === 'sched') {
          const res = applyApprovalDecision({
            episodeId,
            action: 'approve_schedule',
            source: 'telegram',
            actor,
          });
          await ctx.answerCallbackQuery({ text: 'Approved & Scheduled!' });
          if (messageId) {
            await ctx.api
              .editMessageReplyMarkup({
                chat_id: chatId,
                message_id: messageId,
                reply_markup: new InlineKeyboardBuilder()
                  .text(`Approved & Scheduled (${actor})`, 'noop')
                  .build(),
              })
              .catch(() => {});
          }
          await ctx.api.sendMessage({
            chat_id: chatId,
            text: `<b>Part ${res.partNumber}</b> approved & scheduled. Uploading to YouTube...\nTime: <code>${res.timestamp}</code>`,
            parse_mode: 'HTML',
          });
          void import('./youtubeUploadService.js')
            .then((m) => m.uploadEpisodeToYouTube(episodeId, 'schedule'))
            .catch(() => {});
        } else if (op === 'pub') {
          const res = applyApprovalDecision({
            episodeId,
            action: 'approve_publish',
            source: 'telegram',
            actor,
          });
          await ctx.answerCallbackQuery({ text: 'Approved & Queued to Publish!' });
          if (messageId) {
            await ctx.api
              .editMessageReplyMarkup({
                chat_id: chatId,
                message_id: messageId,
                reply_markup: new InlineKeyboardBuilder()
                  .text(`Approved & Publish Now (${actor})`, 'noop')
                  .build(),
              })
              .catch(() => {});
          }
          await ctx.api.sendMessage({
            chat_id: chatId,
            text: `<b>Part ${res.partNumber}</b> approved for immediate publish. Uploading to YouTube...\nTime: <code>${res.timestamp}</code>`,
            parse_mode: 'HTML',
          });
          void import('./youtubeUploadService.js')
            .then((m) => m.uploadEpisodeToYouTube(episodeId, 'publish_now'))
            .catch(() => {});
        } else if (op === 'deny') {
          const prevFb = this.pendingFeedbackByChat.get(chatId);
          if (prevFb?.autoStartTimer) clearTimeout(prevFb.autoStartTimer);

          const res = applyApprovalDecision({
            episodeId,
            action: 'deny_improve',
            source: 'telegram',
            actor,
          });
          this.pendingMetadataByChat.delete(chatId);
          if (res.lessonId) {
            const autoStartTimer = setTimeout(() => {
              const current = this.pendingFeedbackByChat.get(chatId);
              if (current?.episodeId === episodeId) {
                this.pendingFeedbackByChat.delete(chatId);
                logger.log(
                  'telegram_approval',
                  `Auto-starting optimization re-render for Part ${res.partNumber} (no feedback note within 12s).`,
                  'info',
                  episodeId
                );
                void import('./orchestrator.js')
                  .then((m) => m.orchestrator.runEpisodePipeline(episodeId))
                  .catch(() => {});
              }
            }, 12_000);
            autoStartTimer.unref?.();

            this.pendingFeedbackByChat.set(chatId, {
              episodeId,
              lessonId: res.lessonId,
              createdAt: Date.now(),
              autoStartTimer,
            });
          }
          await ctx.answerCallbackQuery({
            text: 'Marked for optimization pass — starting in 12s (reply or tap Skip).',
          });
          if (messageId) {
            await ctx.api
              .editMessageReplyMarkup({
                chat_id: chatId,
                message_id: messageId,
                reply_markup: new InlineKeyboardBuilder()
                  .text(`Denied & Improving (${actor})`, 'noop')
                  .build(),
              })
              .catch(() => {});
          }
          await ctx.api.sendMessage({
            chat_id: chatId,
            text: `<b>Part ${res.partNumber}</b> marked <code>denied_retry</code> for an optimization pass (script preserved).\n\nReply within 12s with optional feedback for <b>Lessons</b>, or tap below to start immediately (otherwise auto-starts in 12s):`,
            parse_mode: 'HTML',
            reply_markup: new InlineKeyboardBuilder()
              .text('Start Now (Skip Feedback)', `ap:skip:${episodeId}`)
              .build(),
          });
        } else if (op === 'skip') {
          const prevFb = this.pendingFeedbackByChat.get(chatId);
          if (prevFb?.autoStartTimer) clearTimeout(prevFb.autoStartTimer);
          this.pendingFeedbackByChat.delete(chatId);
          await ctx.answerCallbackQuery({ text: 'Starting optimization re-render...' });
          if (messageId) {
            await ctx.api
              .editMessageText({
                chat_id: chatId,
                message_id: messageId,
                text: 'Optimization pass started on existing script (no extra feedback note). Re-rendering video now...',
              })
              .catch(() => {});
          }
          void import('./orchestrator.js')
            .then((m) => m.orchestrator.runEpisodePipeline(episodeId))
            .catch(() => {});
        } else if (op === 'edit') {
          const res = applyApprovalDecision({
            episodeId,
            action: 'edit_metadata',
            source: 'telegram',
            actor,
          });
          this.pendingFeedbackByChat.delete(chatId);
          this.pendingMetadataByChat.set(chatId, {
            episodeId,
            createdAt: Date.now(),
          });
          await ctx.answerCallbackQuery({ text: 'Reply with updated metadata.' });
          await ctx.api.sendMessage({
            chat_id: chatId,
            text: `<b>Editing Metadata for Part ${res.partNumber}</b> (status: <code>editing</code>)\n\nSend a message formatted as:\n<code>New Title | New Description | #Shorts #Tag2</code>\n\nOr send just a new title line (you can also edit in the Web Studio Inspector).`,
            parse_mode: 'HTML',
          });
        } else if (op === 'resend') {
          await ctx.answerCallbackQuery({ text: 'Re-sending approval card...' });
          const ep = getEpisodeRow(episodeId);
          if (ep.video_path && fs.existsSync(ep.video_path)) {
            await this.sendForApproval(episodeId, ep.video_path, buildDefaultMetadata(ep));
          } else {
            await ctx.api.sendMessage({
              chat_id: chatId,
              text: 'No rendered MP4 found on disk for this episode yet.',
            });
          }
        }
      } catch (err) {
        logger.log(
          'telegram_approval',
          `Callback error: ${(err as Error).message}`,
          'error',
          episodeId
        );
        await ctx
          .answerCallbackQuery({
            text: `Error: ${(err as Error).message.slice(0, 120)}`,
            show_alert: true,
          })
          .catch(() => {});
      }
    });

    bot.on('message', async (ctx) => {
      const msg = ctx.message;
      if (!msg?.text) return;

      const chatId = String(msg.chat.id);
      const text = msg.text.trim();
      const actor = msg.from?.username
        ? `@${msg.from.username}`
        : msg.from?.first_name || 'Telegram User';

      if (text === '/start' || text === '/chatid') {
        await ctx.api
          .sendMessage({
            chat_id: chatId,
            text: `<b>Stickman Story Studio Bot</b>\nYour Chat ID is: <code>${chatId}</code>\nAdd this as <code>TELEGRAM_CHAT_ID</code> in <code>.env</code> or Studio Settings.`,
            parse_mode: 'HTML',
          })
          .catch(() => {});
        return;
      }

      if (!this.isAuthorizedChat(chatId)) {
        return;
      }

      const pendingFb = this.pendingFeedbackByChat.get(chatId);
      if (pendingFb) {
        if (pendingFb.autoStartTimer) clearTimeout(pendingFb.autoStartTimer);
        this.pendingFeedbackByChat.delete(chatId);
        attachDenialFeedback(pendingFb.lessonId, pendingFb.episodeId, text, actor);
        await ctx.api
          .sendMessage({
            chat_id: chatId,
            text: `Feedback saved to <b>Lessons</b>. Running optimization pass & re-rendering video now:\n<i>${escapeHtml(text)}</i>`,
            parse_mode: 'HTML',
          })
          .catch(() => {});
        void import('./orchestrator.js')
          .then((m) => m.orchestrator.runEpisodePipeline(pendingFb.episodeId))
          .catch(() => {});
        return;
      }

      const pendingMeta = this.pendingMetadataByChat.get(chatId);
      if (pendingMeta) {
        this.pendingMetadataByChat.delete(chatId);
        try {
          const ep = getEpisodeRow(pendingMeta.episodeId);
          const current = buildDefaultMetadata(ep);
          const parts = text.split('|').map((p: string) => p.trim());
          const updatedMeta: EpisodeMetadata = {
            title: parts[0] || current.title,
            description: parts[1] || current.description,
            hashtags: parts[2]
              ? parts[2]
                  .split(/\s+/)
                  .filter(Boolean)
                  .map((h: string) => (h.startsWith('#') ? h : `#${h}`))
              : current.hashtags,
            tags: current.tags,
            keywords: current.keywords,
          };

          updateEpisodeMetadata(pendingMeta.episodeId, updatedMeta, actor);

          await ctx.api
            .sendMessage({
              chat_id: chatId,
              text: `Updated metadata for <b>Part ${ep.part_number}</b>:\n<b>Title:</b> ${escapeHtml(updatedMeta.title)}\n<b>Description:</b> ${escapeHtml(updatedMeta.description)}`,
              parse_mode: 'HTML',
              reply_markup: new InlineKeyboardBuilder()
                .text('Re-send Approval Card', `ap:resend:${pendingMeta.episodeId}`)
                .build(),
            })
            .catch(() => {});
        } catch (err) {
          await ctx.api
            .sendMessage({
              chat_id: chatId,
              text: `Failed to update metadata: ${(err as Error).message}`,
            })
            .catch(() => {});
        }
      }
    });
  }

  async sendForApproval(
    episodeId: string,
    videoPath: string,
    metadata: EpisodeMetadata
  ): Promise<{ messageId: number; chatId: string; episodeId: string; videoPath: string }> {
    const token = getEffectiveSecret('telegram_bot_token', config.telegramBotToken);
    const chatId = this.getConfiguredChatId();

    if (!token) {
      throw new Error('TELEGRAM_BOT_TOKEN is not configured in .env or Settings.');
    }
    if (!chatId) {
      throw new Error('TELEGRAM_CHAT_ID is not configured in .env or Settings.');
    }
    if (!fs.existsSync(videoPath)) {
      throw new Error(`Video file not found at "${videoPath}".`);
    }

    if (!this.bot || !this.polling || this.activeToken !== token) {
      const startRes = await this.startOrReloadPolling();
      if (!startRes.polling || !this.bot) {
        throw new Error(startRes.error || 'Could not initialize Telegram Bot polling.');
      }
    }

    const episode = getEpisodeRow(episodeId);
    let improvementNote: string | null = null;
    if (episode.revision_count > 0) {
      const { getDb } = await import('../db/index.js');
      const lesson = getDb()
        .prepare(
          `SELECT feedback_note FROM lessons WHERE episode_id = ? AND source = 'human_denial' ORDER BY created_at DESC LIMIT 1`
        )
        .get(episodeId) as { feedback_note: string } | undefined;
      improvementNote = lesson?.feedback_note ?? null;
    }

    const caption = formatApprovalCaption(
      episode.part_number,
      metadata,
      episode.revision_count,
      improvementNote,
      Boolean(episode.is_final_part)
    );
    const videoFile = await fromPath(videoPath, {
      filename: path.basename(videoPath),
      contentType: 'video/mp4',
    });

    const keyboard = new InlineKeyboardBuilder()
      .text('Approve & Schedule', `ap:sched:${episodeId}`)
      .text('Approve & Publish Now', `ap:pub:${episodeId}`)
      .row()
      .text('Deny & Improve', `ap:deny:${episodeId}`)
      .text('Edit Metadata', `ap:edit:${episodeId}`)
      .build();

    const sent = await this.bot.api.sendVideo({
      chat_id: chatId,
      video: videoFile,
      caption,
      parse_mode: 'HTML',
      reply_markup: keyboard,
    });

    markPendingApproval(episodeId, metadata, {
      messageId: sent.message_id,
      chatId,
      videoPath,
    });

    return {
      messageId: sent.message_id,
      chatId,
      episodeId,
      videoPath,
    };
  }

  async sendMessageToConfiguredChat(htmlText: string): Promise<void> {
    const token = getEffectiveSecret('telegram_bot_token', config.telegramBotToken);
    const chatId = this.getConfiguredChatId();
    if (!token || !chatId) return;

    if (!this.bot || !this.polling || this.activeToken !== token) {
      const startRes = await this.startOrReloadPolling();
      if (!startRes.polling || !this.bot) return;
    }

    await this.bot.api.sendMessage({
      chat_id: chatId,
      text: htmlText,
      parse_mode: 'HTML',
    });
  }
}

export const telegramBot = new TelegramApprovalBot();

export async function sendForApproval(
  episodeId: string,
  videoPath: string,
  metadata: EpisodeMetadata
) {
  return telegramBot.sendForApproval(episodeId, videoPath, metadata);
}
