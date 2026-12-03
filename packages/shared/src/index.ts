export type IntegrationState = 'connected' | 'configured' | 'disconnected' | 'polling' | 'error';

export interface IntegrationBadge {
  key: 'yt_api' | 'yt_login' | 'telegram' | 'groq' | 'gemini';
  label: string;
  state: IntegrationState;
  detail: string;
}

export type PipelineStageNumber = 1 | 2 | 3;

export type PipelineNodeId =
  | 'research_idea'
  | 'script_directing'
  | 'tts_lipsync'
  | 'remotion_render'
  | 'vision_check'
  | 'title_description'
  | 'telegram_approval'
  | 'youtube_post'
  | 'analytics_lessons';

export type NodeRunStatus =
  | 'idle'
  | 'queued'
  | 'running'
  | 'waiting_approval'
  | 'completed'
  | 'failed'
  | 'needs_revision';

export type EpisodeStatus =
  | 'draft'
  | 'planning'
  | 'scripting'
  | 'voicing'
  | 'rendering'
  | 'qa_checking'
  | 'awaiting_approval'
  | 'revising'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'failed';

export type ApprovalStatus =
  | 'pending'
  | 'pending_approval'
  | 'awaiting_human'
  | 'approved_schedule'
  | 'approved_publish'
  | 'denied'
  | 'denied_retry'
  | 'editing';

export type ApprovalAction =
  | 'approve_schedule'
  | 'approve_publish'
  | 'deny_improve'
  | 'edit_metadata';

export interface YouTubeAuthStatus {
  configured: boolean;
  connected: boolean;
  valid: boolean;
  state: IntegrationState;
  channelTitle: string | null;
  accountEmail: string | null;
  expiryDate: number | null;
  scope: string | null;
  redirectUri: string;
  lastCheckedAt: string | null;
  error: string | null;
}

export type BackgroundId =
  | 'office_desk'
  | 'living_room_sofa'
  | 'reception_counter'
  | 'hallway';

export type CameraShot =
  | 'wide'
  | 'medium'
  | 'closeup_speaker'
  | 'phone_split_cut';

export type CharacterEmotion =
  | 'neutral'
  | 'annoyed'
  | 'shocked'
  | 'smug'
  | 'worried'
  | 'angry';

export type CharacterAction =
  | 'idle'
  | 'talk_on_phone'
  | 'hold_receipt'
  | 'point'
  | 'shrug'
  | 'walk_in'
  | 'nod';

export type PropId =
  | 'none'
  | 'phone'
  | 'check_receipt'
  | 'coffee'
  | 'folder';

export type SfxId =
  | 'none'
  | 'phone_ring'
  | 'pop'
  | 'vine_boom'
  | 'whoosh';

export interface DirectorScene {
  scene_id: string;
  background: BackgroundId;
  characters_present: string[];
  active_speaker: string;
  camera_shot: CameraShot;
  dialogue: string;
  emotion: CharacterEmotion;
  action: CharacterAction;
  prop: PropId;
  prop_label?: string;
  pacing_notes: string;
  sfx: SfxId;
}

export type MouthShape = 'closed' | 'small_open' | 'wide_open' | 'round_o';

export interface WordTiming {
  word: string;
  startMs: number;
  endMs: number;
  mouthShape?: MouthShape;
}

export interface LipSyncFrame {
  startMs: number;
  endMs: number;
  mouth: MouthShape;
  amplitude: number;
}

export type ShirtStyle = 'blazer' | 'cardigan' | 'suit_tie' | 'hoodie' | 'casual';

export type GlassesStyle = 'round' | 'rectangular';

export interface CharacterAppearance {
  id: string;
  name: string;
  role: string;
  voice_id: string;
  hair_style: string;
  hair_color: string;
  skin_tone: string;
  shirt_color: string;
  shirt_style?: ShirtStyle;
  pants_color: string;
  glasses: boolean;
  glasses_style?: GlassesStyle;
  accessory: string;
  personality?: string;
}

export interface SceneRenderSegment extends DirectorScene {
  startFrame: number;
  durationInFrames: number;
  audioPath?: string | null;
  words?: WordTiming[];
  lipSync?: LipSyncFrame[];
}

export interface EpisodeRenderProps {
  episodeId: string;
  partNumber: number;
  title: string;
  povHeader: string;
  fps: number;
  width: number;
  height: number;
  characters: CharacterAppearance[];
  scenes: SceneRenderSegment[];
}

export interface Series {
  id: string;
  title: string;
  premise: string;
  genre: string;
  target_audience: string;
  status: 'active' | 'completed' | 'paused';
  created_at: string;
  updated_at: string;
}

export interface EpisodeMetadata {
  title: string;
  description: string;
  hashtags: string[];
  tags: string[];
}

export interface EpisodeAnalyticsSnapshot {
  checked_at: string;
  views: number;
  likes: number;
  comments: number;
  retention_pct: number | null;
  avg_view_duration_sec: number | null;
  verdict: 'hit' | 'flop' | 'normal';
  spinoff_idea?: string | null;
}

export interface Episode {
  id: string;
  series_id: string;
  part_number: number;
  title: string;
  hook: string;
  pov_header: string;
  cliffhanger: string;
  prior_summary: string;
  is_final_part: boolean;
  script_json: DirectorScene[] | null;
  metadata_json: EpisodeMetadata | null;
  audio_manifest_path: string | null;
  video_path: string | null;
  contact_sheet_path: string | null;
  status: EpisodeStatus;
  approval_status: ApprovalStatus;
  revision_count: number;
  youtube_video_id: string | null;
  youtube_url: string | null;
  analytics_json: EpisodeAnalyticsSnapshot | null;
  scheduled_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Character {
  id: string;
  series_id: string | null;
  name: string;
  role: string;
  voice_id: string;
  hair_style: string;
  hair_color: string;
  skin_tone: string;
  shirt_color: string;
  pants_color: string;
  glasses: boolean;
  accessory: string;
  personality: string;
  created_at: string;
}

export interface Lesson {
  id: string;
  series_id: string | null;
  episode_id: string | null;
  source: 'human_denial' | 'youtube_analytics' | 'vision_qa';
  category: 'hook' | 'pacing' | 'camera' | 'emotion' | 'dialogue' | 'metadata' | 'general';
  pattern_type: 'hit' | 'flop' | 'improvement';
  feedback_note: string;
  rule_summary: string;
  metrics_json: Record<string, unknown> | null;
  applied_count: number;
  created_at: string;
}

export interface Job {
  id: string;
  episode_id: string;
  stage: PipelineStageNumber;
  node_id: PipelineNodeId;
  status: NodeRunStatus;
  attempt: number;
  payload_json: Record<string, unknown> | null;
  result_json: Record<string, unknown> | null;
  error_message: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface LogEntry {
  id: number;
  episode_id: string | null;
  job_id: string | null;
  level: 'info' | 'warn' | 'error' | 'success';
  node_id: string;
  message: string;
  meta_json: Record<string, unknown> | null;
  created_at: string;
}

export interface NodeStateSnapshot {
  node_id: PipelineNodeId;
  stage: PipelineStageNumber;
  label: string;
  subtitle: string;
  status: NodeRunStatus;
  attempt: number;
  last_updated: string | null;
  summary: string;
}

export interface PipelineStateResponse {
  series: Series[];
  selectedSeries: Series | null;
  episodes: Episode[];
  selectedEpisode: Episode | null;
  canQueueNextPart: boolean;
  nextPartBlockReason: string | null;
  seriesFinished?: boolean;
  characters: Character[];
  lessons: Lesson[];
  nodes: NodeStateSnapshot[];
  isRunning: boolean;
  pollingActive: boolean;
}

export interface StudioSettings {
  primary_llm: 'gemini' | 'groq';
  gemini_model: string;
  groq_model: string;
  tts_provider: 'edge-tts' | 'elevenlabs' | 'kokoro';
  kokoro_endpoint: string;
  has_gemini_key: boolean;
  has_groq_key: boolean;
  has_youtube_client: boolean;
  youtube_redirect_uri: string;
  youtube_peak_hours_est: string;
  analytics_hit_views: number;
  analytics_hit_retention_pct: number;
  analytics_flop_views: number;
  analytics_flop_retention_pct: number;
  analytics_min_age_hours: number;
  has_telegram_token: boolean;
  telegram_chat_id: string;
  has_elevenlabs_key: boolean;
}
