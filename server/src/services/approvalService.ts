import crypto from 'node:crypto';
import type {
  ApprovalAction,
  ApprovalStatus,
  Episode,
  EpisodeMetadata,
  Lesson,
  NodeRunStatus,
  PipelineNodeId,
} from '@stickman/shared';
import { getDb } from '../db/index.js';
import { logger } from './logger.js';
import { getStudioSettings } from './settingsStore.js';
import { computeNextUsPeakSlot } from './youtubeUploadService.js';

interface EpisodeDbRow {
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
  approval_status: ApprovalStatus;
  revision_count: number;
  youtube_video_id: string | null;
  youtube_url: string | null;
  analytics_json: string | null;
  scheduled_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export function inferLessonCategory(feedback: string): Lesson['category'] {
  const lower = feedback.toLowerCase();
  if (/(hook|first 3|opening|attention|intro)/.test(lower)) return 'hook';
  if (/(pace|pacing|slow|fast|speed|cut|timing|beat)/.test(lower)) return 'pacing';
  if (/(camera|zoom|closeup|wide|shot|frame|angle)/.test(lower)) return 'camera';
  if (/(emotion|face|smirk|angry|shock|expression|act)/.test(lower)) return 'emotion';
  if (/(dialogue|line|script|word|joke|punchline)/.test(lower)) return 'dialogue';
  if (/(title|description|tag|hashtag|caption|metadata)/.test(lower)) return 'metadata';
  return 'pacing';
}

function getLatestJob(episodeId: string, nodeId: PipelineNodeId):
  | { id: string; attempt: number; status: NodeRunStatus }
  | undefined {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, attempt, status FROM jobs WHERE episode_id = ? AND node_id = ? ORDER BY attempt DESC, created_at DESC LIMIT 1`
    )
    .get(episodeId, nodeId) as { id: string; attempt: number; status: NodeRunStatus } | undefined;
}

function upsertJobState(params: {
  episodeId: string;
  stage: 1 | 2 | 3;
  nodeId: PipelineNodeId;
  status: NodeRunStatus;
  summary: string;
  payload?: Record<string, unknown> | null;
  incrementAttempt?: boolean;
}): string {
  const db = getDb();
  const existing = getLatestJob(params.episodeId, params.nodeId);

  if (existing && !params.incrementAttempt) {
    db.prepare(`
      UPDATE jobs
      SET status = ?,
          started_at = COALESCE(started_at, datetime('now')),
          finished_at = CASE WHEN ? IN ('completed', 'needs_revision', 'failed') THEN datetime('now') ELSE NULL END,
          payload_json = COALESCE(?, payload_json),
          result_json = ?,
          error_message = NULL
      WHERE id = ?
    `).run(
      params.status,
      params.status,
      params.payload ? JSON.stringify(params.payload) : null,
      JSON.stringify({ summary: params.summary }),
      existing.id
    );
    return existing.id;
  }

  const nextAttempt = existing ? existing.attempt + 1 : 1;
  const newJobId = `job_${params.episodeId}_${params.nodeId}_${nextAttempt}`;
  db.prepare(`
    INSERT INTO jobs (id, episode_id, stage, node_id, status, attempt, payload_json, result_json, started_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    newJobId,
    params.episodeId,
    params.stage,
    params.nodeId,
    params.status,
    nextAttempt,
    params.payload ? JSON.stringify(params.payload) : null,
    JSON.stringify({ summary: params.summary })
  );
  return newJobId;
}

export function getEpisodeRow(episodeId: string): EpisodeDbRow {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM episodes WHERE id = ?`).get(episodeId) as
    | EpisodeDbRow
    | undefined;
  if (!row) {
    throw new Error(`Episode "${episodeId}" not found.`);
  }
  return row;
}

export function buildDefaultMetadata(episode: EpisodeDbRow): EpisodeMetadata {
  if (episode.metadata_json) {
    try {
      const parsed = JSON.parse(episode.metadata_json) as Partial<EpisodeMetadata>;
      if (parsed.title && parsed.description) {
        return {
          title: parsed.title,
          description: parsed.description,
          hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags : ['#Shorts', '#Storytime'],
          tags: Array.isArray(parsed.tags) ? parsed.tags : ['stickman', 'storytime', 'shorts'],
        };
      }
    } catch {
      // fall through to generated default
    }
  }

  return {
    title: `${episode.title} #Shorts`,
    description:
      episode.hook ||
      episode.pov_header ||
      `Part ${episode.part_number} of our stickman story series. Watch until the twist!`,
    hashtags: ['#Shorts', '#StickmanStory', '#Relatable', '#Storytime'],
    tags: ['stickman story', 'us drama shorts', 'animated storytime', `part ${episode.part_number}`],
  };
}

export function markPendingApproval(
  episodeId: string,
  metadata?: EpisodeMetadata | null,
  extra?: { messageId?: number; chatId?: string; videoPath?: string }
): void {
  const db = getDb();
  const timestamp = new Date().toISOString();

  db.transaction(() => {
    db.prepare(`
      UPDATE episodes
      SET approval_status = 'pending_approval',
          status = 'awaiting_approval',
          metadata_json = COALESCE(?, metadata_json),
          video_path = COALESCE(?, video_path),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      metadata ? JSON.stringify(metadata) : null,
      extra?.videoPath ?? null,
      episodeId
    );

    upsertJobState({
      episodeId,
      stage: 2,
      nodeId: 'telegram_approval',
      status: 'waiting_approval',
      summary: `Sent Part to Telegram (${timestamp}) — awaiting human approval`,
      payload: extra ?? null,
    });
  })();

  logger.log(
    'telegram_approval',
    `[${timestamp}] Sent approval card for episode ${episodeId} (status: pending_approval).`,
    'info',
    episodeId,
    null,
    { timestamp, approval_status: 'pending_approval', refresh: true, ...extra }
  );
}

export function applyApprovalDecision(params: {
  episodeId: string;
  action: ApprovalAction;
  source: 'telegram' | 'web';
  actor?: string;
  feedback?: string;
}): {
  episodeId: string;
  partNumber: number;
  title: string;
  approvalStatus: ApprovalStatus;
  episodeStatus: Episode['status'];
  lessonId: string | null;
  timestamp: string;
} {
  const db = getDb();
  const episode = getEpisodeRow(params.episodeId);
  const timestamp = new Date().toISOString();
  const actorLabel = params.actor || (params.source === 'telegram' ? 'Telegram User' : 'Web Studio');

  let approvalStatus: ApprovalStatus;
  let episodeStatus: Episode['status'];
  let lessonId: string | null = null;

  if (params.action === 'approve_schedule') {
    approvalStatus = 'approved_schedule';
    episodeStatus = 'scheduled';
    const settings = getStudioSettings();
    const peakIso = computeNextUsPeakSlot(settings.youtube_peak_hours_est);

    db.transaction(() => {
      db.prepare(`
        UPDATE episodes
        SET approval_status = ?,
            status = ?,
            scheduled_at = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(approvalStatus, episodeStatus, peakIso, episode.id);

      upsertJobState({
        episodeId: episode.id,
        stage: 2,
        nodeId: 'telegram_approval',
        status: 'completed',
        summary: `Approved & Scheduled for ${peakIso} via ${params.source}`,
      });

      upsertJobState({
        episodeId: episode.id,
        stage: 3,
        nodeId: 'youtube_post',
        status: 'queued',
        summary: `Queued for scheduled YouTube Shorts upload (${peakIso})`,
        payload: { mode: 'schedule', scheduledAt: peakIso, approvedAt: timestamp },
      });
    })();

    logger.log(
      'telegram_approval',
      `[${timestamp}] APPROVED & SCHEDULED Part ${episode.part_number} ("${episode.title}") by ${actorLabel} via ${params.source}.`,
      'success',
      episode.id,
      null,
      { timestamp, action: params.action, approval_status: approvalStatus, source: params.source, refresh: true }
    );
  } else if (params.action === 'approve_publish') {
    approvalStatus = 'approved_publish';
    episodeStatus = 'approved';

    db.transaction(() => {
      db.prepare(`
        UPDATE episodes
        SET approval_status = ?,
            status = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(approvalStatus, episodeStatus, episode.id);

      upsertJobState({
        episodeId: episode.id,
        stage: 2,
        nodeId: 'telegram_approval',
        status: 'completed',
        summary: `Approved & Publish Now via ${params.source} (${timestamp})`,
      });

      upsertJobState({
        episodeId: episode.id,
        stage: 3,
        nodeId: 'youtube_post',
        status: 'queued',
        summary: 'Approved for immediate YouTube Shorts publish',
        payload: { mode: 'publish_now', approvedAt: timestamp },
      });
    })();

    logger.log(
      'telegram_approval',
      `[${timestamp}] APPROVED & PUBLISH NOW Part ${episode.part_number} ("${episode.title}") by ${actorLabel} via ${params.source}.`,
      'success',
      episode.id,
      null,
      { timestamp, action: params.action, approval_status: approvalStatus, source: params.source, refresh: true }
    );
  } else if (params.action === 'deny_improve') {
    approvalStatus = 'denied_retry';
    episodeStatus = 'revising';
    const trimmedFeedback = params.feedback?.trim() || '';
    const newLessonId = `lesson_${crypto.randomBytes(5).toString('hex')}`;
    lessonId = newLessonId;

    const noteText =
      trimmedFeedback ||
      'Denied via approval gate without custom note — run directing & pacing optimization pass on existing script.';
    const ruleSummary = trimmedFeedback
      ? `Apply director optimization on Part ${episode.part_number}: ${trimmedFeedback}`
      : `Tighten pacing, camera cuts, and emotional punch on existing Part ${episode.part_number} script.`;
    const category = trimmedFeedback ? inferLessonCategory(trimmedFeedback) : 'pacing';

    // IMPORTANT: Preserve episode.script_json intact while marking for performance/directing optimization pass
    db.transaction(() => {
      db.prepare(`
        UPDATE episodes
        SET approval_status = ?,
            status = ?,
            revision_count = revision_count + 1,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(approvalStatus, episodeStatus, episode.id);

      db.prepare(`
        INSERT INTO lessons (
          id, series_id, episode_id, source, category, pattern_type, feedback_note, rule_summary
        ) VALUES (?, ?, ?, 'human_denial', ?, 'improvement', ?, ?)
      `).run(newLessonId, episode.series_id, episode.id, category, noteText, ruleSummary);

      upsertJobState({
        episodeId: episode.id,
        stage: 2,
        nodeId: 'telegram_approval',
        status: 'needs_revision',
        summary: `Denied & Improve (${timestamp}) — optimization pass requested`,
      });

      upsertJobState({
        episodeId: episode.id,
        stage: 1,
        nodeId: 'script_directing',
        status: 'queued',
        incrementAttempt: true,
        summary: trimmedFeedback
          ? `Directing optimization pass (v${episode.revision_count + 1}) queued: "${trimmedFeedback}"`
          : `Performance/directing optimization pass (v${episode.revision_count + 1}) queued (preserving script)`,
        payload: {
          optimizationPass: true,
          preserveScript: true,
          feedback: trimmedFeedback || null,
          lessonId: newLessonId,
          requestedAt: timestamp,
        },
      });

      for (const downstreamNode of ['tts_lipsync', 'remotion_render', 'vision_check', 'title_description'] as const) {
        db.prepare(`
          UPDATE jobs
          SET status = 'queued',
              finished_at = NULL,
              error_message = NULL,
              result_json = NULL
          WHERE id = (
            SELECT id FROM jobs WHERE episode_id = ? AND node_id = ? ORDER BY attempt DESC LIMIT 1
          )
        `).run(episode.id, downstreamNode);
      }
    })();

    logger.log(
      'telegram_approval',
      `[${timestamp}] DENIED & IMPROVE Part ${episode.part_number} by ${actorLabel} via ${params.source} (script preserved, revision #${episode.revision_count + 1})${trimmedFeedback ? ` — Feedback: "${trimmedFeedback}"` : ''}.`,
      'warn',
      episode.id,
      null,
      {
        timestamp,
        action: params.action,
        approval_status: approvalStatus,
        lessonId: newLessonId,
        feedback: trimmedFeedback || null,
        preserveScript: true,
        refresh: true,
      }
    );
  } else {
    approvalStatus = 'editing';
    episodeStatus = 'awaiting_approval';

    db.transaction(() => {
      db.prepare(`
        UPDATE episodes
        SET approval_status = ?,
            status = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(approvalStatus, episodeStatus, episode.id);

      upsertJobState({
        episodeId: episode.id,
        stage: 2,
        nodeId: 'telegram_approval',
        status: 'waiting_approval',
        summary: `Editing metadata via ${params.source} (${timestamp})`,
      });
    })();

    logger.log(
      'telegram_approval',
      `[${timestamp}] EDIT METADATA requested for Part ${episode.part_number} by ${actorLabel} via ${params.source}.`,
      'info',
      episode.id,
      null,
      { timestamp, action: params.action, approval_status: approvalStatus, refresh: true }
    );
  }

  return {
    episodeId: episode.id,
    partNumber: episode.part_number,
    title: episode.title,
    approvalStatus,
    episodeStatus,
    lessonId,
    timestamp,
  };
}

export function attachDenialFeedback(
  lessonId: string,
  episodeId: string,
  feedback: string,
  actor = 'Telegram User'
): void {
  const db = getDb();
  const trimmed = feedback.trim();
  if (!trimmed) return;

  const timestamp = new Date().toISOString();
  const category = inferLessonCategory(trimmed);
  const ruleSummary = `Apply director optimization: ${trimmed}`;

  db.transaction(() => {
    db.prepare(`
      UPDATE lessons
      SET category = ?,
          feedback_note = ?,
          rule_summary = ?
      WHERE id = ?
    `).run(category, trimmed, ruleSummary, lessonId);

    const directingJob = getLatestJob(episodeId, 'script_directing');
    if (directingJob) {
      db.prepare(`
        UPDATE jobs
        SET payload_json = ?,
            result_json = ?
        WHERE id = ?
      `).run(
        JSON.stringify({
          optimizationPass: true,
          preserveScript: true,
          feedback: trimmed,
          lessonId,
          updatedAt: timestamp,
        }),
        JSON.stringify({
          summary: `Directing optimization pass queued (preserving script): "${trimmed}"`,
        }),
        directingJob.id
      );
    }
  })();

  logger.log(
    'telegram_approval',
    `[${timestamp}] Stored ${actor} improvement feedback in Lessons (${category}): "${trimmed}"`,
    'info',
    episodeId,
    null,
    { timestamp, lessonId, category, feedback: trimmed, refresh: true }
  );
}

export function updateEpisodeMetadata(
  episodeId: string,
  metadata: EpisodeMetadata,
  actor = 'Operator'
): EpisodeMetadata {
  const db = getDb();
  getEpisodeRow(episodeId);
  const timestamp = new Date().toISOString();

  const normalized: EpisodeMetadata = {
    title: metadata.title.trim(),
    description: metadata.description.trim(),
    hashtags: metadata.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).filter(Boolean),
    tags: metadata.tags.map((t) => t.trim()).filter(Boolean),
  };

  db.prepare(`
    UPDATE episodes
    SET title = ?,
        metadata_json = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(normalized.title, JSON.stringify(normalized), episodeId);

  logger.log(
    'title_description',
    `[${timestamp}] Updated metadata for episode ${episodeId} by ${actor}: "${normalized.title}".`,
    'success',
    episodeId,
    null,
    { timestamp, metadata: normalized, refresh: true }
  );

  return normalized;
}
