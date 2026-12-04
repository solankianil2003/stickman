import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Character,
  DirectorScene,
  Episode,
  EpisodeAnalyticsSnapshot,
  EpisodeMetadata,
  Lesson,
  NodeRunStatus,
  NodeStateSnapshot,
  PipelineNodeId,
  PipelineStateResponse,
  Series,
} from '@stickman/shared';
import { config } from '../config.js';
import { getDb } from '../db/index.js';
import { PIPELINE_NODE_DEFINITIONS } from '../db/seed.js';
import { analyzeEpisodeAnalytics } from './analyticsService.js';
import { buildDefaultMetadata, markPendingApproval } from './approvalService.js';
import { logger } from './logger.js';
import { runRemotionRender } from './renderService.js';
import { scoreShortsMetadata } from './seoScorer.js';
import {
  ensureRegistryCharacters,
  runResearchAndIdea,
  runScriptAndDirecting,
  runTitleAndDescription,
} from './storyEngine.js';
import { sendForApproval, telegramBot } from './telegramBot.js';
import { runTtsAndLipSync } from './ttsService.js';
import { repairRejectedEpisodeScenes, runVisionCheck } from './visionQaService.js';
import { getStudioSettings } from './settingsStore.js';
import {
  findYouTubeStoryOverlap,
  getCachedYouTubeChannelVideos,
  syncYouTubeChannelVideos,
} from './youtubeChannelHistoryService.js';
import {
  computeNextUsPeakSlot,
  formatEasternSlotLabel,
  uploadEpisodeToYouTube,
} from './youtubeUploadService.js';

interface EpisodeRow {
  id: string;
  series_id: string;
  part_number: number;
  title: string;
  hook: string;
  pov_header: string;
  cliffhanger: string;
  prior_summary: string;
  is_final_part: number;
  script_json: string | null;
  metadata_json: string | null;
  audio_manifest_path: string | null;
  video_path: string | null;
  contact_sheet_path: string | null;
  status: Episode['status'];
  approval_status: Episode['approval_status'];
  revision_count: number;
  youtube_video_id: string | null;
  youtube_url: string | null;
  analytics_json: string | null;
  scheduled_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapEpisode(row: EpisodeRow): Episode {
  const parsedMeta = row.metadata_json ? (JSON.parse(row.metadata_json) as EpisodeMetadata) : null;
  if (parsedMeta && !parsedMeta.seo) {
    parsedMeta.seo = scoreShortsMetadata(parsedMeta, {
      episodeTitle: row.title,
      partNumber: row.part_number,
      isFinalPart: Boolean(row.is_final_part),
      hook: row.hook,
      povHeader: row.pov_header,
      cliffhanger: row.cliffhanger,
    });
  }
  return {
    ...row,
    is_final_part: Boolean(row.is_final_part),
    script_json: row.script_json ? (JSON.parse(row.script_json) as DirectorScene[]) : null,
    metadata_json: parsedMeta,
    youtube_url: row.youtube_url ?? (row.youtube_video_id ? `https://youtube.com/shorts/${row.youtube_video_id}` : null),
    analytics_json: row.analytics_json
      ? (JSON.parse(row.analytics_json) as EpisodeAnalyticsSnapshot)
      : null,
  };
}

const EXECUTION_ORDER: PipelineNodeId[] = [
  'research_idea',
  'script_directing',
  'tts_lipsync',
  'remotion_render',
  'vision_check',
  'title_description',
  'telegram_approval',
];

class PipelineOrchestrator {
  private isRunning = false;
  private activePipelines = new Set<string>();

  getFlags(): { isRunning: boolean; pollingActive: boolean } {
    return {
      isRunning: this.isRunning || this.activePipelines.size > 0,
      pollingActive: telegramBot.isPolling(),
    };
  }

  canQueueNextPartForSeries(seriesId: string): { allowed: boolean; reason: string | null } {
    const db = getDb();
    const latest = db
      .prepare(`SELECT * FROM episodes WHERE series_id = ? ORDER BY part_number DESC LIMIT 1`)
      .get(seriesId) as EpisodeRow | undefined;

    if (!latest) {
      return { allowed: true, reason: null };
    }

    if (latest.is_final_part) {
      return {
        allowed: false,
        reason: `Part ${latest.part_number} is marked as the final part of this series.`,
      };
    }

    const approved =
      latest.approval_status === 'approved_schedule' ||
      latest.approval_status === 'approved_publish';
    const scheduledOrPublished =
      latest.status === 'scheduled' || latest.status === 'published' || latest.status === 'approved';

    if (!approved || !scheduledOrPublished) {
      return {
        allowed: false,
        reason: `Part ${latest.part_number + 1} is locked until Part ${latest.part_number} is approved and scheduled/published (current: ${latest.status} / ${latest.approval_status}).`,
      };
    }

    return { allowed: true, reason: null };
  }

  getState(seriesId?: string, episodeId?: string): PipelineStateResponse {
    void syncYouTubeChannelVideos(false).catch(() => {});

    const db = getDb();
    const series = db
      .prepare(`SELECT * FROM series ORDER BY created_at DESC`)
      .all() as Series[];

    const selectedSeries =
      (seriesId ? series.find((s) => s.id === seriesId) : undefined) ??
      series.find((s) => s.status === 'active') ??
      series[0] ??
      null;

    if (selectedSeries) {
      ensureRegistryCharacters(selectedSeries.id);
    }

    const episodesRaw = selectedSeries
      ? (db
          .prepare(`SELECT * FROM episodes WHERE series_id = ? ORDER BY part_number ASC`)
          .all(selectedSeries.id) as EpisodeRow[])
      : [];
    const episodes = episodesRaw.map(mapEpisode);

    const selectedEpisode =
      episodes.find((ep) => ep.id === episodeId) ?? episodes[episodes.length - 1] ?? null;

    const charactersRaw = db
      .prepare(
        `SELECT * FROM characters WHERE series_id = ? OR series_id IS NULL ORDER BY created_at ASC`
      )
      .all(selectedSeries?.id ?? '') as Array<
      Omit<Character, 'glasses'> & { glasses: number }
    >;

    const characters: Character[] = charactersRaw.map((c) => ({
      ...c,
      glasses: Boolean(c.glasses),
    }));

    const lessonsRaw = db
      .prepare(
        `SELECT * FROM lessons WHERE series_id = ? OR series_id IS NULL ORDER BY created_at DESC LIMIT 20`
      )
      .all(selectedSeries?.id ?? '') as Array<
      Omit<Lesson, 'metrics_json'> & { metrics_json: string | null }
    >;

    const lessons: Lesson[] = lessonsRaw.map((l) => ({
      ...l,
      metrics_json: l.metrics_json ? (JSON.parse(l.metrics_json) as Record<string, unknown>) : null,
    }));

    const nodes = this.buildNodeSnapshots(selectedEpisode?.id ?? null);
    const nextCheck = selectedSeries
      ? this.canQueueNextPartForSeries(selectedSeries.id)
      : { allowed: false, reason: 'No active series selected.' };
    const seriesFinished = selectedSeries
      ? this.isSeriesFinished(selectedSeries.id)
      : false;

    const youtubeChannelVideos = getCachedYouTubeChannelVideos();
    const selectedSeriesUploadedMatch =
      selectedSeries &&
      selectedEpisode &&
      selectedEpisode.part_number === 1 &&
      selectedEpisode.approval_status !== 'denied_retry' &&
      !selectedEpisode.youtube_video_id
        ? findYouTubeStoryOverlap({
            title: selectedSeries.title,
            premise: selectedSeries.premise,
            hook: selectedEpisode.hook,
            excludeSeriesId: selectedSeries.id,
          }).reason
        : null;

    const settings = getStudioSettings();
    const nextPeakSlotUtc = computeNextUsPeakSlot(
      settings.youtube_peak_hours_est,
      undefined,
      new Date(),
      selectedEpisode?.id
    );
    const nextPeakSlotEstLabel = formatEasternSlotLabel(nextPeakSlotUtc);

    return {
      series,
      selectedSeries,
      episodes,
      selectedEpisode,
      canQueueNextPart: nextCheck.allowed,
      nextPartBlockReason: nextCheck.reason,
      seriesFinished,
      youtubeChannelVideos,
      selectedSeriesUploadedMatch,
      nextPeakSlotUtc,
      nextPeakSlotEstLabel,
      characters,
      lessons,
      nodes,
      isRunning: this.isRunning || this.activePipelines.size > 0,
      pollingActive: telegramBot.isPolling(),
    };
  }

  private isSeriesFinished(seriesId: string): boolean {
    const db = getDb();
    const latest = db
      .prepare(
        `SELECT is_final_part, status, approval_status FROM episodes WHERE series_id = ? ORDER BY part_number DESC LIMIT 1`
      )
      .get(seriesId) as
      | { is_final_part: number; status: Episode['status']; approval_status: Episode['approval_status'] }
      | undefined;

    if (!latest || !latest.is_final_part) return false;
    const approved =
      latest.approval_status === 'approved_schedule' ||
      latest.approval_status === 'approved_publish';
    const done =
      latest.status === 'scheduled' || latest.status === 'published' || latest.status === 'approved';
    return approved && done;
  }

  private insertQueuedJobsForEpisode(episodeId: string): void {
    const db = getDb();
    const insertJob = db.prepare(`
      INSERT INTO jobs (id, episode_id, stage, node_id, status, attempt)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    for (const def of PIPELINE_NODE_DEFINITIONS) {
      const initialStatus: NodeRunStatus = EXECUTION_ORDER.includes(def.node_id)
        ? 'queued'
        : 'idle';
      insertJob.run(
        `job_${episodeId}_${def.node_id}_1`,
        episodeId,
        def.stage,
        def.node_id,
        initialStatus
      );
    }
  }

  private buildNodeSnapshots(episodeId: string | null): NodeStateSnapshot[] {
    const db = getDb();

    return PIPELINE_NODE_DEFINITIONS.map((def) => {
      if (!episodeId) {
        return {
          ...def,
          status: 'idle',
          attempt: 1,
          last_updated: null,
          summary: 'No episode selected',
        };
      }

      const job = db
        .prepare(
          `SELECT * FROM jobs WHERE episode_id = ? AND node_id = ? ORDER BY attempt DESC, created_at DESC LIMIT 1`
        )
        .get(episodeId, def.node_id) as
        | {
            status: NodeRunStatus;
            attempt: number;
            result_json: string | null;
            error_message: string | null;
            finished_at: string | null;
            started_at: string | null;
            created_at: string;
          }
        | undefined;

      if (!job) {
        return {
          ...def,
          status: 'idle',
          attempt: 1,
          last_updated: null,
          summary: 'Ready',
        };
      }

      let summary = 'Ready';
      if (job.error_message) {
        summary = job.error_message;
      } else if (job.result_json) {
        try {
          const parsed = JSON.parse(job.result_json) as { summary?: string };
          if (parsed.summary) summary = parsed.summary;
        } catch {
          summary = 'Updated';
        }
      } else if (job.status === 'queued') {
        summary = 'Queued for execution';
      } else if (job.status === 'running') {
        summary = 'In progress...';
      } else if (job.status === 'waiting_approval') {
        summary = 'Waiting for Telegram / Web approval';
      }

      return {
        ...def,
        status: job.status,
        attempt: job.attempt,
        last_updated: job.finished_at ?? job.started_at ?? job.created_at,
        summary,
      };
    });
  }

  private setNodeRunning(episodeId: string, nodeId: PipelineNodeId, message: string): void {
    const db = getDb();
    db.prepare(`
      UPDATE jobs
      SET status = 'running',
          started_at = COALESCE(started_at, datetime('now')),
          error_message = NULL,
          result_json = ?
      WHERE id = (
        SELECT id FROM jobs WHERE episode_id = ? AND node_id = ? ORDER BY attempt DESC LIMIT 1
      )
    `).run(JSON.stringify({ summary: message }), episodeId, nodeId);

    logger.log(nodeId, message, 'info', episodeId, null, { refresh: true });
  }

  private setNodeFailed(episodeId: string, nodeId: PipelineNodeId, errorMsg: string): void {
    const db = getDb();
    db.prepare(`
      UPDATE jobs
      SET status = 'failed',
          finished_at = datetime('now'),
          error_message = ?
      WHERE id = (
        SELECT id FROM jobs WHERE episode_id = ? AND node_id = ? ORDER BY attempt DESC LIMIT 1
      )
    `).run(errorMsg, episodeId, nodeId);

    db.prepare(`UPDATE episodes SET status = 'failed', updated_at = datetime('now') WHERE id = ?`).run(
      episodeId
    );
    logger.log(nodeId, `Failed: ${errorMsg}`, 'error', episodeId, null, { refresh: true });
  }

  private resetDownstreamJobs(episodeId: string, fromNodeId: PipelineNodeId): void {
    const idx = EXECUTION_ORDER.indexOf(fromNodeId);
    if (idx < 0) return;
    const db = getDb();
    for (const nodeId of EXECUTION_ORDER.slice(idx + 1)) {
      db.prepare(`
        UPDATE jobs
        SET status = 'queued',
            finished_at = NULL,
            error_message = NULL,
            result_json = NULL
        WHERE id = (
          SELECT id FROM jobs WHERE episode_id = ? AND node_id = ? ORDER BY attempt DESC LIMIT 1
        )
      `).run(episodeId, nodeId);
    }
  }

  createNewStoryPart(
    seriesId?: string,
    title?: string,
    autoRun = true
  ): { episode: Episode; autoStarted: boolean } {
    const db = getDb();
    let targetSeriesId = seriesId;

    if (!targetSeriesId) {
      const firstSeries = db
        .prepare(`SELECT id FROM series ORDER BY created_at DESC LIMIT 1`)
        .get() as { id: string } | undefined;
      if (!firstSeries) {
        throw new Error('No series exists in database. Create a series first.');
      }
      targetSeriesId = firstSeries.id;
    }

    const gate = this.canQueueNextPartForSeries(targetSeriesId);
    if (!gate.allowed) {
      logger.log('research_idea', gate.reason || 'Next part locked.', 'warn');
      throw new Error(gate.reason || 'Next part is locked.');
    }

    const latest = db
      .prepare(`SELECT * FROM episodes WHERE series_id = ? ORDER BY part_number DESC LIMIT 1`)
      .get(targetSeriesId) as EpisodeRow | undefined;

    const nextPartNumber = (latest?.part_number ?? 0) + 1;
    const episodeId = `ep_${crypto.randomBytes(5).toString('hex')}`;
    const epTitle = title?.trim() || `Part ${nextPartNumber}: Next Chapter`;
    const priorSummary = latest
      ? `Part ${latest.part_number} ("${latest.title}") ended on: ${latest.cliffhanger || latest.hook}`
      : '';

    db.transaction(() => {
      db.prepare(`
        INSERT INTO episodes (
          id, series_id, part_number, title, prior_summary, status, approval_status
        ) VALUES (?, ?, ?, ?, ?, 'planning', 'pending')
      `).run(episodeId, targetSeriesId, nextPartNumber, epTitle, priorSummary);

      this.insertQueuedJobsForEpisode(episodeId);
    })();

    const created = db
      .prepare(`SELECT * FROM episodes WHERE id = ?`)
      .get(episodeId) as EpisodeRow;

    logger.log(
      'research_idea',
      `Created Part ${nextPartNumber} (${epTitle}) with continuity carried from Part ${nextPartNumber - 1}.`,
      'success',
      episodeId,
      null,
      { refresh: true }
    );

    if (autoRun) {
      void this.runEpisodePipeline(episodeId);
    }

    return { episode: mapEpisode(created), autoStarted: autoRun };
  }

  createNewStorySeries(options: {
    title?: string;
    premise?: string;
    autoRun?: boolean;
  } = {}): { series: Series; episode: Episode; autoStarted: boolean } {
    const db = getDb();
    const autoRun = options.autoRun !== false;
    const seriesId = `series_${crypto.randomBytes(5).toString('hex')}`;
    const episodeId = `ep_${crypto.randomBytes(5).toString('hex')}`;
    const seriesTitle = options.title?.trim() || 'New USA Drama Series';
    const seriesPremise = options.premise?.trim() || 'AUTO_GENERATE_NEXT_US_DRAMA';
    const epTitle = 'Part 1: Opening Conflict';

    db.transaction(() => {
      db.prepare(`UPDATE series SET status = 'completed' WHERE status = 'active'`).run();
      db.prepare(`
        INSERT INTO series (id, title, premise, genre, target_audience, status)
        VALUES (?, ?, ?, 'US Relatable Drama', 'USA 18-44 Shorts', 'active')
      `).run(seriesId, seriesTitle, seriesPremise);

      db.prepare(`
        INSERT INTO episodes (
          id, series_id, part_number, title, prior_summary, status, approval_status
        ) VALUES (?, ?, 1, ?, '', 'planning', 'pending')
      `).run(episodeId, seriesId, epTitle);

      this.insertQueuedJobsForEpisode(episodeId);
    })();

    const createdSeries = db.prepare(`SELECT * FROM series WHERE id = ?`).get(seriesId) as Series;
    const createdEp = db.prepare(`SELECT * FROM episodes WHERE id = ?`).get(episodeId) as EpisodeRow;

    logger.log(
      'research_idea',
      `Started new US story series "${seriesTitle}" (Part 1 queued).`,
      'success',
      episodeId,
      null,
      { refresh: true }
    );

    if (autoRun) {
      void this.runEpisodePipeline(episodeId);
    }

    return {
      series: createdSeries,
      episode: mapEpisode(createdEp),
      autoStarted: autoRun,
    };
  }

  recoverStaleRunningJobs(episodeId?: string): number {
    const db = getDb();
    const rows = (
      episodeId
        ? db
            .prepare(`SELECT id, episode_id FROM jobs WHERE episode_id = ? AND status = 'running'`)
            .all(episodeId)
        : db.prepare(`SELECT id, episode_id FROM jobs WHERE status = 'running'`).all()
    ) as Array<{ id: string; episode_id: string }>;

    const staleIds = rows
      .filter((row) => !this.activePipelines.has(row.episode_id))
      .map((row) => row.id);

    if (staleIds.length === 0) {
      return 0;
    }

    const resetStmt = db.prepare(
      `UPDATE jobs SET status = 'queued', error_message = NULL WHERE id = ?`
    );
    db.transaction(() => {
      for (const id of staleIds) {
        resetStmt.run(id);
      }
    })();

    logger.log(
      'system',
      `Recovered ${staleIds.length} interrupted running job(s) back to queued state.`,
      'warn',
      episodeId ?? null,
      null,
      { refresh: true }
    );
    return staleIds.length;
  }

  private resolveEpisodeMp4OnDisk(episodeId: string): string | null {
    const db = getDb();
    const ep = db
      .prepare(`SELECT video_path FROM episodes WHERE id = ?`)
      .get(episodeId) as { video_path: string | null } | undefined;
    if (ep?.video_path && fs.existsSync(ep.video_path)) {
      return ep.video_path;
    }

    const fallbackPath = path.join(config.dataDir, 'renders', `${episodeId}_stickman.mp4`);
    if (fs.existsSync(fallbackPath)) {
      db.prepare(`UPDATE episodes SET video_path = ?, updated_at = datetime('now') WHERE id = ?`).run(
        fallbackPath,
        episodeId
      );
      return fallbackPath;
    }

    return null;
  }

  planEpisode(episodeId: string): NodeStateSnapshot[] {
    const db = getDb();
    const episode = db
      .prepare(`SELECT * FROM episodes WHERE id = ?`)
      .get(episodeId) as EpisodeRow | undefined;
    if (!episode) {
      throw new Error(`Episode ${episodeId} not found`);
    }

    const isActivelyRunning = this.activePipelines.has(episodeId);
    const keepTerminalStatus =
      (episode.status === 'scheduled' || episode.status === 'published') &&
      episode.approval_status !== 'denied_retry';

    db.transaction(() => {
      if (!keepTerminalStatus) {
        db.prepare(
          `UPDATE episodes SET status = CASE WHEN approval_status = 'denied_retry' THEN 'revising' ELSE 'planning' END, updated_at = datetime('now') WHERE id = ?`
        ).run(episodeId);
      }

      for (const def of PIPELINE_NODE_DEFINITIONS) {
        const existing = db
          .prepare(
            `SELECT id, status FROM jobs WHERE episode_id = ? AND node_id = ? ORDER BY attempt DESC LIMIT 1`
          )
          .get(episodeId, def.node_id) as { id: string; status: NodeRunStatus } | undefined;

        if (!existing) {
          db.prepare(`
            INSERT INTO jobs (id, episode_id, stage, node_id, status, attempt)
            VALUES (?, ?, ?, ?, 'queued', 1)
          `).run(`job_${episodeId}_${def.node_id}_1`, episodeId, def.stage, def.node_id);
        } else if (
          existing.status === 'idle' ||
          existing.status === 'failed' ||
          existing.status === 'needs_revision' ||
          (!isActivelyRunning && existing.status === 'running')
        ) {
          db.prepare(`UPDATE jobs SET status = 'queued', error_message = NULL WHERE id = ?`).run(
            existing.id
          );
        }
      }
    })();

    logger.log(
      'system',
      `Planned 9-node pipeline graph for Part ${episode.part_number}: "${episode.title}".`,
      'info',
      episodeId,
      null,
      { refresh: true }
    );

    return this.buildNodeSnapshots(episodeId);
  }

  private async executeSingleNode(
    episodeId: string,
    nodeId: PipelineNodeId,
    options: { skipTelegramSend?: boolean } = {}
  ): Promise<void> {
    const db = getDb();
    const episode = db.prepare(`SELECT * FROM episodes WHERE id = ?`).get(episodeId) as
      | EpisodeRow
      | undefined;
    if (!episode) throw new Error(`Episode "${episodeId}" not found.`);

    try {
      if (nodeId === 'research_idea') {
        this.setNodeRunning(episodeId, 'research_idea', 'Researching multi-part US story continuity...');
        await runResearchAndIdea(episodeId);
      } else if (nodeId === 'script_directing') {
        this.setNodeRunning(episodeId, 'script_directing', 'Directing Scene-by-Scene JSON script...');
        const res = await runScriptAndDirecting(episodeId);
        if (res.optimizationPass) {
          this.resetDownstreamJobs(episodeId, 'script_directing');
        }
      } else if (nodeId === 'tts_lipsync') {
        this.setNodeRunning(episodeId, 'tts_lipsync', 'Synthesizing Edge-TTS voices & WordBoundary lip-sync...');
        await runTtsAndLipSync(episodeId);
      } else if (nodeId === 'remotion_render') {
        this.setNodeRunning(episodeId, 'remotion_render', 'Rendering 1080x1920 Remotion stickman MP4...');
        await runRemotionRender(episodeId);
      } else if (nodeId === 'vision_check') {
        if (!this.resolveEpisodeMp4OnDisk(episodeId)) {
          this.setNodeRunning(
            episodeId,
            'remotion_render',
            'Rendered MP4 missing before Vision QA — rendering 1080x1920 Remotion stickman MP4...'
          );
          await runRemotionRender(episodeId);
        }

        const MAX_VISION_AUTO_REGEN = 2;
        for (let attemptIdx = 0; attemptIdx <= MAX_VISION_AUTO_REGEN; attemptIdx++) {
          this.setNodeRunning(
            episodeId,
            'vision_check',
            attemptIdx === 0
              ? 'Running 1fps frame-by-frame Video Analyzer QA...'
              : `Re-analyzing 1fps frames after auto-fix (Attempt ${attemptIdx + 1}/${MAX_VISION_AUTO_REGEN + 1})...`
          );
          const qaResult = await runVisionCheck(episodeId);

          if (qaResult.passed) {
            break;
          }

          if (attemptIdx >= MAX_VISION_AUTO_REGEN) {
            logger.log(
              'vision_check',
              `Video Analyzer flagged warnings after ${MAX_VISION_AUTO_REGEN} auto-fixes; continuing with latest render.`,
              'warn',
              episodeId,
              null,
              { refresh: true, issues: qaResult.issues }
            );
            break;
          }

          logger.log(
            'vision_check',
            `[REJECTED BY VIDEO ANALYZER] ${qaResult.issues[0] || 'Pose/position issue detected'} — auto-repairing & regenerating video (${attemptIdx + 1}/${MAX_VISION_AUTO_REGEN})...`,
            'warn',
            episodeId,
            null,
            { refresh: true, issues: qaResult.issues }
          );

          await repairRejectedEpisodeScenes(episodeId, qaResult);

          db.prepare(
            `UPDATE jobs SET status = 'queued', error_message = NULL WHERE episode_id = ? AND node_id IN ('remotion_render', 'vision_check')`
          ).run(episodeId);

          this.setNodeRunning(
            episodeId,
            'remotion_render',
            `Re-rendering 1080x1920 MP4 after Video Analyzer rejection (Fix #${attemptIdx + 1})...`
          );
          await runRemotionRender(episodeId);
        }
      } else if (nodeId === 'title_description') {
        this.setNodeRunning(episodeId, 'title_description', 'Generating viral US Shorts title & tags...');
        await runTitleAndDescription(episodeId);
      } else if (nodeId === 'telegram_approval') {
        this.setNodeRunning(episodeId, 'telegram_approval', 'Dispatching MP4 + metadata card to Telegram approval gate...');
        const refreshed = db.prepare(`SELECT * FROM episodes WHERE id = ?`).get(episodeId) as EpisodeRow;
        const metadata = buildDefaultMetadata(refreshed);
        const videoPath = refreshed.video_path;

        if (!options.skipTelegramSend && videoPath && fs.existsSync(videoPath)) {
          try {
            await sendForApproval(episodeId, videoPath, metadata);
            return;
          } catch (err) {
            logger.log(
              'telegram_approval',
              `Telegram dispatch skipped (${(err as Error).message}); waiting in Web Approval Gate.`,
              'warn',
              episodeId
            );
          }
        }
        markPendingApproval(episodeId, metadata, { videoPath: videoPath ?? undefined });
      } else if (nodeId === 'youtube_post') {
        const mode =
          episode.approval_status === 'approved_publish' ? 'publish_now' : 'schedule';
        await uploadEpisodeToYouTube(episodeId, mode);
      } else if (nodeId === 'analytics_lessons') {
        this.setNodeRunning(episodeId, 'analytics_lessons', 'Checking YouTube Analytics & Hit/Flop lessons...');
        await analyzeEpisodeAnalytics(episodeId, { force: true });
      }
    } catch (err) {
      const msg = (err as Error).message;
      this.setNodeFailed(episodeId, nodeId, msg);
      throw err;
    }
  }

  private getNextRunnableNode(episodeId: string): PipelineNodeId | null {
    const db = getDb();
    const jobs = db
      .prepare(`SELECT node_id, status FROM jobs WHERE episode_id = ? ORDER BY attempt DESC`)
      .all(episodeId) as Array<{ node_id: PipelineNodeId; status: NodeRunStatus }>;

    const latest = new Map<PipelineNodeId, NodeRunStatus>();
    for (const j of jobs) {
      if (!latest.has(j.node_id)) {
        latest.set(j.node_id, j.status);
      }
    }

    for (const nodeId of EXECUTION_ORDER) {
      const status = latest.get(nodeId);
      if (!status || status === 'idle' || status === 'queued' || status === 'failed') {
        if (nodeId === 'vision_check' && !this.resolveEpisodeMp4OnDisk(episodeId)) {
          db.prepare(
            `UPDATE jobs SET status = 'queued', error_message = NULL WHERE episode_id = ? AND node_id = 'remotion_render'`
          ).run(episodeId);
          return 'remotion_render';
        }
        return nodeId;
      }
    }

    return null;
  }

  async tickEpisode(
    episodeId: string,
    options: { skipTelegramSend?: boolean } = {}
  ): Promise<{ advancedNode: PipelineNodeId | null; nodes: NodeStateSnapshot[] }> {
    if (!this.activePipelines.has(episodeId)) {
      this.recoverStaleRunningJobs(episodeId);
    }
    let nextNode = this.getNextRunnableNode(episodeId);

    if (!nextNode) {
      const db = getDb();
      const ep = db.prepare(`SELECT * FROM episodes WHERE id = ?`).get(episodeId) as
        | EpisodeRow
        | undefined;
      const jobs = db
        .prepare(`SELECT node_id, status FROM jobs WHERE episode_id = ? ORDER BY attempt DESC`)
        .all(episodeId) as Array<{ node_id: PipelineNodeId; status: NodeRunStatus }>;
      const latest = new Map<PipelineNodeId, NodeRunStatus>();
      for (const j of jobs) {
        if (!latest.has(j.node_id)) latest.set(j.node_id, j.status);
      }

      if (
        ep &&
        (ep.approval_status === 'approved_schedule' || ep.approval_status === 'approved_publish') &&
        (latest.get('youtube_post') === 'queued' || latest.get('youtube_post') === 'failed')
      ) {
        nextNode = 'youtube_post';
      } else if (
        ep &&
        ep.youtube_video_id &&
        latest.get('youtube_post') === 'completed' &&
        (latest.get('analytics_lessons') === 'queued' || latest.get('analytics_lessons') === 'idle')
      ) {
        const isScheduledNotLiveYet =
          ep.status === 'scheduled' &&
          !ep.published_at &&
          (!ep.scheduled_at || new Date(ep.scheduled_at).getTime() > Date.now());
        if (isScheduledNotLiveYet) {
          logger.log(
            'analytics_lessons',
            `Tick: Part ${ep.part_number} is scheduled for ${ep.scheduled_at || 'future'} and not live yet — skipping premature analytics check.`,
            'info',
            episodeId
          );
          return { advancedNode: null, nodes: this.buildNodeSnapshots(episodeId) };
        }
        nextNode = 'analytics_lessons';
      }
    }

    if (!nextNode) {
      logger.log(
        'system',
        `Tick: all available nodes for episode ${episodeId} are completed or waiting for approval.`,
        'info',
        episodeId
      );
      return { advancedNode: null, nodes: this.buildNodeSnapshots(episodeId) };
    }

    await this.executeSingleNode(episodeId, nextNode, options);

    return {
      advancedNode: nextNode,
      nodes: this.buildNodeSnapshots(episodeId),
    };
  }

  async runEpisodePipeline(
    episodeId: string,
    options: { skipTelegramSend?: boolean } = {}
  ): Promise<NodeStateSnapshot[]> {
    if (this.activePipelines.has(episodeId)) {
      logger.log('system', `Pipeline already running for ${episodeId}.`, 'info', episodeId);
      return this.buildNodeSnapshots(episodeId);
    }

    this.recoverStaleRunningJobs(episodeId);
    this.activePipelines.add(episodeId);
    this.isRunning = true;

    try {
      this.planEpisode(episodeId);

      while (this.isRunning) {
        const nextNode = this.getNextRunnableNode(episodeId);
        if (!nextNode) {
          break;
        }
        await this.executeSingleNode(episodeId, nextNode, options);
        if (nextNode === 'telegram_approval') {
          break;
        }
      }
    } catch (err) {
      logger.log(
        'system',
        `Pipeline stopped on error: ${(err as Error).message}`,
        'error',
        episodeId,
        null,
        { refresh: true }
      );
    } finally {
      this.activePipelines.delete(episodeId);
      if (this.activePipelines.size === 0) {
        this.isRunning = false;
      }
    }

    return this.buildNodeSnapshots(episodeId);
  }

  toggleResume(episodeId?: string): {
    isRunning: boolean;
    pollingActive: boolean;
    createdSeriesId?: string;
    createdEpisodeId?: string;
  } {
    const currentlyRunning = this.isRunning || this.activePipelines.size > 0;
    if (currentlyRunning) {
      this.isRunning = false;
      logger.log(
        'system',
        'Orchestrator PAUSED by operator.',
        'warn',
        episodeId ?? null,
        null,
        { refresh: true }
      );
      return this.getFlags();
    }

    void telegramBot.startOrReloadPolling();
    const db = getDb();
    let targetEpisodeId = episodeId;
    let contextSeriesId: string | undefined;

    if (targetEpisodeId) {
      const ep = db
        .prepare(
          `SELECT e.id, e.series_id, e.part_number, e.status, e.approval_status, e.youtube_video_id, e.hook, s.title as series_title, s.premise as series_premise
           FROM episodes e
           JOIN series s ON s.id = e.series_id
           WHERE e.id = ?`
        )
        .get(targetEpisodeId) as
        | {
            id: string;
            series_id: string;
            part_number: number;
            status: string;
            approval_status: string;
            youtube_video_id: string | null;
            hook: string;
            series_title: string;
            series_premise: string;
          }
        | undefined;
      if (ep) {
        contextSeriesId = ep.series_id;
        const shouldCheckYtDuplicate =
          ep.part_number === 1 &&
          ep.approval_status !== 'denied_retry' &&
          !ep.youtube_video_id;
        const ytOverlap = shouldCheckYtDuplicate
          ? findYouTubeStoryOverlap({
              title: ep.series_title,
              premise: ep.series_premise,
              hook: ep.hook,
              excludeSeriesId: ep.series_id,
            })
          : { matched: false, reason: null };

        if (ytOverlap.matched) {
          db.prepare(`UPDATE series SET status = 'completed', updated_at = datetime('now') WHERE id = ?`).run(
            ep.series_id
          );
          logger.log(
            'research_idea',
            `Skipped "${ep.series_title}" on Resume — ${ytOverlap.reason}. Starting a brand-new story instead!`,
            'warn',
            ep.id
          );
          this.isRunning = true;
          const started = this.createNewStorySeries({ autoRun: true });
          return {
            ...this.getFlags(),
            createdSeriesId: started.series.id,
            createdEpisodeId: started.episode.id,
          };
        }

        const alreadyDone =
          ep.status === 'published' || ep.status === 'scheduled' || Boolean(ep.youtube_video_id);
        if (alreadyDone && ep.approval_status !== 'denied_retry') {
          targetEpisodeId = undefined;
        }
      }
    }

    if (!contextSeriesId) {
      const activeSeries = db
        .prepare(`SELECT id FROM series WHERE status = 'active' ORDER BY created_at DESC LIMIT 1`)
        .get() as { id: string } | undefined;
      contextSeriesId = activeSeries?.id;
    }

    if (!targetEpisodeId) {
      const row = (
        contextSeriesId
          ? db
              .prepare(
                `SELECT id FROM episodes
                 WHERE series_id = ?
                   AND ((status NOT IN ('published', 'scheduled') AND youtube_video_id IS NULL) OR approval_status = 'denied_retry')
                 ORDER BY part_number DESC, created_at DESC LIMIT 1`
              )
              .get(contextSeriesId)
          : undefined
      ) as { id: string } | undefined;

      const globalRow =
        row ??
        (db
          .prepare(
            `SELECT id FROM episodes
             WHERE (status NOT IN ('published', 'scheduled') AND youtube_video_id IS NULL) OR approval_status = 'denied_retry'
             ORDER BY created_at DESC, part_number DESC LIMIT 1`
          )
          .get() as { id: string } | undefined);

      targetEpisodeId = globalRow?.id;
    }

    // All existing parts are done/scheduled: either queue Part N+1 or start a fresh story series when finished
    if (!targetEpisodeId && contextSeriesId) {
      const gate = this.canQueueNextPartForSeries(contextSeriesId);
      if (gate.allowed) {
        this.isRunning = true;
        const created = this.createNewStoryPart(contextSeriesId, undefined, true);
        return {
          ...this.getFlags(),
          createdSeriesId: contextSeriesId,
          createdEpisodeId: created.episode.id,
        };
      }
      if (this.isSeriesFinished(contextSeriesId)) {
        this.isRunning = true;
        const started = this.createNewStorySeries({ autoRun: true });
        return {
          ...this.getFlags(),
          createdSeriesId: started.series.id,
          createdEpisodeId: started.episode.id,
        };
      }
    }

    if (!targetEpisodeId) {
      logger.log(
        'system',
        'No pending episodes found. Click "New Story Part" or "Start New Story" to begin.',
        'info',
        episodeId ?? null,
        null,
        { refresh: true }
      );
      return this.getFlags();
    }

    this.isRunning = true;
    logger.log(
      'system',
      'Orchestrator RESUMED — executing pipeline stages up to Telegram approval.',
      'success',
      targetEpisodeId,
      null,
      { refresh: true }
    );
    void this.runEpisodePipeline(targetEpisodeId);
    return this.getFlags();
  }
}

export const orchestrator = new PipelineOrchestrator();
