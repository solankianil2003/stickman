import React from 'react';
import {
  Play,
  Pause,
  ListChecks,
  StepForward,
  Plus,
  Sparkles,
  Settings,
  Lock,
  Clapperboard,
  Film,
  Clock,
  Cpu,
} from 'lucide-react';
import type { AiQuotaOverview, Episode, IntegrationBadge, Series } from '@stickman/shared';

interface TopBarProps {
  badges: IntegrationBadge[];
  aiQuota: AiQuotaOverview | null;
  seriesList: Series[];
  selectedSeries: Series | null;
  episodes: Episode[];
  selectedEpisode: Episode | null;
  canQueueNextPart: boolean;
  nextPartBlockReason: string | null;
  seriesFinished: boolean;
  nextPeakSlotEstLabel?: string | null;
  isRunning: boolean;
  busyAction: string | null;
  onSelectSeries: (seriesId: string) => void;
  onSelectEpisode: (episodeId: string) => void;
  onNewPart: () => void;
  onNewSeries: () => void;
  onResume: () => void;
  onPlan: () => void;
  onTick: () => void;
  onPreviewVideo: () => void;
  onOpenSettings: () => void;
  onOpenAiKeys: () => void;
  onBadgeClick: (badge: IntegrationBadge) => void;
}

const BADGE_DOT: Record<IntegrationBadge['state'], string> = {
  connected: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]',
  polling: 'bg-sky-400 animate-pulse shadow-[0_0_8px_rgba(56,189,248,0.7)]',
  configured: 'bg-amber-400',
  disconnected: 'bg-slate-600',
  error: 'bg-rose-500',
};

export const TopBar: React.FC<TopBarProps> = ({
  badges,
  aiQuota,
  seriesList,
  selectedSeries,
  episodes,
  selectedEpisode,
  canQueueNextPart,
  nextPartBlockReason,
  seriesFinished,
  nextPeakSlotEstLabel,
  isRunning,
  busyAction,
  onSelectSeries,
  onSelectEpisode,
  onNewPart,
  onNewSeries,
  onResume,
  onPlan,
  onTick,
  onPreviewVideo,
  onOpenSettings,
  onOpenAiKeys,
  onBadgeClick,
}) => {
  const noReadyKeys = aiQuota ? aiQuota.activeKeys + aiQuota.warningKeys === 0 : false;
  const keyAlert = Boolean(aiQuota?.needsAttention);
  return (
    <header className="shrink-0 border-b border-slate-800/90 bg-[#0d1322]">
      {/* Row 1: Brand + Clean Unboxed Integration Status */}
      <div className="flex items-center justify-between gap-6 border-b border-slate-800/60 px-6 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
            <Clapperboard className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-slate-100">
              Stickman Story Studio
            </h1>
            <p className="truncate text-[11.5px] text-slate-400">
              USA 9:16 Drama Shorts &bull; Multi-Part Story Pipeline
            </p>
          </div>
        </div>

        <div className="flex items-center gap-5">
          <div className="hidden items-center gap-5 lg:flex">
            {badges.map((badge) => (
              <button
                key={badge.key}
                type="button"
                onClick={() => onBadgeClick(badge)}
                title={badge.detail}
                className="flex items-center gap-2 whitespace-nowrap text-xs font-medium text-slate-300 transition hover:text-white"
              >
                <span className={`h-2 w-2 shrink-0 rounded-full ${BADGE_DOT[badge.state]}`} />
                <span>{badge.label}</span>
              </button>
            ))}
          </div>

          <div className="hidden h-5 w-px bg-slate-800 lg:block" />

          <button
            type="button"
            onClick={onOpenAiKeys}
            title={
              aiQuota?.attentionReason ||
              `Active: ${aiQuota?.activeKeyLabel || 'None'} • ${aiQuota?.totalRemainingRequests ?? 0} calls left today`
            }
            className={`flex h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition whitespace-nowrap ${
              noReadyKeys
                ? 'border-rose-500/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                : keyAlert
                  ? 'border-amber-500/45 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20'
                  : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            <span className="tabular-nums">
              {noReadyKeys
                ? 'Swap AI Key'
                : aiQuota
                  ? keyAlert
                    ? `AI ${aiQuota.activeKeyPct}% • ${aiQuota.totalEpisodesRemainingEst} eps`
                    : `AI Pool: ~${aiQuota.totalEpisodesRemainingEst} eps`
                  : 'AI Quota'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Studio Settings"
            className="flex h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-3 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white whitespace-nowrap"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Settings</span>
          </button>
        </div>
      </div>

      {/* Row 2: Series / Part Context + Pipeline Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0b101d] px-6 py-2.5">
        <div className="flex flex-wrap items-center gap-4 min-w-0">
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#111827] px-3 py-1.5">
            <select
              aria-label="Select Series"
              value={selectedSeries?.id ?? ''}
              onChange={(e) => onSelectSeries(e.target.value)}
              className="max-w-[230px] bg-transparent text-xs font-medium text-slate-100 focus:outline-none"
            >
              {seriesList.map((s) => (
                <option key={s.id} value={s.id} className="bg-slate-900 text-slate-100">
                  {s.title}
                </option>
              ))}
            </select>
            <span className="text-slate-600">/</span>
            <select
              aria-label="Select Story Part"
              value={selectedEpisode?.id ?? ''}
              onChange={(e) => onSelectEpisode(e.target.value)}
              className="max-w-[210px] bg-transparent text-xs font-medium text-indigo-300 focus:outline-none"
            >
              {episodes.map((ep) => (
                <option key={ep.id} value={ep.id} className="bg-slate-900 text-slate-100">
                  Part {ep.part_number}
                  {ep.is_final_part
                    ? ' • Final Part'
                    : selectedSeries?.estimated_parts
                      ? ` of ~${selectedSeries.estimated_parts}`
                      : ''}{' '}
                  ({ep.status})
                </option>
              ))}
            </select>
          </div>

          {nextPeakSlotEstLabel && (
            <div
              className="hidden items-center gap-1.5 text-[11.5px] text-slate-400 xl:flex"
              title="Next collision-free USA peak Shorts upload window"
            >
              <Clock className="h-3.5 w-3.5 text-emerald-400" />
              <span>US Peak Slot:</span>
              <span className="tabular-nums font-medium text-slate-200">{nextPeakSlotEstLabel}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onNewSeries}
            disabled={busyAction !== null}
            title={
              seriesFinished
                ? 'Current series ended on its final part — generate a brand-new US story series'
                : 'Generate and launch a brand-new US story series (skips stories already on YouTube)'
            }
            className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-medium transition disabled:opacity-40 ${
              seriesFinished
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'border border-emerald-500/35 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>New Story</span>
          </button>

          {!seriesFinished && (
            <button
              type="button"
              onClick={onNewPart}
              disabled={!canQueueNextPart || busyAction !== null}
              title={
                canQueueNextPart
                  ? 'Create next story part in this series'
                  : nextPartBlockReason || 'Previous part must be approved & scheduled/published first'
              }
              className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-medium transition ${
                canQueueNextPart
                  ? 'bg-indigo-600 text-white hover:bg-indigo-500'
                  : 'cursor-not-allowed border border-slate-800 bg-slate-900/60 text-slate-500'
              }`}
            >
              {canQueueNextPart ? <Plus className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              <span>New Part</span>
            </button>
          )}

          <div className="mx-0.5 hidden h-5 w-px bg-slate-800 sm:block" />

          <button
            type="button"
            onClick={onResume}
            disabled={busyAction !== null}
            className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-medium transition ${
              isRunning
                ? 'border border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                : 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
            }`}
          >
            {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isRunning ? 'Pause' : 'Resume'}</span>
          </button>

          <button
            type="button"
            onClick={onPlan}
            disabled={!selectedEpisode || busyAction !== null}
            className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-800/70 px-3.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
          >
            <ListChecks className="h-3.5 w-3.5 text-sky-400" />
            <span>Plan</span>
          </button>

          <button
            type="button"
            onClick={onTick}
            disabled={!selectedEpisode || busyAction !== null}
            className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-800/70 px-3.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
          >
            <StepForward className="h-3.5 w-3.5 text-violet-400" />
            <span>Tick</span>
          </button>

          <button
            type="button"
            onClick={onPreviewVideo}
            disabled={!selectedEpisode || busyAction !== null}
            title="Render & Preview 9:16 Video inside studio (no YouTube upload)"
            className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3.5 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/25 disabled:opacity-40"
          >
            <Film className="h-3.5 w-3.5 text-indigo-300" />
            <span>{busyAction === 'preview' ? 'Rendering...' : 'Preview Video'}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
