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
} from 'lucide-react';
import type { Episode, IntegrationBadge, Series } from '@stickman/shared';

interface TopBarProps {
  badges: IntegrationBadge[];
  seriesList: Series[];
  selectedSeries: Series | null;
  episodes: Episode[];
  selectedEpisode: Episode | null;
  canQueueNextPart: boolean;
  nextPartBlockReason: string | null;
  seriesFinished: boolean;
  isRunning: boolean;
  busyAction: string | null;
  onSelectSeries: (seriesId: string) => void;
  onSelectEpisode: (episodeId: string) => void;
  onNewPart: () => void;
  onNewSeries: () => void;
  onResume: () => void;
  onPlan: () => void;
  onTick: () => void;
  onOpenSettings: () => void;
  onBadgeClick: (badge: IntegrationBadge) => void;
}

const BADGE_DOT: Record<IntegrationBadge['state'], string> = {
  connected: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]',
  polling: 'bg-sky-400 animate-pulse shadow-[0_0_8px_rgba(56,189,248,0.75)]',
  configured: 'bg-amber-400',
  disconnected: 'bg-slate-500',
  error: 'bg-rose-500',
};

export const TopBar: React.FC<TopBarProps> = ({
  badges,
  seriesList,
  selectedSeries,
  episodes,
  selectedEpisode,
  canQueueNextPart,
  nextPartBlockReason,
  seriesFinished,
  isRunning,
  busyAction,
  onSelectSeries,
  onSelectEpisode,
  onNewPart,
  onNewSeries,
  onResume,
  onPlan,
  onTick,
  onOpenSettings,
  onBadgeClick,
}) => {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 bg-[#0d1322] px-4 py-2.5">
      {/* Brand + Status Badges */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2.5 pr-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400 ring-1 ring-indigo-500/40">
            <Clapperboard className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-slate-100">
              Stickman Story Studio
            </div>
            <div className="text-[11px] text-slate-400">
              Local 9:16 Puppet Shorts Pipeline
            </div>
          </div>
        </div>

        <div className="hidden h-6 w-px bg-slate-800 xl:block" />

        <div className="flex flex-wrap items-center gap-1.5">
          {badges.map((badge) => (
            <button
              key={badge.key}
              type="button"
              onClick={() => onBadgeClick(badge)}
              title={badge.detail}
              className="flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
            >
              <span className={`h-2 w-2 rounded-full ${BADGE_DOT[badge.state]}`} />
              <span>{badge.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Series/Part Selector & Orchestrator Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1">
          <select
            aria-label="Select Series"
            value={selectedSeries?.id ?? ''}
            onChange={(e) => onSelectSeries(e.target.value)}
            className="max-w-[190px] bg-transparent text-xs font-medium text-slate-200 focus:outline-none"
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
            className="max-w-[170px] bg-transparent text-xs font-medium text-indigo-300 focus:outline-none"
          >
            {episodes.map((ep) => (
              <option key={ep.id} value={ep.id} className="bg-slate-900 text-slate-100">
                Part {ep.part_number} ({ep.status})
              </option>
            ))}
          </select>
        </div>

        {seriesFinished ? (
          <button
            type="button"
            onClick={onNewSeries}
            disabled={busyAction !== null}
            title="Current series ended on its final part — generate and launch a brand-new US story series"
            className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500 disabled:opacity-40"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Start New Story</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onNewPart}
            disabled={!canQueueNextPart || busyAction !== null}
            title={
              canQueueNextPart
                ? 'Create next story part in this series'
                : nextPartBlockReason || 'Previous part must be approved & scheduled/published first'
            }
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              canQueueNextPart
                ? 'bg-indigo-600 text-white hover:bg-indigo-500'
                : 'cursor-not-allowed border border-slate-800 bg-slate-900/60 text-slate-500'
            }`}
          >
            {canQueueNextPart ? <Plus className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            <span>New Story Part</span>
          </button>
        )}

        <button
          type="button"
          onClick={onResume}
          disabled={busyAction !== null}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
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
          className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
        >
          <ListChecks className="h-3.5 w-3.5 text-sky-400" />
          <span>Plan</span>
        </button>

        <button
          type="button"
          onClick={onTick}
          disabled={!selectedEpisode || busyAction !== null}
          className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
        >
          <StepForward className="h-3.5 w-3.5 text-violet-400" />
          <span>Tick</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title="Studio Settings"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900 text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
