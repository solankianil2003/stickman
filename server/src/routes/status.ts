import { Router } from 'express';
import { getAiQuotaOverview } from '../services/apiKeyPoolService.js';
import { getIntegrationBadges, getStudioSettings } from '../services/settingsStore.js';
import { orchestrator } from '../services/orchestrator.js';
import { getRequestOrigin, getYouTubeAuthStatus } from '../services/youtubeAuth.js';

export const statusRouter = Router();

statusRouter.get('/', async (req, res) => {
  const { isRunning, pollingActive } = orchestrator.getFlags();
  const origin = getRequestOrigin(req);
  const ytAuth = await getYouTubeAuthStatus(false, origin);
  const settings = getStudioSettings(origin);
  res.json({
    ok: true,
    badges: getIntegrationBadges(pollingActive, ytAuth),
    aiQuota: getAiQuotaOverview(settings.primary_llm),
    isRunning,
    pollingActive,
    youtubeAuth: ytAuth,
    timestamp: new Date().toISOString(),
  });
});
