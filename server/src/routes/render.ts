import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { getDb } from '../db/index.js';
import { getEpisodeRow } from '../services/approvalService.js';
import { runRemotionRender } from '../services/renderService.js';
import { runTtsAndLipSync } from '../services/ttsService.js';

export const renderRouter = Router();

renderRouter.post('/preview', async (req, res) => {
  try {
    const { episodeId, useSample } = (req.body || {}) as {
      episodeId?: string;
      useSample?: boolean;
    };

    const db = getDb();
    let targetId = episodeId;
    if (!targetId) {
      const first = db.prepare(`SELECT id FROM episodes ORDER BY created_at DESC LIMIT 1`).get() as
        | { id: string }
        | undefined;
      if (!first) {
        res.status(404).json({ error: 'No episode found in database.' });
        return;
      }
      targetId = first.id;
    }

    if (!useSample) {
      const ep = getEpisodeRow(targetId);
      if (ep.script_json && (!ep.audio_manifest_path || !fs.existsSync(ep.audio_manifest_path))) {
        await runTtsAndLipSync(targetId);
      }
    }

    const { videoPath } = await runRemotionRender(targetId, { useSample });

    res.json({
      ok: true,
      episodeId: targetId,
      videoPath,
      videoUrl: `/api/render/video/${encodeURIComponent(targetId)}?t=${Date.now()}`,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

renderRouter.get('/video/:episodeId', (req, res) => {
  try {
    const episode = getEpisodeRow(req.params.episodeId);
    if (!episode.video_path || !fs.existsSync(episode.video_path)) {
      res.status(404).json({ error: 'No rendered MP4 found for this episode yet.' });
      return;
    }
    res.sendFile(path.resolve(episode.video_path));
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

renderRouter.get('/contact-sheet/:episodeId', (req, res) => {
  try {
    const episode = getEpisodeRow(req.params.episodeId);
    if (!episode.contact_sheet_path || !fs.existsSync(episode.contact_sheet_path)) {
      res.status(404).json({ error: 'No contact sheet generated for this episode yet.' });
      return;
    }
    res.sendFile(path.resolve(episode.contact_sheet_path));
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});
