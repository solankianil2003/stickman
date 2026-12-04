import React, { useEffect, useState } from 'react';
import {
  X,
  Users,
  BookOpen,
  Film,
  ShieldCheck,
  Send,
  Youtube,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Clock,
  Copy,
  Check,
} from 'lucide-react';
import type {
  ApprovalAction,
  Character,
  Episode,
  EpisodeMetadata,
  Lesson,
  NodeStateSnapshot,
  PipelineNodeId,
  Series,
  ShortsSeoScore,
  YouTubeAuthStatus,
  YouTubeChannelVideo,
} from '@stickman/shared';
import { api } from '../api/client';

interface InspectorDrawerProps {
  nodeId: PipelineNodeId | null;
  nodes: NodeStateSnapshot[];
  series: Series | null;
  episode: Episode | null;
  characters: Character[];
  lessons: Lesson[];
  youtubeAuth: YouTubeAuthStatus | null;
  youtubeChannelVideos: YouTubeChannelVideo[];
  selectedSeriesUploadedMatch: string | null;
  nextPeakSlotEstLabel?: string | null;
  onStartFreshStory: (skipSeriesId?: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onYouTubeLogin: () => void;
  onError: (msg: string) => void;
  onClose: () => void;
}

const SeoScorePanel: React.FC<{
  seo: ShortsSeoScore;
  onOptimize: () => void;
  busy: boolean;
}> = ({ seo, onOptimize, busy }) => {
  const tone =
    seo.overall >= 90
      ? 'text-emerald-400'
      : seo.overall >= 70
        ? 'text-amber-300'
        : 'text-rose-400';

  const bars = [
    { label: 'Title CTR', value: seo.titleScore },
    { label: 'Description', value: seo.descriptionScore },
    { label: 'Search Tags', value: seo.tagsScore },
    { label: 'Hashtags', value: seo.hashtagsScore },
  ];

  return (
    <div className="space-y-3 border-t border-slate-800/80 pt-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            VidIQ Shorts SEO Score
          </div>
          <div className={`mt-0.5 text-2xl font-bold tabular-nums ${tone}`}>
            {seo.overall}
            <span className="text-xs font-medium text-slate-500">/100</span>
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onOptimize}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-[11px] font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-40"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{busy ? 'Optimizing...' : 'Optimize to 100/100'}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        {bars.map((bar) => (
          <div key={bar.label} className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">{bar.label}</span>
              <span className="tabular-nums font-semibold text-slate-200">{bar.value}/100</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all ${
                  bar.value >= 90
                    ? 'bg-emerald-400'
                    : bar.value >= 70
                      ? 'bg-amber-400'
                      : 'bg-rose-400'
                }`}
                style={{ width: `${Math.min(100, bar.value)}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {seo.checks.length > 0 && (
        <ul className="space-y-1 text-[11px] text-amber-300/90">
          {seo.checks.map((check) => (
            <li key={check}>• {check}</li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  nodeId,
  nodes,
  series,
  episode,
  characters,
  lessons,
  youtubeAuth,
  youtubeChannelVideos,
  selectedSeriesUploadedMatch,
  nextPeakSlotEstLabel,
  onStartFreshStory,
  onRefresh,
  onYouTubeLogin,
  onError,
  onClose,
}) => {
  const [busy, setBusy] = useState(false);
  const [feedbackInput, setFeedbackInput] = useState('');
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDesc, setMetaDesc] = useState('');
  const [metaTags, setMetaTags] = useState('');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);

  const handleCopyText = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1600);
  };

  useEffect(() => {
    setStatusNote(null);
    setVideoPreviewUrl(
      episode?.video_path
        ? `/api/render/video/${encodeURIComponent(episode.id)}?v=${encodeURIComponent(episode.updated_at)}`
        : null
    );
    setEditingMeta(episode?.approval_status === 'editing');
    const existingMeta: EpisodeMetadata = episode?.metadata_json ?? {
      title: episode ? `${episode.title} #Shorts` : '',
      description: episode?.hook || episode?.pov_header || '',
      hashtags: ['#Shorts', '#StickmanStory'],
      tags: ['stickman story', 'shorts'],
    };
    setMetaTitle(existingMeta.title);
    setMetaDesc(existingMeta.description);
    setMetaTags([...existingMeta.hashtags, ...existingMeta.tags].join(', '));
  }, [
    episode?.id,
    episode?.approval_status,
    episode?.metadata_json,
    episode?.title,
    episode?.video_path,
    episode?.updated_at,
  ]);

  if (!nodeId) return null;
  const node = nodes.find((n) => n.node_id === nodeId);
  if (!node) return null;

  const handleSendTestTelegram = async () => {
    if (!episode) return;
    setBusy(true);
    setStatusNote(null);
    try {
      const res = await api.sendTestApproval(episode.id);
      setStatusNote(`Sent sample MP4 + card to Telegram (msg #${res.messageId}).`);
      await onRefresh();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleApprovalAction = async (action: ApprovalAction) => {
    if (!episode) return;
    setBusy(true);
    setStatusNote(null);
    try {
      const res = await api.respondApproval(
        episode.id,
        action,
        action === 'deny_improve' ? feedbackInput : undefined
      );
      if (action === 'edit_metadata') {
        setEditingMeta(true);
      }
      if (action === 'deny_improve') {
        setFeedbackInput('');
      }
      setStatusNote(`Updated status -> ${res.approvalStatus}`);
      await onRefresh();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleOptimizeSeo = async () => {
    if (!episode) return;
    setBusy(true);
    setStatusNote(null);
    try {
      const res = await api.optimizeSeo(episode.id);
      setStatusNote(
        `Optimized Shorts SEO to ${res.metadata.seo?.overall ?? 100}/100 (Title ${res.metadata.seo?.titleScore ?? 100}, Desc ${res.metadata.seo?.descriptionScore ?? 100}, Tags ${res.metadata.seo?.tagsScore ?? 100}).`
      );
      await onRefresh();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!episode) return;
    setBusy(true);
    setStatusNote(null);
    try {
      const rawItems = metaTags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const hashtags = rawItems.filter((s) => s.startsWith('#'));
      const tags = rawItems.filter((s) => !s.startsWith('#'));

      const res = await api.updateEpisodeMetadata(episode.id, {
        title: metaTitle,
        description: metaDesc,
        hashtags: hashtags.length > 0 ? hashtags : ['#Shorts'],
        tags: tags.length > 0 ? tags : ['stickman story', 'shorts'],
        keywords: episode.metadata_json?.keywords,
      });
      setEditingMeta(false);
      setStatusNote(
        `Saved updated metadata (VidIQ SEO ${res.metadata.seo?.overall ?? 0}/100).`
      );
      await onRefresh();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyYouTube = async () => {
    setBusy(true);
    try {
      await api.getYouTubeAuthStatus(true);
      await onRefresh();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnectYouTube = async () => {
    setBusy(true);
    try {
      await api.disconnectYouTube();
      await onRefresh();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRenderPreview = async (useSample: boolean) => {
    if (!episode) return;
    setBusy(true);
    setStatusNote(null);
    try {
      const res = await api.renderPreview(episode.id, useSample);
      setVideoPreviewUrl(res.videoUrl);
      setStatusNote('Rendered 1080x1920 stickman MP4!');
      await onRefresh();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="flex h-full w-[420px] shrink-0 flex-col border-l border-slate-800/90 bg-[#0d1322]">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-indigo-400">
            Stage {node.stage} Inspector
          </div>
          <h2 className="mt-0.5 text-base font-semibold text-slate-100">{node.label}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 divide-y divide-slate-800/80 overflow-y-auto px-5 text-xs">
        {/* Node Status */}
        <section className="py-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Current Status
            </span>
            <span className="tabular-nums text-[11px] text-slate-500">Attempt #{node.attempt}</span>
          </div>
          <div className="mt-1.5 text-sm font-semibold capitalize text-slate-100">
            {node.status.replace('_', ' ')}
          </div>
          <p className="mt-1.5 leading-relaxed text-slate-300/90">{node.summary}</p>
        </section>

        {statusNote && (
          <section className="py-3">
            <div className="rounded-lg bg-emerald-500/10 px-3 py-2 text-[11.5px] text-emerald-300 ring-1 ring-emerald-500/25">
              {statusNote}
            </div>
          </section>
        )}

        {nodeId === 'research_idea' && (
          <>
            {series && (
              <section className="space-y-3 py-4">
                <div className="flex items-center gap-2 font-semibold text-sky-300">
                  <BookOpen className="h-4 w-4" />
                  <span>Series Continuity Memory</span>
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-100">{series.title}</div>
                  <p className="mt-1 leading-relaxed text-slate-400">{series.premise}</p>
                </div>
                {episode && (
                  <div className="space-y-2 border-t border-slate-800/70 pt-3 text-[11.5px]">
                    {series.story_scope && (
                      <div className="flex items-center justify-between gap-2 text-slate-400">
                        <span>Story-Paced Arc:</span>
                        <span className="font-medium text-emerald-300">
                          {series.story_scope.replace('_', ' ')} (~{series.estimated_parts ?? '?'} parts, dynamic)
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-200">
                        Part {episode.part_number}
                        {episode.is_final_part ? ' • Final Part' : ''}
                      </span>
                      <span className="truncate text-slate-400">{episode.title}</span>
                    </div>
                    {episode.hook && (
                      <div>
                        <span className="text-slate-400">0–2s Hook: </span>
                        <span className="text-slate-200">{episode.hook}</span>
                      </div>
                    )}
                    {episode.pov_header && (
                      <div>
                        <span className="text-slate-400">POV Banner: </span>
                        <span className="text-indigo-300">{episode.pov_header}</span>
                      </div>
                    )}
                    {episode.cliffhanger && (
                      <div>
                        <span className="text-slate-400">
                          {episode.is_final_part ? 'Payoff: ' : 'Part-2 Cliffhanger: '}
                        </span>
                        <span className="text-amber-300">{episode.cliffhanger}</span>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            <section className="space-y-3 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-emerald-300">
                  <Youtube className="h-4 w-4 text-rose-400" />
                  <span>YouTube History Guard ({youtubeChannelVideos.length})</span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setStatusNote(null);
                    try {
                      const res = await api.syncYouTubeHistory();
                      if (res.error) {
                        onError(res.error);
                      } else if (!res.syncedFromApi) {
                        setStatusNote(
                          `Using ${res.videos.length} cached channel video(s); connect/refresh YouTube to re-sync.`
                        );
                      } else {
                        setStatusNote(
                          `Synced ${res.videos.length} YouTube video(s); auto-skipped ${res.skippedSeriesIds.length} duplicate series.`
                        );
                      }
                      await onRefresh();
                    } catch (err) {
                      onError((err as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                >
                  <RefreshCw className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} />
                  <span>Sync YouTube</span>
                </button>
              </div>

              {selectedSeriesUploadedMatch && series && (
                <div className="space-y-2.5 rounded-xl bg-amber-500/10 p-3.5 text-[11.5px] text-amber-200 ring-1 ring-amber-500/35">
                  <div className="font-semibold text-amber-300">
                    Already Uploaded on YouTube
                  </div>
                  <div className="leading-relaxed">{selectedSeriesUploadedMatch}</div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onStartFreshStory(series.id);
                      } catch (err) {
                        onError((err as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-[11.5px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                  >
                    Skip Duplicate & Start Fresh Story
                  </button>
                </div>
              )}

              {youtubeChannelVideos.length > 0 ? (
                <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1 text-[11.5px]">
                  {youtubeChannelVideos.slice(0, 12).map((v) => (
                    <div
                      key={v.video_id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-slate-900/70 px-3 py-2"
                    >
                      <span className="truncate text-slate-200" title={v.title}>
                        {v.title}
                      </span>
                      <span className="shrink-0 text-[10px] font-medium uppercase text-slate-400">
                        {v.privacy_status ?? 'live'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11.5px] leading-relaxed text-slate-400">
                  {youtubeAuth?.connected
                    ? 'Click "Sync YouTube" to load uploaded Shorts and block duplicate stories.'
                    : 'Connect YouTube to sync live/uploaded Shorts and prevent duplicate topics.'}
                </p>
              )}
            </section>
          </>
        )}

        {nodeId === 'script_directing' && episode && (
          <section className="space-y-3 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sky-300">Director JSON Scenes</span>
                <span className="tabular-nums text-[11px] font-semibold text-indigo-300">
                  v{episode.revision_count + 1}
                </span>
              </div>
              <span className="tabular-nums text-[11px] text-slate-400">
                {episode.script_json?.length ?? 0} scenes
              </span>
            </div>

            {episode.revision_count > 0 && (
              <div className="rounded-lg bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-200 ring-1 ring-amber-500/25">
                Optimization pass applied (v{episode.revision_count + 1}) — core script preserved.
                {lessons.find((l) => l.episode_id === episode.id && l.source === 'human_denial')
                  ?.feedback_note && (
                  <div className="mt-1 text-amber-300/90">
                    Note:{' '}
                    {
                      lessons.find(
                        (l) => l.episode_id === episode.id && l.source === 'human_denial'
                      )?.feedback_note
                    }
                  </div>
                )}
              </div>
            )}

            {episode.script_json && episode.script_json.length > 0 ? (
              <div className="space-y-2.5">
                {episode.script_json.map((sc) => (
                  <div
                    key={sc.scene_id}
                    className="rounded-xl bg-slate-900/70 p-3 ring-1 ring-slate-800/80"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-300">
                      <span>
                        {sc.scene_id} &bull; {sc.active_speaker}
                      </span>
                      <span className="text-slate-400">{sc.camera_shot}</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-slate-200">
                      {sc.is_reaction_beat || !sc.dialogue.trim()
                        ? '[Silent reaction / foley beat]'
                        : `"${sc.dialogue}"`}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px] text-slate-400">
                      <span>{sc.background}</span>
                      <span>&bull;</span>
                      <span>{sc.emotion}</span>
                      <span>&bull;</span>
                      <span>{sc.action}</span>
                      {sc.prop !== 'none' && (
                        <>
                          <span>&bull;</span>
                          <span className="text-slate-300">prop:{sc.prop}</span>
                        </>
                      )}
                      {sc.callout && (
                        <>
                          <span>&bull;</span>
                          <span className="text-indigo-300">
                            card:{sc.callout.type} ({sc.callout.title})
                          </span>
                        </>
                      )}
                      {sc.sfx !== 'none' && (
                        <>
                          <span>&bull;</span>
                          <span className="text-amber-300">sfx:{sc.sfx}</span>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-400">No Director JSON generated for this part yet.</p>
            )}
          </section>
        )}

        {nodeId === 'remotion_render' && episode && (
          <section className="space-y-3 py-4">
            <div className="flex items-center gap-2 font-semibold text-violet-300">
              <Film className="h-4 w-4" />
              <span>Remotion 9:16 Renderer</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRenderPreview(false)}
                className="rounded-lg bg-violet-600 px-3 py-2 text-[11.5px] font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
              >
                {busy ? 'Rendering...' : 'Render Episode MP4'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRenderPreview(true)}
                className="rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-2 text-[11.5px] font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-40"
              >
                Render Sample MP4
              </button>
            </div>
            {videoPreviewUrl && (
              <div className="space-y-2.5 pt-1">
                <div className="overflow-hidden rounded-xl border border-slate-800 bg-black">
                  <video
                    key={videoPreviewUrl}
                    src={videoPreviewUrl}
                    controls
                    playsInline
                    className="mx-auto max-h-[430px] w-auto"
                  />
                </div>
                <a
                  href={videoPreviewUrl}
                  download={`${episode.id}_stickman.mp4`}
                  className="block w-full rounded-lg border border-slate-700 bg-slate-800/80 py-2 text-center text-[11.5px] font-medium text-slate-200 hover:bg-slate-700"
                >
                  Download 1080x1920 MP4
                </a>
              </div>
            )}
          </section>
        )}

        {(nodeId === 'tts_lipsync' || nodeId === 'remotion_render') && (
          <section className="space-y-3 py-4">
            <div className="flex items-center gap-2 font-semibold text-violet-300">
              {nodeId === 'tts_lipsync' ? (
                <Users className="h-4 w-4" />
              ) : (
                <Film className="h-4 w-4" />
              )}
              <span>Dynamic Story Cast ({characters.length})</span>
            </div>
            <div className="space-y-2">
              {characters.map((ch) => (
                <div
                  key={ch.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-slate-900/70 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/20"
                      style={{ backgroundColor: ch.shirt_color }}
                    />
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-100">{ch.name}</div>
                      <div className="truncate text-[10.5px] text-slate-400">
                        {ch.role} &bull; {ch.hair_style}
                        {ch.shirt_style ? ` • ${ch.shirt_style}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[10.5px] text-sky-300">
                    {ch.voice_id}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {nodeId === 'telegram_approval' && episode && (
          <section className="space-y-4 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-amber-300">
                <ShieldCheck className="h-4 w-4" />
                <span>Telegram & Web Approval</span>
              </div>
              <span className="font-mono text-[11px] font-medium text-indigo-300">
                {episode.approval_status}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11.5px] text-slate-300">
              <span>
                Part {episode.part_number}
                {episode.is_final_part ? ' (Final Part)' : ''} &bull;{' '}
                <strong className="text-indigo-300">v{episode.revision_count + 1}</strong>
              </span>
              <span className="tabular-nums text-slate-400">
                {episode.script_json?.length ?? 0} scenes
              </span>
            </div>

            {episode.metadata_json?.seo && (
              <SeoScorePanel
                seo={episode.metadata_json.seo}
                onOptimize={handleOptimizeSeo}
                busy={busy}
              />
            )}

            {episode.revision_count > 0 &&
              lessons.find((l) => l.episode_id === episode.id && l.source === 'human_denial') && (
                <div className="rounded-lg bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-200 ring-1 ring-amber-500/25">
                  Latest optimization note:{' '}
                  {
                    lessons.find(
                      (l) => l.episode_id === episode.id && l.source === 'human_denial'
                    )?.feedback_note
                  }
                </div>
              )}

            <button
              type="button"
              disabled={busy}
              onClick={handleSendTestTelegram}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-3 py-2.5 text-[11.5px] font-semibold text-white transition hover:bg-sky-500 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{busy ? 'Sending...' : 'Send Sample Video + Card to Telegram'}</span>
            </button>

            <div className="space-y-2 border-t border-slate-800/80 pt-3">
              <label className="block text-[11px] text-slate-400">
                Optional Feedback for Deny & Improve (saved to Lessons)
              </label>
              <input
                type="text"
                value={feedbackInput}
                onChange={(e) => setFeedbackInput(e.target.value)}
                placeholder="e.g. Make hook 1s faster & zoom closeup on Marcus"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-[11.5px] text-slate-100 placeholder-slate-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleApprovalAction('approve_schedule')}
                className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-[11.5px] font-medium text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
              >
                Approve & Schedule
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleApprovalAction('approve_publish')}
                className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-[11.5px] font-medium text-sky-300 transition hover:bg-sky-500/25 disabled:opacity-40"
              >
                Approve & Publish Now
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleApprovalAction('deny_improve')}
                className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-[11.5px] font-medium text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-40"
              >
                Deny & Improve
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleApprovalAction('edit_metadata')}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-[11.5px] font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
              >
                Edit Metadata
              </button>
            </div>

            {editingMeta && (
              <form
                onSubmit={handleSaveMetadata}
                className="space-y-2.5 rounded-xl bg-slate-900/90 p-3.5 ring-1 ring-indigo-500/35"
              >
                <div className="text-[11.5px] font-semibold text-indigo-300">
                  Edit Shorts Metadata
                </div>
                <input
                  type="text"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  placeholder="Title"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-[11.5px] text-slate-100"
                />
                <textarea
                  rows={3}
                  value={metaDesc}
                  onChange={(e) => setMetaDesc(e.target.value)}
                  placeholder="Description"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-[11.5px] text-slate-100"
                />
                <input
                  type="text"
                  value={metaTags}
                  onChange={(e) => setMetaTags(e.target.value)}
                  placeholder="#Shorts, #Storytime, tag1, tag2"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-[11.5px] text-slate-100"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingMeta(false)}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-[11px] text-slate-400"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500"
                  >
                    Save Metadata
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        {nodeId === 'youtube_post' && (
          <section className="space-y-4 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-rose-300">
                <Youtube className="h-4 w-4" />
                <span>YouTube OAuth2 & Peak Scheduler</span>
              </div>
              {youtubeAuth?.valid ? (
                <span className="flex items-center gap-1 text-[11.5px] text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Valid
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[11.5px] text-slate-400">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {youtubeAuth?.state ?? 'disconnected'}
                </span>
              )}
            </div>

            {nextPeakSlotEstLabel && (
              <div className="flex items-center justify-between rounded-lg bg-slate-900/80 px-3 py-2.5 text-[11.5px]">
                <span className="flex items-center gap-1.5 text-slate-400">
                  <Clock className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Next USA Peak Slot</span>
                </span>
                <span className="tabular-nums font-semibold text-emerald-300">
                  {nextPeakSlotEstLabel}
                </span>
              </div>
            )}

            <div className="space-y-1.5 text-[11.5px]">
              <div>
                <span className="text-slate-400">OAuth Client: </span>
                <span className="text-slate-200">
                  {youtubeAuth?.configured ? 'Configured' : 'Missing Client ID / Secret'}
                </span>
              </div>
              {youtubeAuth?.channelTitle && (
                <div>
                  <span className="text-slate-400">Channel: </span>
                  <span className="font-medium text-emerald-300">{youtubeAuth.channelTitle}</span>
                </div>
              )}
              {youtubeAuth?.accountEmail && (
                <div>
                  <span className="text-slate-400">Account: </span>
                  <span className="text-slate-200">{youtubeAuth.accountEmail}</span>
                </div>
              )}
              <div className="truncate font-mono text-[10.5px] text-slate-500">
                {youtubeAuth?.redirectUri ?? `${window.location.origin}/auth/youtube/callback`}
              </div>
              {youtubeAuth?.error && (
                <div className="text-rose-400">Error: {youtubeAuth.error}</div>
              )}
            </div>

            {episode && (
              <div className="space-y-2 border-t border-slate-800/80 pt-3 text-[11.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">
                    Part {episode.part_number} Post Status
                  </span>
                  <span className="font-semibold capitalize text-indigo-300">
                    {episode.status}
                  </span>
                </div>
                {episode.scheduled_at && (
                  <div>
                    <span className="text-slate-400">Scheduled (UTC): </span>
                    <span className="tabular-nums text-amber-300">{episode.scheduled_at}</span>
                  </div>
                )}
                {episode.youtube_url && (
                  <div>
                    <span className="text-slate-400">YouTube Short: </span>
                    <a
                      href={episode.youtube_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-400 underline hover:text-sky-300"
                    >
                      {episode.youtube_url}
                    </a>
                  </div>
                )}
                {(episode.approval_status === 'approved_schedule' ||
                  episode.approval_status === 'approved_publish') &&
                  !episode.youtube_video_id && (
                    <button
                      type="button"
                      disabled={busy || !youtubeAuth?.valid}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await api.uploadToYouTube(episode.id);
                          await onRefresh();
                        } catch (err) {
                          onError((err as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="mt-1 w-full rounded-lg bg-emerald-600 px-3 py-2 text-[11.5px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                    >
                      {busy ? 'Uploading...' : 'Upload / Retry YouTube Shorts Post'}
                    </button>
                  )}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!youtubeAuth?.configured || busy}
                onClick={onYouTubeLogin}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-[11.5px] font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{youtubeAuth?.connected ? 'Reconnect OAuth2' : 'Connect YouTube'}</span>
              </button>
              {youtubeAuth?.connected && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleVerifyYouTube}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-[11.5px] text-slate-200 hover:bg-slate-700"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                    <span>Verify</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDisconnectYouTube}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-[11.5px] text-rose-300 hover:bg-slate-700"
                  >
                    Disconnect
                  </button>
                </>
              )}
            </div>
          </section>
        )}

        {nodeId === 'vision_check' && episode && (
          <section className="space-y-3 py-4">
            <div className="font-semibold text-emerald-300">1fps Frame-by-Frame Video Analyzer</div>
            {node.summary && (
              <div className="rounded-lg bg-slate-900/75 px-3 py-2 text-[11.5px] text-slate-300 ring-1 ring-slate-800">
                {node.summary}
              </div>
            )}
            {episode.contact_sheet_path ? (
              <img
                src={`/api/render/contact-sheet/${encodeURIComponent(episode.id)}?v=${encodeURIComponent(episode.updated_at)}`}
                alt="1fps Video Analyzer contact sheet"
                className="w-full rounded-xl border border-slate-800"
              />
            ) : (
              <p className="leading-relaxed text-slate-400">
                1fps contact sheet will be extracted via FFmpeg after Remotion renders the MP4.
              </p>
            )}
          </section>
        )}

        {nodeId === 'title_description' && episode && (
          <section className="space-y-4 py-4">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-sky-300">US Shorts Viral Metadata & SEO</div>
              {!episode.metadata_json?.seo && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleOptimizeSeo}
                  className="flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Optimize SEO</span>
                </button>
              )}
            </div>

            {episode.metadata_json?.seo && (
              <SeoScorePanel
                seo={episode.metadata_json.seo}
                onOptimize={handleOptimizeSeo}
                busy={busy}
              />
            )}

            {episode.metadata_json ? (
              <div className="space-y-3 border-t border-slate-800/80 pt-3 text-[11.5px]">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-400">Title</span>
                    <button
                      type="button"
                      onClick={() => handleCopyText('title', episode.metadata_json!.title)}
                      className="flex items-center gap-1 text-[10.5px] text-slate-400 hover:text-white"
                    >
                      {copiedField === 'title' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedField === 'title' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="mt-1 font-medium leading-snug text-slate-100">
                    {episode.metadata_json.title}
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-400">Description</span>
                    <button
                      type="button"
                      onClick={() => handleCopyText('desc', episode.metadata_json!.description)}
                      className="flex items-center gap-1 text-[10.5px] text-slate-400 hover:text-white"
                    >
                      {copiedField === 'desc' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedField === 'desc' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-300">
                    {episode.metadata_json.description}
                  </div>
                </div>

                {episode.metadata_json.comment_hook && (
                  <div>
                    <div className="text-[11px] font-medium text-slate-400">Comment Engagement Hook</div>
                    <div className="mt-1 text-amber-300">💬 {episode.metadata_json.comment_hook}</div>
                  </div>
                )}

                {episode.metadata_json.keywords && episode.metadata_json.keywords.length > 0 && (
                  <div>
                    <div className="text-[11px] font-medium text-slate-400">High-Intent Keywords</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {episode.metadata_json.keywords.map((kw) => (
                        <span
                          key={kw}
                          className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-400">
                      Hashtags ({episode.metadata_json.hashtags.length}) &amp; Tags ({episode.metadata_json.tags.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          'tags',
                          [...episode.metadata_json!.tags, ...episode.metadata_json!.hashtags].join(', ')
                        )
                      }
                      className="flex items-center gap-1 text-[10.5px] text-slate-400 hover:text-white"
                    >
                      {copiedField === 'tags' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedField === 'tags' ? 'Copied' : 'Copy All'}</span>
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {episode.metadata_json.hashtags.map((h) => (
                      <span
                        key={h}
                        className="rounded-md bg-indigo-500/20 px-2 py-0.5 text-[11px] text-indigo-300"
                      >
                        {h}
                      </span>
                    ))}
                    {episode.metadata_json.tags.map((t) => (
                      <span
                        key={t}
                        className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-slate-400">Metadata will be generated after Vision Check.</p>
            )}
          </section>
        )}

        {nodeId === 'analytics_lessons' && (
          <section className="space-y-3 py-4">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-emerald-300">
                Self-Learning Lessons ({lessons.length})
              </div>
              {episode?.youtube_video_id && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await api.runAnalyticsCheck(episode.id, true);
                      await onRefresh();
                    } catch (err) {
                      onError((err as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                >
                  {busy ? 'Checking...' : 'Check Analytics'}
                </button>
              )}
            </div>
            {episode?.analytics_json && (
              <div className="space-y-1.5 rounded-xl bg-slate-900/80 p-3 text-[11.5px] ring-1 ring-emerald-500/30">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Verdict</span>
                  <span className="font-bold uppercase text-emerald-300">
                    {episode.analytics_json.verdict}
                  </span>
                </div>
                <div className="tabular-nums text-slate-300">
                  Views: {episode.analytics_json.views} &bull; Likes: {episode.analytics_json.likes} &bull;
                  Retention: {episode.analytics_json.retention_pct ?? 'N/A'}%
                </div>
                {episode.analytics_json.spinoff_idea && (
                  <div className="text-amber-300">
                    Spin-off: {episode.analytics_json.spinoff_idea}
                  </div>
                )}
              </div>
            )}
            <div className="space-y-2.5">
              {lessons.map((l) => (
                <div key={l.id} className="rounded-xl bg-slate-900/70 p-3">
                  <div className="flex items-center justify-between text-[10.5px] uppercase">
                    <span className="font-semibold text-emerald-400">
                      {l.pattern_type} &bull; {l.category}
                    </span>
                    <span className="text-slate-500">{l.source}</span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-slate-200">{l.rule_summary}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{l.feedback_note}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
};
