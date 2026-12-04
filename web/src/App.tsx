import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AiQuotaOverview,
  IntegrationBadge,
  LogEntry,
  PipelineNodeId,
  PipelineStateResponse,
  YouTubeAuthStatus,
} from '@stickman/shared';
import { api } from './api/client';
import { TopBar } from './components/TopBar';
import { PipelineCanvas } from './components/PipelineCanvas';
import { LiveConsole } from './components/LiveConsole';
import { InspectorDrawer } from './components/InspectorDrawer';
import { SettingsModal } from './components/SettingsModal';

export function App() {
  const [badges, setBadges] = useState<IntegrationBadge[]>([]);
  const [aiQuota, setAiQuota] = useState<AiQuotaOverview | null>(null);
  const [youtubeAuth, setYoutubeAuth] = useState<YouTubeAuthStatus | null>(null);
  const [pipeline, setPipeline] = useState<PipelineStateResponse | null>(null);
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | undefined>(undefined);
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | undefined>(undefined);
  const [selectedNodeId, setSelectedNodeId] = useState<PipelineNodeId | null>('research_idea');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'ai_keys' | 'integrations'>('ai_keys');

  const selectionRef = useRef<{ seriesId?: string; episodeId?: string }>({});
  selectionRef.current = { seriesId: selectedSeriesId, episodeId: selectedEpisodeId };
  const refreshSeqRef = useRef(0);

  const refreshAll = useCallback(async (seriesId?: string, episodeId?: string) => {
    const seq = ++refreshSeqRef.current;
    try {
      const [statusRes, stateRes] = await Promise.all([
        api.getStatus(),
        api.getPipelineState(seriesId, episodeId),
      ]);
      if (seq !== refreshSeqRef.current) {
        return;
      }
      setBadges(statusRes.badges);
      setAiQuota(statusRes.aiQuota);
      setYoutubeAuth(statusRes.youtubeAuth);
      setPipeline(stateRes);
      if (stateRes.selectedSeries) {
        setSelectedSeriesId(stateRes.selectedSeries.id);
        selectionRef.current.seriesId = stateRes.selectedSeries.id;
      }
      if (stateRes.selectedEpisode) {
        setSelectedEpisodeId(stateRes.selectedEpisode.id);
        selectionRef.current.episodeId = stateRes.selectedEpisode.id;
      }
      setErrorBanner(null);
    } catch (err) {
      if (seq === refreshSeqRef.current) {
        setErrorBanner((err as Error).message);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let evtSource: EventSource | null = null;

    const connectStream = () => {
      if (!active || evtSource) return;
      const es = new EventSource('/api/logs/stream');
      evtSource = es;
      es.addEventListener('log', (evt) => {
        try {
          const entry = JSON.parse((evt as MessageEvent).data) as LogEntry;
          setLogs((prev) => [...prev.slice(-249), entry]);
          if (
            entry.meta_json?.refresh === true ||
            entry.level === 'success' ||
            entry.level === 'error' ||
            entry.node_id === 'telegram_approval' ||
            entry.node_id === 'youtube_post'
          ) {
            void refreshAll(selectionRef.current.seriesId, selectionRef.current.episodeId);
          }
        } catch {
          // ignore malformed chunk
        }
      });
      es.onerror = () => {
        if (!active) return;
        es.close();
        if (evtSource === es) evtSource = null;
        if (!reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connectStream();
          }, 2000);
        }
      };
    };

    const bootstrap = async () => {
      const seq = ++refreshSeqRef.current;
      try {
        const [statusRes, stateRes, logsRes] = await Promise.all([
          api.getStatus(),
          api.getPipelineState(selectionRef.current.seriesId, selectionRef.current.episodeId),
          api.getLogs(150),
        ]);
        if (!active || seq !== refreshSeqRef.current) return;
        setBadges(statusRes.badges);
        setAiQuota(statusRes.aiQuota);
        setYoutubeAuth(statusRes.youtubeAuth);
        setPipeline(stateRes);
        if (stateRes.selectedSeries) {
          setSelectedSeriesId(stateRes.selectedSeries.id);
          selectionRef.current.seriesId = stateRes.selectedSeries.id;
        }
        if (stateRes.selectedEpisode) {
          setSelectedEpisodeId(stateRes.selectedEpisode.id);
          selectionRef.current.episodeId = stateRes.selectedEpisode.id;
        }
        setLogs(logsRes.logs);
        setErrorBanner(null);
        connectStream();
      } catch (err) {
        if (!active) return;
        setErrorBanner(`Waiting for backend server... ${(err as Error).message}`);
        retryTimer = setTimeout(bootstrap, 1500);
      }
    };

    void bootstrap();

    const handleOAuthMessage = (event: MessageEvent) => {
      if (
        event.data &&
        typeof event.data === 'object' &&
        event.data.type === 'yt-oauth-complete'
      ) {
        void refreshAll(selectionRef.current.seriesId, selectionRef.current.episodeId);
      }
    };
    window.addEventListener('message', handleOAuthMessage);

    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      evtSource?.close();
      evtSource = null;
      window.removeEventListener('message', handleOAuthMessage);
    };
  }, [refreshAll]);

  // Keep live pipeline status in sync automatically (no manual browser refresh required)
  useEffect(() => {
    const intervalMs = pipeline?.isRunning || busyAction ? 2500 : 7500;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshAll(selectionRef.current.seriesId, selectionRef.current.episodeId);
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [pipeline?.isRunning, busyAction, refreshAll]);

  const handleSelectSeries = (seriesId: string) => {
    setSelectedSeriesId(seriesId);
    setSelectedEpisodeId(undefined);
    selectionRef.current = { seriesId, episodeId: undefined };
    void refreshAll(seriesId, undefined);
  };

  const handleSelectEpisode = (episodeId: string) => {
    setSelectedEpisodeId(episodeId);
    selectionRef.current.episodeId = episodeId;
    void refreshAll(selectionRef.current.seriesId, episodeId);
  };

  const handleYouTubeLogin = () => {
    if (!youtubeAuth?.configured) {
      setSettingsOpen(true);
      return;
    }
    const authUrl = '/auth/youtube';
    const popup = window.open(
      authUrl,
      'youtube-oauth',
      'width=540,height=700,menubar=no,toolbar=no'
    );
    if (!popup) {
      window.location.href = authUrl;
    }
  };

  const runAction = async (name: string, fn: () => Promise<unknown>) => {
    setBusyAction(name);
    setErrorBanner(null);
    try {
      await fn();
      await refreshAll(selectionRef.current.seriesId, selectionRef.current.episodeId);
    } catch (err) {
      setErrorBanner((err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#090d16] text-slate-100">
      <TopBar
        badges={badges}
        aiQuota={aiQuota}
        seriesList={pipeline?.series ?? []}
        selectedSeries={pipeline?.selectedSeries ?? null}
        episodes={pipeline?.episodes ?? []}
        selectedEpisode={pipeline?.selectedEpisode ?? null}
        canQueueNextPart={pipeline?.canQueueNextPart ?? false}
        nextPartBlockReason={pipeline?.nextPartBlockReason ?? null}
        seriesFinished={pipeline?.seriesFinished ?? false}
        nextPeakSlotEstLabel={pipeline?.nextPeakSlotEstLabel ?? null}
        isRunning={pipeline?.isRunning ?? false}
        busyAction={busyAction}
        onSelectSeries={handleSelectSeries}
        onSelectEpisode={handleSelectEpisode}
        onNewPart={() =>
          selectedSeriesId &&
          runAction('newPart', async () => {
            const created = await api.createNewPart(selectedSeriesId);
            setSelectedEpisodeId(created.episode.id);
            selectionRef.current.episodeId = created.episode.id;
          })
        }
        onNewSeries={() =>
          runAction('newSeries', async () => {
            const created = await api.createNewSeries();
            setSelectedSeriesId(created.series.id);
            setSelectedEpisodeId(created.episode.id);
            selectionRef.current.seriesId = created.series.id;
            selectionRef.current.episodeId = created.episode.id;
          })
        }
        onResume={() =>
          runAction('resume', async () => {
            const res = await api.toggleResume(selectedEpisodeId);
            if (res.createdSeriesId) {
              setSelectedSeriesId(res.createdSeriesId);
              selectionRef.current.seriesId = res.createdSeriesId;
            }
            if (res.createdEpisodeId) {
              setSelectedEpisodeId(res.createdEpisodeId);
              selectionRef.current.episodeId = res.createdEpisodeId;
            }
          })
        }
        onPlan={() =>
          selectedEpisodeId &&
          runAction('plan', () => api.planEpisode(selectedEpisodeId))
        }
        onTick={() =>
          selectedEpisodeId &&
          runAction('tick', () => api.tickEpisode(selectedEpisodeId))
        }
        onPreviewVideo={() => {
          setSelectedNodeId('remotion_render');
          if (selectedEpisodeId && !pipeline?.selectedEpisode?.video_path) {
            void runAction('preview', () => api.renderPreview(selectedEpisodeId, false));
          }
        }}
        onOpenSettings={() => {
          setSettingsTab('integrations');
          setSettingsOpen(true);
        }}
        onOpenAiKeys={() => {
          setSettingsTab('ai_keys');
          setSettingsOpen(true);
        }}
        onBadgeClick={(badge) => {
          if (badge.key === 'yt_login') {
            handleYouTubeLogin();
          } else if (badge.key === 'gemini' || badge.key === 'groq') {
            setSettingsTab('ai_keys');
            setSettingsOpen(true);
          } else {
            setSettingsTab('integrations');
            setSettingsOpen(true);
          }
        }}
      />

      {errorBanner && (
        <div className="flex items-center justify-between border-b border-rose-500/30 bg-rose-950/50 px-4 py-1.5 text-xs text-rose-200">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-rose-300 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="flex min-h-0 flex-1 overflow-hidden">
        <div className="relative min-w-0 flex-1">
          <PipelineCanvas
            nodesSnapshot={pipeline?.nodes ?? []}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
          />
        </div>

        <InspectorDrawer
          nodeId={selectedNodeId}
          nodes={pipeline?.nodes ?? []}
          series={pipeline?.selectedSeries ?? null}
          episode={pipeline?.selectedEpisode ?? null}
          characters={pipeline?.characters ?? []}
          lessons={pipeline?.lessons ?? []}
          youtubeAuth={youtubeAuth}
          youtubeChannelVideos={pipeline?.youtubeChannelVideos ?? []}
          selectedSeriesUploadedMatch={pipeline?.selectedSeriesUploadedMatch ?? null}
          nextPeakSlotEstLabel={pipeline?.nextPeakSlotEstLabel ?? null}
          onStartFreshStory={async (skipSeriesId?: string) => {
            if (skipSeriesId) {
              await api.skipSeries(skipSeriesId);
            }
            const created = await api.createNewSeries();
            setSelectedSeriesId(created.series.id);
            setSelectedEpisodeId(created.episode.id);
            selectionRef.current.seriesId = created.series.id;
            selectionRef.current.episodeId = created.episode.id;
            await refreshAll(created.series.id, created.episode.id);
          }}
          onRefresh={() => refreshAll(selectionRef.current.seriesId, selectionRef.current.episodeId)}
          onYouTubeLogin={handleYouTubeLogin}
          onError={(msg) => setErrorBanner(msg)}
          onClose={() => setSelectedNodeId(null)}
        />
      </main>

      <LiveConsole logs={logs} pollingActive={pipeline?.pollingActive ?? false} />

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        onClose={() => setSettingsOpen(false)}
        onSaved={() => void refreshAll(selectionRef.current.seriesId, selectionRef.current.episodeId)}
        onYouTubeLogin={handleYouTubeLogin}
      />
    </div>
  );
}

export default App;
