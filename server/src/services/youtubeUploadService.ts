import fs from 'node:fs';
import path from 'node:path';
import type { EpisodeMetadata } from '@stickman/shared';
import { getDb } from '../db/index.js';
import { buildDefaultMetadata, getEpisodeRow } from './approvalService.js';
import { logger } from './logger.js';
import { getStudioSettings } from './settingsStore.js';
import { telegramBot } from './telegramBot.js';
import { getAuthenticatedYouTubeClient, getGoogle } from './youtubeAuth.js';

export type YouTubePublishMode = 'publish_now' | 'schedule';

function parseEasternParts(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map = new Map(parts.map((p) => [p.type, p.value]));
  return {
    year: Number(map.get('year')),
    month: Number(map.get('month')),
    day: Number(map.get('day')),
    hour: Number(map.get('hour')) % 24,
    minute: Number(map.get('minute')),
  };
}

function easternWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): Date {
  // Initial UTC guess assuming EST (-05:00), then refine using actual America/New_York offset
  let guess = new Date(Date.UTC(year, month - 1, day, hour + 5, minute, 0, 0));
  for (let i = 0; i < 2; i++) {
    const actual = parseEasternParts(guess);
    const diffMinutes =
      (hour - actual.hour) * 60 +
      (minute - actual.minute) +
      (day - actual.day) * 24 * 60;
    guess = new Date(guess.getTime() + diffMinutes * 60_000);
  }
  return guess;
}

export function formatEasternSlotLabel(utcIso: string): string {
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return utcIso;
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  }).format(date);
  return formatted;
}

function getOccupiedScheduleTimesMs(excludeEpisodeId?: string): number[] {
  try {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, scheduled_at FROM episodes
         WHERE scheduled_at IS NOT NULL
           AND status IN ('scheduled', 'awaiting_approval', 'approved')`
      )
      .all() as Array<{ id: string; scheduled_at: string }>;

    return rows
      .filter((r) => !excludeEpisodeId || r.id !== excludeEpisodeId)
      .map((r) => new Date(r.scheduled_at).getTime())
      .filter((ms) => Number.isFinite(ms));
  } catch {
    return [];
  }
}

export function computeNextUsPeakSlot(
  peakHoursStr = '11:30,15:30,18:30,20:30',
  customScheduleIso?: string,
  nowDate = new Date(),
  excludeEpisodeId?: string
): string {
  if (customScheduleIso) {
    const parsed = new Date(customScheduleIso);
    if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > nowDate.getTime() + 60_000) {
      return parsed.toISOString();
    }
  }

  const parsedSlots = peakHoursStr
    .split(',')
    .map((s) => s.trim())
    .map((s) => {
      const [h, m] = s.split(':').map((n) => Number(n));
      return {
        hour: Number.isFinite(h) && h >= 0 && h <= 23 ? h : 11,
        minute: Number.isFinite(m) && m >= 0 && m <= 59 ? m : 30,
      };
    })
    .filter((s, idx, arr) => arr.findIndex((x) => x.hour === s.hour && x.minute === s.minute) === idx);

  const slots =
    parsedSlots.length > 0
      ? parsedSlots
      : [
          { hour: 11, minute: 30 },
          { hour: 15, minute: 30 },
          { hour: 18, minute: 30 },
          { hour: 20, minute: 30 },
        ];
  const minTime = nowDate.getTime() + 15 * 60_000;
  const nyNow = parseEasternParts(nowDate);
  const occupiedMs = getOccupiedScheduleTimesMs(excludeEpisodeId);
  const collisionWindowMs = 90 * 60_000;

  const candidates: Date[] = [];
  for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
    const baseDay = new Date(Date.UTC(nyNow.year, nyNow.month - 1, nyNow.day + dayOffset, 12, 0));
    const y = baseDay.getUTCFullYear();
    const m = baseDay.getUTCMonth() + 1;
    const d = baseDay.getUTCDate();
    for (const slot of slots) {
      const utc = easternWallTimeToUtc(y, m, d, slot.hour, slot.minute);
      if (utc.getTime() >= minTime) {
        candidates.push(utc);
      }
    }
  }

  candidates.sort((a, b) => a.getTime() - b.getTime());
  const available = candidates.find(
    (c) => !occupiedMs.some((occ) => Math.abs(occ - c.getTime()) < collisionWindowMs)
  );
  return (available ?? candidates[0] ?? new Date(nowDate.getTime() + 2 * 3600_000)).toISOString();
}

export function buildYouTubeUploadRequest(
  episodeId: string,
  mode: YouTubePublishMode,
  customScheduleIso?: string
): {
  videoPath: string;
  scheduledAt: string | null;
  requestBody: {
    snippet: {
      title: string;
      description: string;
      tags: string[];
      categoryId: string;
      defaultLanguage: string;
      defaultAudioLanguage: string;
    };
    status: {
      privacyStatus: 'public' | 'private';
      publishAt?: string;
      selfDeclaredMadeForKids: boolean;
    };
  };
} {
  const episode = getEpisodeRow(episodeId);
  if (!episode.video_path) {
    throw new Error(`Episode "${episodeId}" has no rendered MP4 video_path.`);
  }

  const metadata: EpisodeMetadata = buildDefaultMetadata(episode);
  const rawTitle = metadata.title.trim();
  const titleWithShorts = /#shorts/i.test(rawTitle) ? rawTitle : `${rawTitle} #Shorts`;
  const finalTitle = titleWithShorts.slice(0, 100);

  const hashtagsLine = metadata.hashtags
    .map((h) => (h.startsWith('#') ? h : `#${h}`))
    .join(' ');
  const descRaw = metadata.description.trim();
  const description = (
    /#shorts/i.test(descRaw) ? descRaw : `${descRaw}\n\n${hashtagsLine}`
  )
    .trim()
    .slice(0, 5000);

  // YouTube limits total combined tags length to 500 chars
  const tags: string[] = [];
  let charBudget = 0;
  for (const rawTag of [...metadata.tags, 'Shorts', 'Stickman']) {
    const tag = rawTag.trim();
    if (!tag || tags.includes(tag)) continue;
    if (charBudget + tag.length + 3 > 480) break;
    tags.push(tag);
    charBudget += tag.length + 3;
  }

  const settings = getStudioSettings();
  const scheduledAt =
    mode === 'schedule'
      ? computeNextUsPeakSlot(settings.youtube_peak_hours_est, customScheduleIso, new Date(), episodeId)
      : null;

  return {
    videoPath: episode.video_path,
    scheduledAt,
    requestBody: {
      snippet: {
        title: finalTitle,
        description,
        tags,
        categoryId: '24',
        defaultLanguage: 'en',
        defaultAudioLanguage: 'en-US',
      },
      status:
        mode === 'publish_now'
          ? {
              privacyStatus: 'public',
              selfDeclaredMadeForKids: false,
            }
          : {
              privacyStatus: 'private',
              publishAt: scheduledAt!,
              selfDeclaredMadeForKids: false,
            },
    },
  };
}

export async function uploadEpisodeToYouTube(
  episodeId: string,
  mode: YouTubePublishMode,
  customScheduleIso?: string
): Promise<{
  videoId: string;
  youtubeUrl: string;
  mode: YouTubePublishMode;
  scheduledAt: string | null;
  publishedAt: string | null;
}> {
  const db = getDb();
  const episode = getEpisodeRow(episodeId);
  const { videoPath, scheduledAt, requestBody } = buildYouTubeUploadRequest(
    episodeId,
    mode,
    customScheduleIso
  );

  if (!fs.existsSync(videoPath)) {
    throw new Error(`Rendered MP4 file missing at "${videoPath}".`);
  }

  db.prepare(`
    UPDATE jobs
    SET status = 'running',
        started_at = COALESCE(started_at, datetime('now')),
        error_message = NULL,
        result_json = ?
    WHERE id = (SELECT id FROM jobs WHERE episode_id = ? AND node_id = 'youtube_post' ORDER BY attempt DESC LIMIT 1)
  `).run(
    JSON.stringify({
      summary:
        mode === 'publish_now'
          ? 'Uploading Short to YouTube (public)...'
          : `Scheduling Short on YouTube for ${scheduledAt}...`,
    }),
    episodeId
  );

  logger.log(
    'youtube_post',
    mode === 'publish_now'
      ? `Uploading Part ${episode.part_number} ("${requestBody.snippet.title}") to YouTube as public...`
      : `Uploading Part ${episode.part_number} ("${requestBody.snippet.title}") to YouTube scheduled for ${scheduledAt}...`,
    'info',
    episodeId,
    null,
    { refresh: true }
  );

  try {
    const { oauth2Client } = await getAuthenticatedYouTubeClient();
    const google = await getGoogle();
    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    const insertRes = await youtube.videos.insert({
      part: ['snippet', 'status'],
      requestBody,
      media: {
        mimeType: 'video/mp4',
        body: fs.createReadStream(videoPath),
      },
    });

    const videoId = insertRes.data.id;
    if (!videoId) {
      throw new Error('YouTube API did not return a video ID.');
    }

    const youtubeUrl = `https://youtube.com/shorts/${videoId}`;
    const publishedAt = mode === 'publish_now' ? new Date().toISOString() : null;
    const nextStatus = mode === 'publish_now' ? 'published' : 'scheduled';

    db.transaction(() => {
      db.prepare(`
        UPDATE episodes
        SET youtube_video_id = ?,
            youtube_url = ?,
            status = ?,
            scheduled_at = COALESCE(?, scheduled_at),
            published_at = COALESCE(?, published_at),
            updated_at = datetime('now')
        WHERE id = ?
      `).run(videoId, youtubeUrl, nextStatus, scheduledAt, publishedAt, episodeId);

      db.prepare(`
        INSERT INTO youtube_channel_videos (
          video_id, channel_id, title, description, tags_json, published_at, privacy_status, synced_at
        ) VALUES (?, NULL, ?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(video_id) DO UPDATE SET
          title = excluded.title,
          description = excluded.description,
          privacy_status = excluded.privacy_status,
          synced_at = datetime('now')
      `).run(
        videoId,
        requestBody.snippet.title,
        requestBody.snippet.description,
        JSON.stringify(requestBody.snippet.tags),
        publishedAt ?? scheduledAt ?? new Date().toISOString(),
        requestBody.status.privacyStatus
      );

      db.prepare(`
        UPDATE jobs
        SET status = 'completed',
            finished_at = datetime('now'),
            error_message = NULL,
            result_json = ?
        WHERE id = (SELECT id FROM jobs WHERE episode_id = ? AND node_id = 'youtube_post' ORDER BY attempt DESC LIMIT 1)
      `).run(
        JSON.stringify({
          summary:
            mode === 'publish_now'
              ? `Published live: ${youtubeUrl}`
              : `Scheduled for ${scheduledAt}: ${youtubeUrl}`,
          videoId,
          youtubeUrl,
          scheduledAt,
        }),
        episodeId
      );

      db.prepare(`
        UPDATE jobs
        SET status = 'queued',
            result_json = ?
        WHERE id = (SELECT id FROM jobs WHERE episode_id = ? AND node_id = 'analytics_lessons' ORDER BY attempt DESC LIMIT 1)
      `).run(
        JSON.stringify({
          summary: 'Waiting 48–72h post-publish window for Hit/Flop analytics check',
        }),
        episodeId
      );
    })();

    logger.log(
      'youtube_post',
      mode === 'publish_now'
        ? `Published Part ${episode.part_number} to YouTube! ${youtubeUrl} (Part ${episode.part_number + 1} unlocked)`
        : `Scheduled Part ${episode.part_number} on YouTube for ${scheduledAt}! ${youtubeUrl} (Part ${episode.part_number + 1} unlocked)`,
      'success',
      episodeId,
      null,
      { refresh: true, videoId, youtubeUrl, scheduledAt }
    );

    const tgMsg =
      mode === 'publish_now'
        ? `🎉 <b>Part ${episode.part_number} Published Live on YouTube Shorts!</b>\n<b>Title:</b> ${requestBody.snippet.title}\n<b>Link:</b> ${youtubeUrl}\n\n🔓 Part ${episode.part_number + 1} is now unlocked!`
        : `📅 <b>Part ${episode.part_number} Scheduled on YouTube Shorts!</b>\n<b>Title:</b> ${requestBody.snippet.title}\n<b>Publish At:</b> <code>${scheduledAt}</code>\n<b>Link:</b> ${youtubeUrl}\n\n🔓 Part ${episode.part_number + 1} is now unlocked!`;

    await telegramBot.sendMessageToConfiguredChat(tgMsg).catch(() => {});

    return {
      videoId,
      youtubeUrl,
      mode,
      scheduledAt,
      publishedAt,
    };
  } catch (err) {
    const message = (err as Error).message;
    db.prepare(`
      UPDATE jobs
      SET status = 'failed',
          finished_at = datetime('now'),
          error_message = ?
      WHERE id = (SELECT id FROM jobs WHERE episode_id = ? AND node_id = 'youtube_post' ORDER BY attempt DESC LIMIT 1)
    `).run(message, episodeId);

    logger.log(
      'youtube_post',
      `YouTube upload failed (${path.basename(videoPath)}): ${message}`,
      'error',
      episodeId,
      null,
      { refresh: true }
    );
    throw err;
  }
}
