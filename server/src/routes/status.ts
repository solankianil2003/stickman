import { Router } from 'express';
import { getIntegrationBadges } from '../services/settingsStore.js';
import { orchestrator } from '../services/orchestrator.js';
import { getYouTubeAuthStatus } from '../services/youtubeAuth.js';

export const statusRouter = Router();

statusRouter.get('/', async (_req, res) => {
  const { isRunning, pollingActive } = orchestrator.getFlags();
  const ytAuth = await getYouTubeAuthStatus(false);
  res.json({
    ok: true,
    badges: getIntegrationBadges(pollingActive, ytAuth),
    isRunning,
    pollingActive,
    youtubeAuth: ytAuth,
    timestamp: new Date().toISOString(),
  });
});
