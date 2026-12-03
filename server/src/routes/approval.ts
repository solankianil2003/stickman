import { Router } from 'express';
import type { ApprovalAction, EpisodeMetadata } from '@stickman/shared';
import { getDb } from '../db/index.js';
import {
  applyApprovalDecision,
  autoOptimizeEpisodeSeo,
  buildDefaultMetadata,
  getEpisodeRow,
  updateEpisodeMetadata,
} from '../services/approvalService.js';
import { orchestrator } from '../services/orchestrator.js';
import { generateSampleTestVideo } from '../services/sampleVideo.js';
import { sendForApproval, telegramBot } from '../services/telegramBot.js';
import { uploadEpisodeToYouTube, type YouTubePublishMode } from '../services/youtubeUploadService.js';

export const approvalRouter = Router();

approvalRouter.post('/send-test', async (req, res) => {
  try {
    const body = (req.body || {}) as { episodeId?: string };
    let targetEpisodeId = body.episodeId;

    if (!targetEpisodeId) {
      const db = getDb();
      const row = db
        .prepare(`SELECT id FROM episodes ORDER BY created_at DESC LIMIT 1`)
        .get() as { id: string } | undefined;
      if (!row) {
        res.status(404).json({ error: 'No episode found in database.' });
        return;
      }
      targetEpisodeId = row.id;
    }

    const episode = getEpisodeRow(targetEpisodeId);
    const metadata = buildDefaultMetadata(episode);
    const videoPath = await generateSampleTestVideo(
      episode.id,
      metadata.title,
      episode.part_number
    );

    const sent = await sendForApproval(episode.id, videoPath, metadata);
    res.json({
      ok: true,
      ...sent,
      metadata,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

approvalRouter.post('/send', async (req, res) => {
  try {
    const { episodeId, videoPath, metadata } = req.body as {
      episodeId?: string;
      videoPath?: string;
      metadata?: EpisodeMetadata;
    };

    if (!episodeId) {
      res.status(400).json({ error: 'episodeId is required' });
      return;
    }

    const episode = getEpisodeRow(episodeId);
    const resolvedMetadata = metadata ?? buildDefaultMetadata(episode);
    const resolvedVideoPath =
      videoPath ||
      episode.video_path ||
      (await generateSampleTestVideo(episode.id, resolvedMetadata.title, episode.part_number));

    const sent = await sendForApproval(episode.id, resolvedVideoPath, resolvedMetadata);
    res.json({ ok: true, ...sent, metadata: resolvedMetadata });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

approvalRouter.post('/respond', (req, res) => {
  try {
    const { episodeId, action, feedback, autoTrigger } = req.body as {
      episodeId?: string;
      action?: ApprovalAction;
      feedback?: string;
      autoTrigger?: boolean;
    };

    if (!episodeId || !action) {
      res.status(400).json({ error: 'episodeId and action are required' });
      return;
    }

    const validActions: ApprovalAction[] = [
      'approve_schedule',
      'approve_publish',
      'deny_improve',
      'edit_metadata',
    ];
    if (!validActions.includes(action)) {
      res.status(400).json({ error: `Invalid action "${action}"` });
      return;
    }

    const result = applyApprovalDecision({
      episodeId,
      action,
      source: 'web',
      actor: 'Web Operator',
      feedback,
    });

    if (autoTrigger !== false) {
      if (action === 'deny_improve') {
        void orchestrator.runEpisodePipeline(episodeId);
      } else if (action === 'approve_schedule') {
        void uploadEpisodeToYouTube(episodeId, 'schedule').catch(() => {});
      } else if (action === 'approve_publish') {
        void uploadEpisodeToYouTube(episodeId, 'publish_now').catch(() => {});
      }
    }

    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

approvalRouter.post('/:episodeId/upload', async (req, res) => {
  try {
    const { episodeId } = req.params;
    const { mode, customScheduleIso } = (req.body || {}) as {
      mode?: YouTubePublishMode;
      customScheduleIso?: string;
    };
    const episode = getEpisodeRow(episodeId);
    const resolvedMode: YouTubePublishMode =
      mode || (episode.approval_status === 'approved_publish' ? 'publish_now' : 'schedule');

    const result = await uploadEpisodeToYouTube(episodeId, resolvedMode, customScheduleIso);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

approvalRouter.put('/:episodeId/metadata', (req, res) => {
  try {
    const { episodeId } = req.params;
    const { title, description, hashtags, tags, keywords, comment_hook } =
      req.body as Partial<EpisodeMetadata>;
    const episode = getEpisodeRow(episodeId);
    const current = buildDefaultMetadata(episode);

    const updated = updateEpisodeMetadata(
      episodeId,
      {
        title: title ?? current.title,
        description: description ?? current.description,
        hashtags: Array.isArray(hashtags) ? hashtags : current.hashtags,
        tags: Array.isArray(tags) ? tags : current.tags,
        keywords: Array.isArray(keywords) ? keywords : current.keywords,
        comment_hook: comment_hook ?? current.comment_hook,
      },
      'Web Operator'
    );
    res.json({ ok: true, metadata: updated });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

approvalRouter.post('/:episodeId/optimize-seo', (req, res) => {
  try {
    const { episodeId } = req.params;
    const metadata = autoOptimizeEpisodeSeo(episodeId);
    res.json({ ok: true, metadata });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

approvalRouter.post('/telegram/reload', async (_req, res) => {
  const result = await telegramBot.startOrReloadPolling();
  res.json({ ok: !result.error, ...result });
});
