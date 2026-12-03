import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { closeDb, getDb } from './db/index.js';
import { statusRouter } from './routes/status.js';
import { seriesRouter } from './routes/series.js';
import { pipelineRouter } from './routes/pipeline.js';
import { logsRouter } from './routes/logs.js';
import { settingsRouter } from './routes/settings.js';
import { authRouter } from './routes/auth.js';
import { approvalRouter } from './routes/approval.js';
import { renderRouter } from './routes/render.js';
import { analyticsRouter } from './routes/analytics.js';
import { checkEligibleEpisodesForAnalytics } from './services/analyticsService.js';
import { logger } from './services/logger.js';
import { orchestrator } from './services/orchestrator.js';
import { telegramBot } from './services/telegramBot.js';

getDb();
orchestrator.recoverStaleRunningJobs();

const app = express();
const allowedOrigins = Array.from(
  new Set([config.webOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'])
);
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '4mb' }));

app.use('/api/status', statusRouter);
app.use('/api/series', seriesRouter);
app.use('/api/pipeline', pipelineRouter);
app.use('/api/logs', logsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/approval', approvalRouter);
app.use('/api/render', renderRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/auth', authRouter);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'stickman-story-studio' });
});

const server = app.listen(config.port, () => {
  logger.log(
    'system',
    `Backend orchestrator listening on http://localhost:${config.port}`,
    'success'
  );
  console.log(`Server listening on http://localhost:${config.port}`);
  void telegramBot.startOrReloadPolling();

  // Periodic background analytics check for videos older than 48-72h
  const analyticsTimer = setInterval(() => {
    void checkEligibleEpisodesForAnalytics(false).catch(() => {});
  }, 15 * 60_000);
  analyticsTimer.unref();
});

let shuttingDown = false;
async function gracefulShutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  await telegramBot.stopPolling().catch(() => {});
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
    setTimeout(resolve, 1500);
  });
  closeDb();
  process.exit(0);
}

process.on('SIGINT', () => void gracefulShutdown());
process.on('SIGTERM', () => void gracefulShutdown());
