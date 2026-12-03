import { Router } from 'express';
import { orchestrator } from '../services/orchestrator.js';

export const pipelineRouter = Router();

pipelineRouter.get('/state', (req, res) => {
  const seriesId = typeof req.query.seriesId === 'string' ? req.query.seriesId : undefined;
  const episodeId = typeof req.query.episodeId === 'string' ? req.query.episodeId : undefined;
  res.json(orchestrator.getState(seriesId, episodeId));
});

pipelineRouter.post('/new-part', (req, res) => {
  try {
    const { seriesId, title, autoRun } = req.body as {
      seriesId?: string;
      title?: string;
      autoRun?: boolean;
    };
    const result = orchestrator.createNewStoryPart(seriesId, title, autoRun !== false);
    res.status(201).json(result);
  } catch (err) {
    res.status(409).json({ error: (err as Error).message });
  }
});

pipelineRouter.post('/plan', (req, res) => {
  try {
    const { episodeId } = req.body as { episodeId?: string };
    if (!episodeId) {
      res.status(400).json({ error: 'episodeId is required' });
      return;
    }
    const nodes = orchestrator.planEpisode(episodeId);
    res.json({ nodes });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

pipelineRouter.post('/tick', async (req, res) => {
  try {
    const { episodeId } = req.body as { episodeId?: string };
    if (!episodeId) {
      res.status(400).json({ error: 'episodeId is required' });
      return;
    }
    const result = await orchestrator.tickEpisode(episodeId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

pipelineRouter.post('/run', (req, res) => {
  try {
    const { episodeId } = req.body as { episodeId?: string };
    if (!episodeId) {
      res.status(400).json({ error: 'episodeId is required' });
      return;
    }
    void orchestrator.runEpisodePipeline(episodeId);
    res.json({ ok: true, started: true, episodeId });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

pipelineRouter.post('/resume', (req, res) => {
  const { episodeId } = (req.body || {}) as { episodeId?: string };
  const flags = orchestrator.toggleResume(episodeId);
  res.json(flags);
});
