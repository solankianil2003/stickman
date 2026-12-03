import { Router } from 'express';
import { logger } from '../services/logger.js';
import {
  disconnectYouTube,
  generateYouTubeAuthUrl,
  getRequestOrigin,
  getYouTubeAuthStatus,
  getYouTubeOAuthConfig,
  handleYouTubeOAuthCallback,
} from '../services/youtubeAuth.js';

export const authRouter = Router();

function renderOAuthHtml(title: string, message: string, ok: boolean, channelTitle?: string | null): string {
  const payload = JSON.stringify({
    type: 'yt-oauth-complete',
    ok,
    channelTitle: channelTitle ?? null,
    message,
  });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #090d16; color: #e2e8f0; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
    .card { max-width: 440px; padding: 28px; border-radius: 16px; border: 1px solid #1e293b; background: #0d1322; text-align: center; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; margin-bottom: 12px; background: ${ok ? '#064e3b' : '#4c0519'}; color: ${ok ? '#6ee7b7' : '#fda4af'}; }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 13px; color: #94a3b8; line-height: 1.5; margin: 0 0 20px; }
    a { display: inline-block; background: #4f46e5; color: #fff; text-decoration: none; padding: 9px 16px; border-radius: 8px; font-size: 13px; font-weight: 500; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${ok ? 'Connected' : 'OAuth Error'}</div>
    <h1>${title}</h1>
    <p>${message}</p>
    <a href="/">Return to Studio</a>
  </div>
  <script>
    try {
      if (window.opener) {
        window.opener.postMessage(${payload}, '*');
        setTimeout(() => window.close(), 1200);
      }
    } catch (_) {}
  </script>
</body>
</html>`;
}

authRouter.get('/youtube', async (req, res) => {
  try {
    const origin = getRequestOrigin(req);
    const { configured } = getYouTubeOAuthConfig(origin);
    if (!configured) {
      const errorMsg =
        'YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET are not configured in .env or Settings.';
      if (req.query.format === 'json' || req.accepts(['html', 'json']) === 'json') {
        res.status(400).json({ error: errorMsg });
        return;
      }
      res.status(400).send(renderOAuthHtml('YouTube OAuth Not Configured', errorMsg, false));
      return;
    }

    const { url } = await generateYouTubeAuthUrl(origin);
    if (req.query.format === 'json') {
      res.json({ url });
      return;
    }
    res.redirect(url);
  } catch (err) {
    const msg = (err as Error).message || 'OAuth initialization failed';
    if (req.query.format === 'json' || req.accepts(['html', 'json']) === 'json') {
      res.status(400).json({ error: msg });
      return;
    }
    res.status(400).send(renderOAuthHtml('OAuth Initialization Failed', msg, false));
  }
});

authRouter.get('/youtube/callback', async (req, res) => {
  const errParam = typeof req.query.error === 'string' ? req.query.error : undefined;
  if (errParam) {
    logger.log('youtube_post', `YouTube OAuth2 cancelled/denied: ${errParam}`, 'warn');
    res
      .status(400)
      .send(renderOAuthHtml('YouTube Sign-In Cancelled', `Google returned: ${errParam}`, false));
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : undefined;
  const state = typeof req.query.state === 'string' ? req.query.state : undefined;

  if (!code) {
    res
      .status(400)
      .send(renderOAuthHtml('Missing Authorization Code', 'No OAuth2 code was received from Google.', false));
    return;
  }

  try {
    const origin = getRequestOrigin(req);
    const result = await handleYouTubeOAuthCallback(code, state, origin);
    const msg = result.channelTitle
      ? `Connected YouTube channel "${result.channelTitle}". Offline refresh token saved in local SQLite.`
      : 'YouTube OAuth2 connected and offline refresh token saved in local SQLite.';
    res.send(renderOAuthHtml('YouTube OAuth2 Connected', msg, true, result.channelTitle));
  } catch (err) {
    const msg = (err as Error).message;
    logger.log('youtube_post', `YouTube OAuth2 callback failed: ${msg}`, 'error');
    res.status(500).send(renderOAuthHtml('OAuth2 Token Exchange Failed', msg, false));
  }
});

authRouter.get('/youtube/status', async (req, res) => {
  const forceVerify = req.query.verify === '1' || req.query.verify === 'true';
  const status = await getYouTubeAuthStatus(forceVerify, getRequestOrigin(req));
  res.json(status);
});

authRouter.post('/youtube/disconnect', async (req, res) => {
  await disconnectYouTube();
  const status = await getYouTubeAuthStatus(false, getRequestOrigin(req));
  res.json({ ok: true, status });
});
