import type {
  AiQuotaOverview,
  ApiKeySummary,
  ApprovalAction,
  EpisodeMetadata,
  IntegrationBadge,
  LlmProvider,
  LogEntry,
  PipelineStateResponse,
  StudioSettings,
  YouTubeAuthStatus,
} from '@stickman/shared';

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const text = await res.text();
  let data: unknown = null;
  if (text.trim().length > 0) {
    try {
      data = JSON.parse(text);
    } catch {
      if (!res.ok) {
        throw new Error(`Backend unavailable or returned invalid response (HTTP ${res.status})`);
      }
      throw new Error('Invalid JSON response from server');
    }
  }
  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: string }).error === 'string'
        ? (data as { error: string }).error
        : `Backend server starting or unreachable (HTTP ${res.status})`;
    throw new Error(errMsg);
  }
  if (data === null) {
    throw new Error('Empty response from backend server');
  }
  return data as T;
}

export const api = {
  getStatus: () =>
    jsonFetch<{
      ok: boolean;
      badges: IntegrationBadge[];
      aiQuota: AiQuotaOverview;
      isRunning: boolean;
      pollingActive: boolean;
      youtubeAuth: YouTubeAuthStatus;
      timestamp: string;
    }>('/api/status'),

  getPipelineState: (seriesId?: string, episodeId?: string) => {
    const params = new URLSearchParams();
    if (seriesId) params.set('seriesId', seriesId);
    if (episodeId) params.set('episodeId', episodeId);
    const qs = params.toString();
    return jsonFetch<PipelineStateResponse>(`/api/pipeline/state${qs ? `?${qs}` : ''}`);
  },

  createNewPart: (seriesId: string, title?: string) =>
    jsonFetch<{ episode: { id: string }; autoStarted: boolean }>('/api/pipeline/new-part', {
      method: 'POST',
      body: JSON.stringify({ seriesId, title }),
    }),

  createNewSeries: (title?: string, premise?: string) =>
    jsonFetch<{ series: { id: string }; episode: { id: string }; autoStarted: boolean }>(
      '/api/series/auto-new',
      {
        method: 'POST',
        body: JSON.stringify({ title, premise }),
      }
    ),

  syncYouTubeHistory: () =>
    jsonFetch<{
      ok: boolean;
      videos: import('@stickman/shared').YouTubeChannelVideo[];
      skippedSeriesIds: string[];
      syncedFromApi: boolean;
      error?: string;
    }>('/api/series/sync-youtube', {
      method: 'POST',
    }),

  skipSeries: (seriesId: string) =>
    jsonFetch<{ ok: boolean }>(`/api/series/${encodeURIComponent(seriesId)}/skip`, {
      method: 'POST',
    }),

  planEpisode: (episodeId: string) =>
    jsonFetch('/api/pipeline/plan', {
      method: 'POST',
      body: JSON.stringify({ episodeId }),
    }),

  tickEpisode: (episodeId: string) =>
    jsonFetch('/api/pipeline/tick', {
      method: 'POST',
      body: JSON.stringify({ episodeId }),
    }),

  toggleResume: (episodeId?: string) =>
    jsonFetch<{
      isRunning: boolean;
      pollingActive: boolean;
      createdSeriesId?: string;
      createdEpisodeId?: string;
    }>('/api/pipeline/resume', {
      method: 'POST',
      body: JSON.stringify({ episodeId }),
    }),

  getLogs: (limit = 120) => jsonFetch<{ logs: LogEntry[] }>(`/api/logs?limit=${limit}`),

  getSettings: () =>
    jsonFetch<{ settings: StudioSettings; aiQuota: AiQuotaOverview }>('/api/settings'),

  saveSettings: (payload: Record<string, string>) =>
    jsonFetch<{ settings: StudioSettings; aiQuota: AiQuotaOverview }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getApiKeys: () =>
    jsonFetch<{ keys: ApiKeySummary[]; overview: AiQuotaOverview }>('/api/settings/keys'),

  addApiKeys: (payload: {
    provider: LlmProvider;
    apiKeysText: string;
    label?: string;
    dailyLimitEst?: number;
    modelOverride?: string | null;
  }) =>
    jsonFetch<{ added: ApiKeySummary[]; keys: ApiKeySummary[]; overview: AiQuotaOverview }>(
      '/api/settings/keys',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  updateApiKey: (
    id: string,
    payload: {
      apiKey?: string;
      label?: string;
      dailyLimitEst?: number;
      modelOverride?: string | null;
      resetQuota?: boolean;
    }
  ) =>
    jsonFetch<{ key: ApiKeySummary; keys: ApiKeySummary[]; overview: AiQuotaOverview }>(
      `/api/settings/keys/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  testApiKey: (id: string) =>
    jsonFetch<{
      result: {
        ok: boolean;
        provider: LlmProvider;
        model: string;
        tokensUsed: number;
        message: string;
      };
      keys: ApiKeySummary[];
      overview: AiQuotaOverview;
    }>(`/api/settings/keys/${encodeURIComponent(id)}/test`, {
      method: 'POST',
    }),

  deleteApiKey: (id: string) =>
    jsonFetch<{ ok: boolean; keys: ApiKeySummary[]; overview: AiQuotaOverview }>(
      `/api/settings/keys/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      }
    ),

  revealApiKey: (id: string) =>
    jsonFetch<{ id: string; provider: LlmProvider; label: string; apiKey: string }>(
      `/api/settings/keys/${encodeURIComponent(id)}/reveal`,
      {
        method: 'POST',
      }
    ),

  exportApiKeys: () =>
    jsonFetch<{
      keys: Array<{ id: string; provider: LlmProvider; label: string; apiKey: string }>;
    }>('/api/settings/keys/export', {
      method: 'POST',
    }),

  getYouTubeAuthStatus: (verify = false) =>
    jsonFetch<YouTubeAuthStatus>(`/auth/youtube/status${verify ? '?verify=1' : ''}`),

  disconnectYouTube: () =>
    jsonFetch<{ ok: boolean; status: YouTubeAuthStatus }>('/auth/youtube/disconnect', {
      method: 'POST',
    }),

  sendTestApproval: (episodeId?: string) =>
    jsonFetch<{
      ok: boolean;
      messageId: number;
      chatId: string;
      episodeId: string;
      videoPath: string;
      metadata: EpisodeMetadata;
    }>('/api/approval/send-test', {
      method: 'POST',
      body: JSON.stringify({ episodeId }),
    }),

  respondApproval: (episodeId: string, action: ApprovalAction, feedback?: string) =>
    jsonFetch<{
      ok: boolean;
      episodeId: string;
      approvalStatus: string;
      episodeStatus: string;
      timestamp: string;
    }>('/api/approval/respond', {
      method: 'POST',
      body: JSON.stringify({ episodeId, action, feedback }),
    }),

  updateEpisodeMetadata: (episodeId: string, metadata: EpisodeMetadata) =>
    jsonFetch<{ ok: boolean; metadata: EpisodeMetadata }>(
      `/api/approval/${encodeURIComponent(episodeId)}/metadata`,
      {
        method: 'PUT',
        body: JSON.stringify(metadata),
      }
    ),

  optimizeSeo: (episodeId: string) =>
    jsonFetch<{ ok: boolean; metadata: EpisodeMetadata }>(
      `/api/approval/${encodeURIComponent(episodeId)}/optimize-seo`,
      {
        method: 'POST',
      }
    ),

  renderPreview: (episodeId?: string, useSample = false) =>
    jsonFetch<{
      ok: boolean;
      episodeId: string;
      videoPath: string;
      videoUrl: string;
    }>('/api/render/preview', {
      method: 'POST',
      body: JSON.stringify({ episodeId, useSample }),
    }),

  uploadToYouTube: (episodeId: string, mode?: 'publish_now' | 'schedule') =>
    jsonFetch<{
      ok: boolean;
      videoId: string;
      youtubeUrl: string;
      mode: string;
      scheduledAt: string | null;
      publishedAt: string | null;
    }>(`/api/approval/${encodeURIComponent(episodeId)}/upload`, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  runAnalyticsCheck: (episodeId?: string, force = true) =>
    jsonFetch<{
      ok: boolean;
      episodeId?: string;
      checked?: number;
    }>('/api/analytics/check', {
      method: 'POST',
      body: JSON.stringify({ episodeId, force }),
    }),
};
