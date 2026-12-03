import type {
  ApprovalAction,
  EpisodeMetadata,
  IntegrationBadge,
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

  getSettings: () => jsonFetch<{ settings: StudioSettings }>('/api/settings'),

  saveSettings: (payload: Record<string, string>) =>
    jsonFetch<{ settings: StudioSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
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
