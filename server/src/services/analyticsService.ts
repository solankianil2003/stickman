import crypto from 'node:crypto';
import type { EpisodeAnalyticsSnapshot, Lesson } from '@stickman/shared';
import { getDb } from '../db/index.js';
import { getEpisodeRow } from './approvalService.js';
import { callJsonLlm } from './llmClient.js';
import { logger } from './logger.js';
import { getStudioSettings } from './settingsStore.js';
import { telegramBot } from './telegramBot.js';
import { getAuthenticatedYouTubeClient, getGoogle } from './youtubeAuth.js';

export function classifyEpisodePerformance(params: {
  views: number;
  retentionPct: number | null;
  hitViews: number;
  hitRetentionPct: number;
  flopViews: number;
  flopRetentionPct: number;
}): 'hit' | 'flop' | 'normal' {
  const { views, retentionPct, hitViews, hitRetentionPct, flopViews, flopRetentionPct } = params;
  if (views >= hitViews || (retentionPct !== null && retentionPct >= hitRetentionPct)) {
    return 'hit';
  }
  if (views <= flopViews || (retentionPct !== null && retentionPct <= flopRetentionPct)) {
    return 'flop';
  }
  return 'normal';
}

export async function analyzeEpisodeAnalytics(
  episodeId: string,
  options: {
    force?: boolean;
    mockMetrics?: {
      views: number;
      likes: number;
      comments: number;
      retentionPct: number | null;
      avgViewDurationSec: number | null;
    };
  } = {}
): Promise<EpisodeAnalyticsSnapshot> {
  const db = getDb();
  const episode = getEpisodeRow(episodeId);
  const settings = getStudioSettings();

  if (!episode.youtube_video_id && !options.mockMetrics) {
    throw new Error(`Episode "${episodeId}" has no youtube_video_id yet.`);
  }

  const minAgeHours = Math.max(1, settings.analytics_min_age_hours || 48);
  const nowMs = Date.now();
  const scheduledMs = episode.scheduled_at ? new Date(episode.scheduled_at).getTime() : NaN;
  const publishedMs = episode.published_at ? new Date(episode.published_at).getTime() : NaN;
  const isScheduledNotLiveYet =
    !options.mockMetrics &&
    episode.status === 'scheduled' &&
    (!episode.published_at || Number.isNaN(publishedMs)) &&
    (Number.isNaN(scheduledMs) || scheduledMs > nowMs);

  if (isScheduledNotLiveYet) {
    const releaseLabel = episode.scheduled_at || 'its scheduled time';
    logger.log(
      'analytics_lessons',
      `Skipped analytics check for Part ${episode.part_number}: scheduled for ${releaseLabel} and not live yet.`,
      'info',
      episodeId,
      null,
      { refresh: true }
    );
    db.prepare(`
      UPDATE jobs
      SET status = 'queued',
          error_message = NULL,
          result_json = ?
      WHERE id = (SELECT id FROM jobs WHERE episode_id = ? AND node_id = 'analytics_lessons' ORDER BY attempt DESC LIMIT 1)
    `).run(
      JSON.stringify({ summary: `Waiting for scheduled publish (${releaseLabel})` }),
      episodeId
    );
    return {
      checked_at: new Date(nowMs).toISOString(),
      views: 0,
      likes: 0,
      comments: 0,
      retention_pct: null,
      avg_view_duration_sec: null,
      verdict: 'normal',
      spinoff_idea: null,
    };
  }

  let views = options.mockMetrics?.views ?? 0;
  let likes = options.mockMetrics?.likes ?? 0;
  let comments = options.mockMetrics?.comments ?? 0;
  let retentionPct: number | null = options.mockMetrics?.retentionPct ?? null;
  let avgViewDurationSec: number | null = options.mockMetrics?.avgViewDurationSec ?? null;

  if (!options.mockMetrics) {
    const { oauth2Client } = await getAuthenticatedYouTubeClient();
    const google = await getGoogle();
    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    const statsRes = await youtube.videos.list({
      part: ['statistics', 'contentDetails'],
      id: [episode.youtube_video_id!],
    });
    const item = statsRes.data.items?.[0];
    if (!item) {
      throw new Error(`YouTube video "${episode.youtube_video_id}" not found.`);
    }

    views = Number(item.statistics?.viewCount ?? 0);
    likes = Number(item.statistics?.likeCount ?? 0);
    comments = Number(item.statistics?.commentCount ?? 0);

    // Fetch retention from YouTube Analytics API v2 (non-fatal if newly published or channel has no report yet)
    try {
      const ytAnalytics = google.youtubeAnalytics({ version: 'v2', auth: oauth2Client });
      const endDate = new Date().toISOString().slice(0, 10);
      const startDate = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
      const report = await ytAnalytics.reports.query({
        ids: 'channel==MINE',
        startDate,
        endDate,
        metrics: 'views,averageViewDuration,averageViewPercentage',
        filters: `video==${episode.youtube_video_id}`,
      });
      const row = report.data.rows?.[0];
      if (row) {
        avgViewDurationSec = typeof row[1] === 'number' ? Number(row[1]) : null;
        retentionPct = typeof row[2] === 'number' ? Number(row[2]) : null;
      }
    } catch {
      // Analytics API may lag or lack data for brand new Shorts
    }
  }

  let verdict = classifyEpisodePerformance({
    views,
    retentionPct,
    hitViews: settings.analytics_hit_views,
    hitRetentionPct: settings.analytics_hit_retention_pct,
    flopViews: settings.analytics_flop_views,
    flopRetentionPct: settings.analytics_flop_retention_pct,
  });

  const liveAnchorMs = !Number.isNaN(publishedMs) ? publishedMs : scheduledMs;
  const liveHours = Number.isNaN(liveAnchorMs) ? minAgeHours : Math.max(0, (nowMs - liveAnchorMs) / 3600_000);
  const tooEarlyForFlop = !options.mockMetrics && verdict === 'flop' && liveHours < minAgeHours;
  if (tooEarlyForFlop) {
    verdict = 'normal';
  }

  let spinoffIdea: string | null = null;
  const checkedAt = new Date().toISOString();

  const metricsSummary = {
    views,
    likes,
    comments,
    retentionPct,
    avgViewDurationSec,
    verdict,
  };

  if (verdict === 'hit') {
    let hitRule = `Replicate high-performing hook ("${episode.hook}") and fast camera-cut pacing from Part ${episode.part_number}.`;
    let spinoffTitle = `Spin-off: ${episode.title.replace(/^Part \d+:\s*/i, '')} — Alternate POV`;
    let spinoffPremise = `Spin-off inspired by hit Part ${episode.part_number} (${views} views, ${retentionPct ?? 'N/A'}% retention).`;

    try {
      const { data } = await callJsonLlm<{
        winning_rule?: string;
        spinoff_title?: string;
        spinoff_premise?: string;
      }>({
        systemPrompt:
          'Analyze a HIT YouTube Short and return ONLY JSON: { "winning_rule": string, "spinoff_title": string, "spinoff_premise": string }.',
        userPrompt: JSON.stringify({
          title: episode.title,
          hook: episode.hook,
          pov_header: episode.pov_header,
          metrics: metricsSummary,
          scenes_count: episode.script_json ? JSON.parse(episode.script_json).length : 0,
        }),
        temperature: 0.6,
        nodeId: 'analytics_lessons',
        episodeId,
      });
      if (data.winning_rule) hitRule = data.winning_rule;
      if (data.spinoff_title) spinoffTitle = data.spinoff_title;
      if (data.spinoff_premise) spinoffPremise = data.spinoff_premise;
    } catch {
      // use structured fallback
    }

    spinoffIdea = `${spinoffTitle} — ${spinoffPremise}`;
    const lessonId = `lesson_hit_${crypto.randomBytes(4).toString('hex')}`;
    const spinoffSeriesId = `series_spinoff_${crypto.randomBytes(4).toString('hex')}`;

    db.transaction(() => {
      db.prepare(`
        INSERT INTO lessons (
          id, series_id, episode_id, source, category, pattern_type,
          feedback_note, rule_summary, metrics_json
        ) VALUES (?, ?, ?, 'youtube_analytics', 'hook', 'hit', ?, ?, ?)
      `).run(
        lessonId,
        episode.series_id,
        episodeId,
        `HIT Short (${views} views, ${retentionPct ?? 'N/A'}% retention): ${spinoffIdea}`,
        hitRule,
        JSON.stringify(metricsSummary)
      );

      db.prepare(`
        INSERT INTO series (id, title, premise, genre, target_audience, status)
        VALUES (?, ?, ?, 'US Relatable Drama (Hit Spin-off)', 'USA 18-44 Shorts', 'paused')
      `).run(spinoffSeriesId, spinoffTitle, spinoffPremise);
    })();

    logger.log(
      'analytics_lessons',
      `HIT detected for Part ${episode.part_number} (${views} views, ${retentionPct ?? 'N/A'}% retention)! Saved winning lesson & queued spin-off "${spinoffTitle}".`,
      'success',
      episodeId,
      null,
      { refresh: true, verdict, spinoffSeriesId }
    );
  } else if (verdict === 'flop') {
    let category: Lesson['category'] = 'hook';
    let feedbackNote = `FLOP Short (${views} views, ${retentionPct ?? 'N/A'}% retention): weak early hook or slow pacing.`;
    let ruleSummary = `Avoid slow setup; open Part 1 within 1.5s with sharper visual conflict and closeup_speaker cut.`;

    try {
      const { data } = await callJsonLlm<{
        category?: Lesson['category'];
        diagnosis?: string;
        avoidance_rule?: string;
      }>({
        systemPrompt:
          'Diagnose a low-performing YouTube Short and return ONLY JSON: { "category": "hook"|"pacing"|"camera"|"emotion"|"dialogue"|"metadata", "diagnosis": string, "avoidance_rule": string }.',
        userPrompt: JSON.stringify({
          title: episode.title,
          hook: episode.hook,
          pov_header: episode.pov_header,
          metrics: metricsSummary,
          script: episode.script_json ? JSON.parse(episode.script_json) : [],
        }),
        temperature: 0.4,
        nodeId: 'analytics_lessons',
        episodeId,
      });
      if (data.category) category = data.category;
      if (data.diagnosis) feedbackNote = `FLOP (${views} views, ${retentionPct ?? 'N/A'}% retention): ${data.diagnosis}`;
      if (data.avoidance_rule) ruleSummary = data.avoidance_rule;
    } catch {
      // use structured fallback
    }

    const lessonId = `lesson_flop_${crypto.randomBytes(4).toString('hex')}`;
    db.prepare(`
      INSERT INTO lessons (
        id, series_id, episode_id, source, category, pattern_type,
        feedback_note, rule_summary, metrics_json
      ) VALUES (?, ?, ?, 'youtube_analytics', ?, 'flop', ?, ?, ?)
    `).run(
      lessonId,
      episode.series_id,
      episodeId,
      category,
      feedbackNote,
      ruleSummary,
      JSON.stringify(metricsSummary)
    );

    logger.log(
      'analytics_lessons',
      `FLOP detected for Part ${episode.part_number} (${views} views, ${retentionPct ?? 'N/A'}% retention) — saved avoidance rule in Lessons (${category}): ${ruleSummary}`,
      'warn',
      episodeId,
      null,
      { refresh: true, verdict }
    );
  } else {
    logger.log(
      'analytics_lessons',
      tooEarlyForFlop
        ? `Part ${episode.part_number} has only been live ${liveHours.toFixed(1)}h (< ${minAgeHours}h window): ${views} views — skipping FLOP classification.`
        : `Analytics checked for Part ${episode.part_number}: ${views} views, ${retentionPct ?? 'N/A'}% retention (normal range).`,
      'info',
      episodeId,
      null,
      { refresh: true, verdict }
    );
  }

  const snapshot: EpisodeAnalyticsSnapshot = {
    checked_at: checkedAt,
    views,
    likes,
    comments,
    retention_pct: retentionPct,
    avg_view_duration_sec: avgViewDurationSec,
    verdict,
    spinoff_idea: spinoffIdea,
  };

  db.transaction(() => {
    db.prepare(`UPDATE episodes SET analytics_json = ?, updated_at = datetime('now') WHERE id = ?`).run(
      JSON.stringify(snapshot),
      episodeId
    );

    db.prepare(`
      UPDATE jobs
      SET status = 'completed',
          started_at = COALESCE(started_at, datetime('now')),
          finished_at = datetime('now'),
          result_json = ?
      WHERE id = (SELECT id FROM jobs WHERE episode_id = ? AND node_id = 'analytics_lessons' ORDER BY attempt DESC LIMIT 1)
    `).run(
      JSON.stringify({
        summary: `${verdict.toUpperCase()}: ${views} views, ${retentionPct ?? 'N/A'}% retention`,
        ...snapshot,
      }),
      episodeId
    );
  })();

  if (verdict === 'hit' || verdict === 'flop') {
    await telegramBot
      .sendMessageToConfiguredChat(
        `📊 <b>Analytics Report — Part ${episode.part_number}: ${verdict.toUpperCase()}</b>\nViews: <b>${views}</b> | Retention: <b>${retentionPct ?? 'N/A'}%</b>\n${spinoffIdea ? `💡 Spin-off queued: <i>${spinoffIdea}</i>` : '📝 Lesson stored for future scripts.'}`
      )
      .catch(() => {});
  }

  return snapshot;
}

export async function checkEligibleEpisodesForAnalytics(force = false): Promise<
  Array<{ episodeId: string; snapshot: EpisodeAnalyticsSnapshot }>
> {
  const db = getDb();
  const settings = getStudioSettings();
  const minAgeHours = Math.max(1, settings.analytics_min_age_hours || 48);

  const rows = db
    .prepare(`
      SELECT id, published_at, scheduled_at, analytics_json
      FROM episodes
      WHERE youtube_video_id IS NOT NULL
        AND status IN ('published', 'scheduled')
    `)
    .all() as Array<{
    id: string;
    published_at: string | null;
    scheduled_at: string | null;
    analytics_json: string | null;
  }>;

  const cutoffMs = Date.now() - minAgeHours * 3600_000;
  const results: Array<{ episodeId: string; snapshot: EpisodeAnalyticsSnapshot }> = [];

  for (const row of rows) {
    if (!force && row.analytics_json) continue;
    const refTime = row.published_at || row.scheduled_at;
    if (!force && refTime && new Date(refTime).getTime() > cutoffMs) {
      continue;
    }

    try {
      const snapshot = await analyzeEpisodeAnalytics(row.id, { force });
      results.push({ episodeId: row.id, snapshot });
    } catch (err) {
      logger.log(
        'analytics_lessons',
        `Skipped analytics check for ${row.id}: ${(err as Error).message}`,
        'warn',
        row.id
      );
    }
  }

  return results;
}
