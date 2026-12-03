import { Router } from 'express';
import {
  analyzeEpisodeAnalytics,
  checkEligibleEpisodesForAnalytics,
} from '../services/analyticsService.js';

export const analyticsRouter = Router();

analyticsRouter.post('/check', async (req, res) => {
  try {
    const { episodeId, force, mockMetrics } = (req.body || {}) as {
      episodeId?: string;
      force?: boolean;
      mockMetrics?: {
        views: number;
        likes: number;
        comments: number;
        retentionPct: number | null;
        avgViewDurationSec: number | null;
      };
    };

    if (episodeId) {
      const snapshot = await analyzeEpisodeAnalytics(episodeId, {
        force: force !== false,
        mockMetrics,
      });
      res.json({ ok: true, episodeId, snapshot });
      return;
    }

    const results = await checkEligibleEpisodesForAnalytics(Boolean(force));
    res.json({ ok: true, checked: results.length, results });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
