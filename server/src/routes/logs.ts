import { Router } from 'express';
import { logger } from '../services/logger.js';

export const logsRouter = Router();

logsRouter.get('/', (req, res) => {
  const limit = Number(req.query.limit || 120);
  const episodeId = typeof req.query.episodeId === 'string' ? req.query.episodeId : undefined;
  res.json({ logs: logger.recent(Math.min(limit, 500), episodeId) });
});

logsRouter.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  logger.addClient(res);

  const heartbeat = setInterval(() => {
    res.write(': ping\n\n');
  }, 15000);

  req.on('close', () => {
    clearInterval(heartbeat);
    logger.removeClient(res);
  });
});
