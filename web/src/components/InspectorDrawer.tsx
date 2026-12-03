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
  YouTubeAuthStatus,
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
  onRefresh: () => Promise<void>;
  onYouTubeLogin: () => void;
  onError: (msg: string) => void;
  onClose: () => void;
}

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  nodeId,
  nodes,
  series,
  episode,
  characters,
  lessons,
  youtubeAuth,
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
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    setStatusNote(null);
    setVideoPreviewUrl(
      episode?.video_path ? `/api/render/video/${encodeURIComponent(episode.id)}` : null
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
  }, [episode?.id, episode?.approval_status, episode?.metadata_json, episode?.title]);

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

      await api.updateEpisodeMetadata(episode.id, {
        title: metaTitle,
        description: metaDesc,
        hashtags: hashtags.length > 0 ? hashtags : ['#Shorts'],
        tags: tags.length > 0 ? tags : ['stickman', 'shorts'],
      });
      setEditingMeta(false);
      setStatusNote('Saved updated episode metadata.');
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
    <aside className="flex h-full w-[380px] shrink-0 flex-col border-l border-slate-800 bg-[#0d1322]">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
            Stage {node.stage} Inspector
          </div>
          <h2 className="text-sm font-semibold text-slate-100">{node.label}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <div className="text-[11px] font-medium text-slate-400">Current Node Status</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="font-semibold capitalize text-slate-100">
              {node.status.replace('_', ' ')}
            </span>
            <span className="text-[11px] text-slate-400">Attempt #{node.attempt}</span>
          </div>
          <p className="mt-2 text-slate-300">{node.summary}</p>
        </div>

        {nodeId === 'research_idea' && series && (
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex items-center gap-1.5 font-semibold text-sky-300">
              <BookOpen className="h-3.5 w-3.5" />
              <span>Series Continuity Memory</span>
            </div>
            <div className="font-medium text-slate-200">{series.title}</div>
            <p className="text-slate-400">{series.premise}</p>
            {episode && (
              <div className="mt-2 space-y-1 border-t border-slate-800 pt-2 text-[11px]">
                <div>
                  <span className="text-slate-400">Part {episode.part_number}:</span>{' '}
                  <span className="text-slate-200">{episode.title}</span>
                </div>
                {episode.pov_header && (
                  <div>
                    <span className="text-slate-400">POV Banner:</span>{' '}
                    <span className="text-indigo-300">{episode.pov_header}</span>
                  </div>
                )}
                {episode.cliffhanger && (
                  <div>
                    <span className="text-slate-400">Cliffhanger:</span>{' '}
                    <span className="text-amber-300">{episode.cliffhanger}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {nodeId === 'script_directing' && episode && (
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sky-300">Director JSON Scenes</span>
                <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                  v{episode.revision_count + 1}
                </span>
              </div>
              <span className="text-[11px] text-slate-400">
                {episode.script_json?.length ?? 0} scenes
              </span>
            </div>
            {episode.revision_count > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                Optimization pass applied (v{episode.revision_count + 1}) — core script preserved.
                {lessons.find((l) => l.episode_id === episode.id && l.source === 'human_denial')
                  ?.feedback_note && (
                  <div className="mt-0.5 text-amber-300/90">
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
              <div className="space-y-2">
                {episode.script_json.map((sc) => (
                  <div
                    key={sc.scene_id}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-300">
                      <span>
                        {sc.scene_id} • {sc.active_speaker}
                      </span>
                      <span className="text-slate-400">{sc.camera_shot}</span>
                    </div>
                    <p className="mt-1 text-slate-200">"{sc.dialogue}"</p>
                    <div className="mt-1.5 flex flex-wrap gap-1 text-[10px] text-slate-400">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5">{sc.background}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5">{sc.emotion}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5">{sc.action}</span>
                      {sc.prop !== 'none' && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5">prop:{sc.prop}</span>
                      )}
                      {sc.sfx !== 'none' && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                          sfx:{sc.sfx}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-400">No Director JSON generated for this part yet.</p>
            )}
          </div>
        )}

        {nodeId === 'remotion_render' && episode && (
          <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex items-center gap-1.5 font-semibold text-violet-300">
              <Film className="h-3.5 w-3.5" />
              <span>Remotion 9:16 Stick-Figure Renderer</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRenderPreview(false)}
                className="rounded-lg bg-violet-600 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
              >
                {busy ? 'Rendering...' : 'Render Episode MP4'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRenderPreview(true)}
                className="rounded-lg border border-violet-500/40 bg-violet-500/15 px-2.5 py-2 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-40"
              >
                Render 4-Char Sample
              </button>
            </div>
            {statusNote && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-300">
                {statusNote}
              </div>
            )}
            {videoPreviewUrl && (
              <div className="overflow-hidden rounded-lg border border-slate-800 bg-black">
                <video
                  key={videoPreviewUrl}
                  src={videoPreviewUrl}
                  controls
                  playsInline
                  className="mx-auto max-h-[340px] w-auto"
                />
              </div>
            )}
          </div>
        )}

        {(nodeId === 'tts_lipsync' || nodeId === 'remotion_render') && (
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex items-center gap-1.5 font-semibold text-violet-300">
              {nodeId === 'tts_lipsync' ? (
                <Users className="h-3.5 w-3.5" />
              ) : (
                <Film className="h-3.5 w-3.5" />
              )}
              <span>Persistent Character Rig Registry ({characters.length})</span>
            </div>
            <div className="space-y-2">
              {characters.map((ch) => (
                <div
                  key={ch.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/20"
                      style={{ backgroundColor: ch.shirt_color }}
                    />
                    <div>
                      <div className="font-medium text-slate-100">{ch.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {ch.role} • {ch.hair_style}
                      </div>
                    </div>
                  </div>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-sky-300">
                    {ch.voice_id}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {nodeId === 'telegram_approval' && episode && (
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Telegram & Web Approval Gate</span>
              </div>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                {episode.approval_status}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2 text-[11px]">
              <span className="text-slate-400">
                Part {episode.part_number} •{' '}
                <strong className="text-indigo-300">v{episode.revision_count + 1}</strong> (Rev #
                {episode.revision_count})
              </span>
              <span className="text-slate-300">
                Script: {episode.script_json?.length ?? 0} scenes preserved
              </span>
            </div>

            {episode.revision_count > 0 &&
              lessons.find((l) => l.episode_id === episode.id && l.source === 'human_denial') && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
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
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-[11px] font-semibold text-white transition hover:bg-sky-500 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{busy ? 'Sending...' : 'Send Test Sample Video + Card to Telegram'}</span>
            </button>

            {statusNote && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-300">
                {statusNote}
              </div>
            )}

            <div className="space-y-1.5 border-t border-slate-800 pt-2.5">
              <label className="block text-[11px] text-slate-400">
                Optional Feedback for Deny & Improve (saved to Lessons)
              </label>
              <input
                type="text"
                value={feedbackInput}
                onChange={(e) => setFeedbackInput(e.target.value)}
                placeholder="e.g. Make hook 1s faster & zoom closeup on Greg"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleApprovalAction('approve_schedule')}
                className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-2 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
              >
                Approve & Schedule
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleApprovalAction('approve_publish')}
                className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-2 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/25 disabled:opacity-40"
              >
                Approve & Publish Now
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleApprovalAction('deny_improve')}
                className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-2 text-[11px] font-medium text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-40"
              >
                Deny & Improve
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleApprovalAction('edit_metadata')}
                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
              >
                Edit Metadata
              </button>
            </div>

            {editingMeta && (
              <form
                onSubmit={handleSaveMetadata}
                className="space-y-2 rounded-lg border border-indigo-500/30 bg-slate-950/80 p-2.5"
              >
                <div className="text-[11px] font-semibold text-indigo-300">Edit Shorts Metadata</div>
                <input
                  type="text"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  placeholder="Title"
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                />
                <textarea
                  rows={3}
                  value={metaDesc}
                  onChange={(e) => setMetaDesc(e.target.value)}
                  placeholder="Description"
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                />
                <input
                  type="text"
                  value={metaTags}
                  onChange={(e) => setMetaTags(e.target.value)}
                  placeholder="#Shorts, #Storytime, tag1, tag2"
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingMeta(false)}
                    className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-400"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
                  >
                    Save Metadata
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {nodeId === 'youtube_post' && (
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                <Youtube className="h-4 w-4" />
                <span>YouTube OAuth2 Status</span>
              </div>
              {youtubeAuth?.valid ? (
                <span className="flex items-center gap-1 text-[11px] text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Valid
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[11px] text-slate-400">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {youtubeAuth?.state ?? 'disconnected'}
                </span>
              )}
            </div>

            <div className="space-y-1 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-[11px]">
              <div>
                <span className="text-slate-400">OAuth Client:</span>{' '}
                <span className="text-slate-200">
                  {youtubeAuth?.configured ? 'Configured' : 'Missing Client ID / Secret'}
                </span>
              </div>
              {youtubeAuth?.channelTitle && (
                <div>
                  <span className="text-slate-400">Channel:</span>{' '}
                  <span className="text-emerald-300">{youtubeAuth.channelTitle}</span>
                </div>
              )}
              {youtubeAuth?.accountEmail && (
                <div>
                  <span className="text-slate-400">Account:</span>{' '}
                  <span className="text-slate-200">{youtubeAuth.accountEmail}</span>
                </div>
              )}
              <div className="truncate text-slate-500">
                Redirect: {youtubeAuth?.redirectUri ?? 'http://localhost:3001/auth/youtube/callback'}
              </div>
              {youtubeAuth?.error && (
                <div className="text-rose-400">Error: {youtubeAuth.error}</div>
              )}
            </div>

            {episode && (
              <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Part {episode.part_number} Post Status</span>
                  <span className="font-semibold capitalize text-indigo-300">{episode.status}</span>
                </div>
                {episode.scheduled_at && (
                  <div>
                    <span className="text-slate-400">Scheduled (UTC):</span>{' '}
                    <span className="text-amber-300">{episode.scheduled_at}</span>
                  </div>
                )}
                {episode.youtube_url && (
                  <div>
                    <span className="text-slate-400">YouTube Short:</span>{' '}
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
                      className="mt-1 w-full rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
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
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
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
                    className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-[11px] text-slate-200 hover:bg-slate-700"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                    <span>Verify</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDisconnectYouTube}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-[11px] text-rose-300 hover:bg-slate-700"
                  >
                    Disconnect
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {nodeId === 'vision_check' && episode && (
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="font-semibold text-emerald-300">
              Gemini Vision QA Contact Sheet
            </div>
            {episode.contact_sheet_path ? (
              <img
                src={`/api/render/contact-sheet/${encodeURIComponent(episode.id)}?v=${encodeURIComponent(episode.updated_at)}`}
                alt="6-frame QA contact sheet"
                className="w-full rounded-lg border border-slate-800"
              />
            ) : (
              <p className="text-slate-400">
                Contact sheet will be extracted via FFmpeg after Remotion renders the MP4.
              </p>
            )}
          </div>
        )}

        {nodeId === 'title_description' && episode && (
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="font-semibold text-sky-300">US Shorts Viral Metadata</div>
            {episode.metadata_json ? (
              <div className="space-y-2 text-[11px]">
                <div>
                  <div className="text-slate-400">Title</div>
                  <div className="font-medium text-slate-100">{episode.metadata_json.title}</div>
                </div>
                <div>
                  <div className="text-slate-400">Description</div>
                  <div className="whitespace-pre-wrap text-slate-300">
                    {episode.metadata_json.description}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {episode.metadata_json.hashtags.map((h) => (
                    <span key={h} className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-indigo-300">
                      {h}
                    </span>
                  ))}
                  {episode.metadata_json.tags.map((t) => (
                    <span key={t} className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-slate-400">Metadata will be generated after Vision Check.</p>
            )}
          </div>
        )}

        {nodeId === 'analytics_lessons' && (
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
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
                  className="rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                >
                  {busy ? 'Checking...' : 'Check Analytics'}
                </button>
              )}
            </div>
            {episode?.analytics_json && (
              <div className="space-y-1 rounded-lg border border-emerald-500/30 bg-slate-950/80 p-2.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Verdict</span>
                  <span className="font-bold uppercase text-emerald-300">
                    {episode.analytics_json.verdict}
                  </span>
                </div>
                <div className="text-slate-300">
                  Views: {episode.analytics_json.views} • Likes: {episode.analytics_json.likes} •
                  Retention: {episode.analytics_json.retention_pct ?? 'N/A'}%
                </div>
                {episode.analytics_json.spinoff_idea && (
                  <div className="text-amber-300">
                    Spin-off: {episode.analytics_json.spinoff_idea}
                  </div>
                )}
              </div>
            )}
            {lessons.map((l) => (
              <div
                key={l.id}
                className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5"
              >
                <div className="flex items-center justify-between text-[10px] uppercase">
                  <span className="text-emerald-400">
                    {l.pattern_type} • {l.category}
                  </span>
                  <span className="text-slate-500">{l.source}</span>
                </div>
                <p className="mt-1 text-slate-200">{l.rule_summary}</p>
                <p className="mt-1 text-[11px] text-slate-400">{l.feedback_note}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
