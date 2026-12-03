import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/index.js';
import { logger } from '../services/logger.js';
import { orchestrator } from '../services/orchestrator.js';

export const seriesRouter = Router();

seriesRouter.get('/', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM series ORDER BY created_at DESC').all();
  res.json({ series: rows });
});

seriesRouter.post('/', (req, res) => {
  const { title, premise, genre, target_audience } = req.body as {
    title?: string;
    premise?: string;
    genre?: string;
    target_audience?: string;
  };

  if (!title?.trim() || !premise?.trim()) {
    res.status(400).json({ error: 'title and premise are required' });
    return;
  }

  const db = getDb();
  const id = `series_${crypto.randomBytes(5).toString('hex')}`;
  db.prepare(`
    INSERT INTO series (id, title, premise, genre, target_audience, status)
    VALUES (?, ?, ?, ?, ?, 'active')
  `).run(
    id,
    title.trim(),
    premise.trim(),
    genre?.trim() || 'US Relatable Drama',
    target_audience?.trim() || 'USA 18-44 Shorts'
  );

  logger.log('research_idea', `Created new series "${title.trim()}".`, 'success');
  const created = db.prepare('SELECT * FROM series WHERE id = ?').get(id);
  res.status(201).json({ series: created });
});

seriesRouter.post('/auto-new', (req, res) => {
  try {
    const { title, premise, autoRun } = (req.body || {}) as {
      title?: string;
      premise?: string;
      autoRun?: boolean;
    };
    const result = orchestrator.createNewStorySeries({
      title,
      premise,
      autoRun: autoRun !== false,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

seriesRouter.post('/:seriesId/parts', (req, res) => {
  try {
    const { title } = req.body as { title?: string };
    const result = orchestrator.createNewStoryPart(req.params.seriesId, title);
    res.status(201).json(result);
  } catch (err) {
    res.status(409).json({ error: (err as Error).message });
  }
});
