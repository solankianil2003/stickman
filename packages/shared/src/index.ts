export type IntegrationState = 'connected' | 'configured' | 'disconnected' | 'polling' | 'error';

export type LlmProvider = 'gemini' | 'groq' | 'openrouter' | 'mistral';

export type ApiKeyStatus = 'active' | 'warning' | 'rate_limited' | 'quota_exhausted' | 'invalid';

export interface ApiKeySummary {
  id: string;
  provider: LlmProvider;
  label: string;
  key_masked: string;
  model_override: string | null;
  daily_limit_est: number;
  requests_today: number;
  tokens_today: number;
  requests_total: number;
  tokens_total: number;
  remaining_requests: number;
  usage_pct: number;
  episodes_remaining_est: number;
  status: ApiKeyStatus;
  needs_swap: boolean;
  cooldown_until: string | null;
  last_error: string | null;
  last_used_at: string | null;
  usage_date: string;
  priority: number;
  source: 'pool' | 'env_or_legacy';
}

export interface AiQuotaOverview {
  totalKeys: number;
  activeKeys: number;
  warningKeys: number;
  rateLimitedKeys: number;
  exhaustedKeys: number;
  invalidKeys: number;
  requestsToday: number;
  tokensToday: number;
  totalRemainingRequests: number;
  totalEpisodesRemainingEst: number;
  activeKeyId: string | null;
  activeProvider: LlmProvider | null;
  activeKeyLabel: string | null;
  activeKeyPct: number;
  needsAttention: boolean;
  attentionReason: string | null;
}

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
  | 'office_conference'
  | 'hallway'
  | 'coffee_shop'
  | 'suburban_porch'
  | 'courtroom_desk'
  | 'apartment_kitchen'
  | 'retail_counter';

export type CameraShot =
  | 'wide'
  | 'medium'
  | 'closeup_speaker'
  | 'closeup_listener'
  | 'phone_split_cut';

export type CharacterEmotion =
  | 'neutral'
  | 'annoyed'
  | 'skeptical'
  | 'shocked'
  | 'smug'
  | 'worried'
  | 'angry';

export type CharacterAction =
  | 'idle'
  | 'talk_on_phone'
  | 'phone_ring'
  | 'check_phone'
  | 'typing'
  | 'hand_on_chin'
  | 'arms_crossed'
  | 'lean_in'
  | 'facepalm'
  | 'step_back'
  | 'show_evidence'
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
  | 'folder'
  | 'laptop'
  | 'clipboard'
  | 'keys'
  | 'credit_card'
  | 'camera_tablet'
  | 'envelope'
  | 'package_box'
  | 'bag'
  | 'id_card';

export type SfxId =
  | 'none'
  | 'phone_ring'
  | 'keyboard_typing'
  | 'paper_rustle'
  | 'door_knock'
  | 'notification_ping'
  | 'door_slam'
  | 'camera_shutter'
  | 'cash_register'
  | 'pop'
  | 'vine_boom'
  | 'whoosh';

export type SceneCalloutType =
  | 'text_message'
  | 'bank_alert'
  | 'security_cam'
  | 'document_stamp'
  | 'calendar_badge';

export interface SceneCallout {
  type: SceneCalloutType;
  title: string;
  body: string;
  badge?: string;
}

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
  callout?: SceneCallout;
  pacing_notes: string;
  sfx: SfxId;
  is_reaction_beat?: boolean;
  duration_ms?: number;
}

export type MouthShape = 'closed' | 'small_open' | 'wide_open' | 'round_o' | 'teeth_grit';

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

export type ShirtStyle = 'dress' | 'blazer' | 'cardigan' | 'suit_tie' | 'hoodie' | 'casual';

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
  isFinalPart?: boolean;
  title: string;
  povHeader: string;
  fps: number;
  width: number;
  height: number;
  bgmPath?: string | null;
  characters: CharacterAppearance[];
  scenes: SceneRenderSegment[];
}

export interface Series {
  id: string;
  title: string;
  premise: string;
  genre: string;
  target_audience: string;
  story_scope?: 'short_twist' | 'medium_drama' | 'epic_saga' | null;
  estimated_parts?: number | null;
  status: 'active' | 'completed' | 'paused';
  created_at: string;
  updated_at: string;
}

export interface ShortsSeoScore {
  overall: number;
  titleScore: number;
  descriptionScore: number;
  tagsScore: number;
  hashtagsScore: number;
  keywordCount: number;
  checks: string[];
}

export interface EpisodeMetadata {
  title: string;
  description: string;
  hashtags: string[];
  tags: string[];
  keywords?: string[];
  comment_hook?: string;
  seo?: ShortsSeoScore;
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
  shirt_style?: ShirtStyle | string | null;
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

export interface YouTubeChannelVideo {
  video_id: string;
  title: string;
  description: string;
  published_at: string | null;
  privacy_status: string | null;
  synced_at: string;
}

export interface PipelineStateResponse {
  series: Series[];
  selectedSeries: Series | null;
  episodes: Episode[];
  selectedEpisode: Episode | null;
  canQueueNextPart: boolean;
  nextPartBlockReason: string | null;
  seriesFinished?: boolean;
  youtubeChannelVideos?: YouTubeChannelVideo[];
  selectedSeriesUploadedMatch?: string | null;
  nextPeakSlotUtc?: string;
  nextPeakSlotEstLabel?: string;
  characters: Character[];
  lessons: Lesson[];
  nodes: NodeStateSnapshot[];
  isRunning: boolean;
  pollingActive: boolean;
}

export interface StudioSettings {
  primary_llm: LlmProvider;
  gemini_model: string;
  groq_model: string;
  mistral_model: string;
  openrouter_model: string;
  tts_provider: 'edge-tts' | 'elevenlabs' | 'kokoro';
  kokoro_endpoint: string;
  has_gemini_key: boolean;
  has_groq_key: boolean;
  has_mistral_key: boolean;
  has_openrouter_key: boolean;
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
