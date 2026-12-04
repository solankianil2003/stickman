import React, { useEffect, useState } from 'react';
import {
  X,
  Save,
  ExternalLink,
  RefreshCw,
  LogOut,
  Copy,
  Check,
  KeyRound,
  Plus,
  Trash2,
  Zap,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  ArrowLeftRight,
  Eye,
  EyeOff,
} from 'lucide-react';
import type {
  AiQuotaOverview,
  ApiKeySummary,
  LlmProvider,
  StudioSettings,
  YouTubeAuthStatus,
} from '@stickman/shared';
import { api } from '../api/client';

interface SettingsModalProps {
  open: boolean;
  initialTab?: 'ai_keys' | 'integrations';
  onClose: () => void;
  onSaved: () => void;
  onYouTubeLogin: () => void;
}

const PROVIDER_META: Record<
  LlmProvider,
  { name: string; bestFor: string; freeQuota: string; defaultModel: string; signupUrl: string }
> = {
  gemini: {
    name: 'Google Gemini (0 Card Needed)',
    bestFor: '#1 Best Story Quality + Vision QA — Add 5+ Gmail Keys!',
    freeQuota: '~250–1,000 req/day per free Gmail key',
    defaultModel: 'gemini-2.5-flash',
    signupUrl: 'https://aistudio.google.com/apikey',
  },
  groq: {
    name: 'Groq Cloud (0 Card Needed)',
    bestFor: 'Fastest Free Backup (Llama 3.3 70B)',
    freeQuota: '~1,000–14,400 req/day free',
    defaultModel: 'llama-3.3-70b-versatile',
    signupUrl: 'https://console.groq.com/keys',
  },
  openrouter: {
    name: 'OpenRouter (:free, 0 Card Needed)',
    bestFor: 'Llama 3.3 / DeepSeek V3 Free Backup',
    freeQuota: '~50 free req/day per key',
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
    signupUrl: 'https://openrouter.ai/keys',
  },
  mistral: {
    name: 'Mistral AI (Free Experiment)',
    bestFor: 'Natural US Drama Plot Backup',
    freeQuota: 'Free Experiment tier (phone verify)',
    defaultModel: 'mistral-small-latest',
    signupUrl: 'https://console.mistral.ai/api-keys/',
  },
};

const KEY_STATUS_BADGE: Record<ApiKeySummary['status'], { label: string; cls: string }> = {
  active: { label: 'Ready', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  warning: {
    label: '80%+ Used — Prep Next',
    cls: 'bg-amber-500/15 text-amber-200 border-amber-500/35',
  },
  rate_limited: {
    label: 'Cooldown (429)',
    cls: 'bg-amber-500/15 text-amber-200 border-amber-500/35',
  },
  quota_exhausted: {
    label: 'Quota Full — Swap Key',
    cls: 'bg-rose-500/15 text-rose-200 border-rose-500/40',
  },
  invalid: {
    label: 'Invalid Key — Replace',
    cls: 'bg-rose-500/20 text-rose-200 border-rose-500/50',
  },
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab = 'ai_keys',
  onClose,
  onSaved,
  onYouTubeLogin,
}) => {
  const [activeTab, setActiveTab] = useState<'ai_keys' | 'integrations'>(initialTab);
  const [settings, setSettings] = useState<StudioSettings | null>(null);
  const [aiKeys, setAiKeys] = useState<ApiKeySummary[]>([]);
  const [quotaOverview, setQuotaOverview] = useState<AiQuotaOverview | null>(null);
  const [ytStatus, setYtStatus] = useState<YouTubeAuthStatus | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [checkingYt, setCheckingYt] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);

  // Add keys form state
  const [newProvider, setNewProvider] = useState<LlmProvider>('gemini');
  const [newLabel, setNewLabel] = useState('');
  const [newKeysText, setNewKeysText] = useState('');
  const [newDailyLimit, setNewDailyLimit] = useState('');
  const [addingKeys, setAddingKeys] = useState(false);
  const [keyBanner, setKeyBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Inline swap/test/copy state
  const [swapKeyId, setSwapKeyId] = useState<string | null>(null);
  const [swapKeyInput, setSwapKeyInput] = useState('');
  const [busyKeyId, setBusyKeyId] = useState<string | null>(null);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, string>>({});

  const currentCallbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/youtube/callback`
      : 'http://localhost:3000/auth/youtube/callback';

  const loadAll = async () => {
    const [{ settings: s, aiQuota }, keysRes, yt] = await Promise.all([
      api.getSettings(),
      api.getApiKeys(),
      api.getYouTubeAuthStatus(false),
    ]);
    setSettings(s);
    setAiKeys(keysRes.keys);
    setQuotaOverview(keysRes.overview || aiQuota);
    setYtStatus(yt);
    setForm({
      primary_llm: s.primary_llm,
      gemini_model: s.gemini_model,
      groq_model: s.groq_model,
      mistral_model: s.mistral_model,
      openrouter_model: s.openrouter_model,
      tts_provider: s.tts_provider,
      kokoro_endpoint: s.kokoro_endpoint,
      youtube_redirect_uri: s.youtube_redirect_uri,
      youtube_peak_hours_est: s.youtube_peak_hours_est,
      analytics_hit_views: String(s.analytics_hit_views),
      analytics_hit_retention_pct: String(s.analytics_hit_retention_pct),
      analytics_flop_views: String(s.analytics_flop_views),
      analytics_flop_retention_pct: String(s.analytics_flop_retention_pct),
      analytics_min_age_hours: String(s.analytics_min_age_hours),
      telegram_chat_id: s.telegram_chat_id,
    });
  };

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setKeyBanner(null);
    setSwapKeyId(null);
    setRevealedKeys({});
    setCopiedKeyId(null);
    setCopiedAll(false);
    void loadAll();
  }, [open, initialTab]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.saveSettings(form);
      await loadAll();
      onSaved();
      if (activeTab === 'integrations') {
        onClose();
      } else {
        setKeyBanner({ ok: true, text: 'Primary AI & model settings saved.' });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddKeys = async () => {
    if (!newKeysText.trim()) return;
    setAddingKeys(true);
    setKeyBanner(null);
    try {
      const parsedLimit = Number(newDailyLimit);
      const res = await api.addApiKeys({
        provider: newProvider,
        apiKeysText: newKeysText,
        label: newLabel.trim() || undefined,
        dailyLimitEst: Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : undefined,
      });
      setAiKeys(res.keys);
      setQuotaOverview(res.overview);
      setNewKeysText('');
      setNewLabel('');
      setNewDailyLimit('');
      setKeyBanner({
        ok: true,
        text: `Added ${res.added.length} ${PROVIDER_META[newProvider].name} key(s) to rotation pool.`,
      });
      onSaved();
    } catch (err) {
      setKeyBanner({ ok: false, text: (err as Error).message });
    } finally {
      setAddingKeys(false);
    }
  };

  const handleTestKey = async (id: string) => {
    setBusyKeyId(id);
    setKeyBanner(null);
    try {
      const res = await api.testApiKey(id);
      setAiKeys(res.keys);
      setQuotaOverview(res.overview);
      setKeyBanner({ ok: res.result.ok, text: res.result.message });
      onSaved();
    } catch (err) {
      setKeyBanner({ ok: false, text: (err as Error).message });
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleSwapKeySave = async (id: string) => {
    if (!swapKeyInput.trim()) return;
    setBusyKeyId(id);
    setKeyBanner(null);
    try {
      const res = await api.updateApiKey(id, {
        apiKey: swapKeyInput.trim(),
        resetQuota: true,
      });
      setAiKeys(res.keys);
      setQuotaOverview(res.overview);
      setSwapKeyId(null);
      setSwapKeyInput('');
      setKeyBanner({
        ok: true,
        text: `Swapped ${res.key.label} with fresh key and reset daily quota counter.`,
      });
      onSaved();
    } catch (err) {
      setKeyBanner({ ok: false, text: (err as Error).message });
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleResetKey = async (id: string) => {
    setBusyKeyId(id);
    try {
      const res = await api.updateApiKey(id, { resetQuota: true });
      setAiKeys(res.keys);
      setQuotaOverview(res.overview);
      onSaved();
    } finally {
      setBusyKeyId(null);
    }
  };

  const copyTextSafely = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fall through to textarea fallback
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopySingleKey = async (id: string) => {
    setBusyKeyId(id);
    setKeyBanner(null);
    try {
      let secret = revealedKeys[id];
      if (!secret) {
        const res = await api.revealApiKey(id);
        secret = res.apiKey;
        setRevealedKeys((prev) => ({ ...prev, [id]: secret }));
      }
      const copied = await copyTextSafely(secret);
      if (copied) {
        setCopiedKeyId(id);
        setTimeout(() => setCopiedKeyId((cur) => (cur === id ? null : cur)), 2000);
      } else {
        setKeyBanner({
          ok: true,
          text: 'Key revealed below — press Ctrl+C to copy it manually.',
        });
      }
    } catch (err) {
      setKeyBanner({ ok: false, text: (err as Error).message });
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleToggleRevealKey = async (id: string) => {
    if (revealedKeys[id]) {
      setRevealedKeys((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    setBusyKeyId(id);
    try {
      const res = await api.revealApiKey(id);
      setRevealedKeys((prev) => ({ ...prev, [id]: res.apiKey }));
    } catch (err) {
      setKeyBanner({ ok: false, text: (err as Error).message });
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleCopyAllKeys = async () => {
    setKeyBanner(null);
    try {
      const res = await api.exportApiKeys();
      if (res.keys.length === 0) return;
      const lines = res.keys.map((k) => `${k.provider.toUpperCase()} (${k.label}): ${k.apiKey}`);
      const copied = await copyTextSafely(lines.join('\n'));
      if (copied) {
        setCopiedAll(true);
        setKeyBanner({
          ok: true,
          text: `Copied ${res.keys.length} API key(s) to clipboard for your local setup!`,
        });
        setTimeout(() => setCopiedAll(false), 2200);
      } else {
        const map: Record<string, string> = {};
        for (const k of res.keys) map[k.id] = k.apiKey;
        setRevealedKeys(map);
        setKeyBanner({
          ok: true,
          text: 'Clipboard blocked by browser — all keys revealed below for manual copy.',
        });
      }
    } catch (err) {
      setKeyBanner({ ok: false, text: (err as Error).message });
    }
  };

  const handleDeleteKey = async (id: string) => {
    setBusyKeyId(id);
    try {
      const res = await api.deleteApiKey(id);
      setAiKeys(res.keys);
      setQuotaOverview(res.overview);
      onSaved();
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleVerifyYt = async () => {
    setCheckingYt(true);
    try {
      const status = await api.getYouTubeAuthStatus(true);
      setYtStatus(status);
      onSaved();
    } finally {
      setCheckingYt(false);
    }
  };

  const handleDisconnectYt = async () => {
    setCheckingYt(true);
    try {
      const res = await api.disconnectYouTube();
      setYtStatus(res.status);
      onSaved();
    } finally {
      setCheckingYt(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0d1322] shadow-2xl">
        {/* Modal Header + Tabs */}
        <div className="border-b border-slate-800 px-6 pt-4">
          <div className="flex items-center justify-between pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Studio AI Quota, Keys & Integrations
              </h2>
              <p className="text-[11px] text-slate-400">
                Sequential multi-key auto-rotation across free Gemini, Groq &amp; OpenRouter keys on 429
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('ai_keys')}
              className={`border-b-2 px-3 py-2 text-xs font-medium transition ${
                activeTab === 'ai_keys'
                  ? 'border-indigo-400 text-indigo-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              AI Story Keys & Quota ({aiKeys.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('integrations')}
              className={`border-b-2 px-3 py-2 text-xs font-medium transition ${
                activeTab === 'integrations'
                  ? 'border-indigo-400 text-indigo-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              YouTube, Telegram, TTS & Schedule
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 text-xs">
          {activeTab === 'ai_keys' ? (
            <div className="space-y-5">
              {/* Live Quota Summary Strip */}
              {quotaOverview && (
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5">
                    <div className="text-[10.5px] text-slate-400">Active Key Pool</div>
                    <div className="mt-0.5 text-base font-semibold tabular-nums text-slate-100">
                      {quotaOverview.activeKeys + quotaOverview.warningKeys} / {quotaOverview.totalKeys}{' '}
                      <span className="text-[11px] font-normal text-slate-400">ready</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5">
                    <div className="text-[10.5px] text-slate-400">Used Today</div>
                    <div className="mt-0.5 text-base font-semibold tabular-nums text-slate-100">
                      {quotaOverview.requestsToday}{' '}
                      <span className="text-[11px] font-normal text-slate-400">
                        calls ({(quotaOverview.tokensToday / 1000).toFixed(1)}k tok)
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5">
                    <div className="text-[10.5px] text-slate-400">Remaining Capacity</div>
                    <div className="mt-0.5 text-base font-semibold tabular-nums text-emerald-300">
                      ~{quotaOverview.totalEpisodesRemainingEst} episodes{' '}
                      <span className="text-[11px] font-normal text-slate-400">
                        ({quotaOverview.totalRemainingRequests} calls)
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {quotaOverview?.needsAttention && quotaOverview.attentionReason && (
                <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>{quotaOverview.attentionReason}</span>
                </div>
              )}

              {keyBanner && (
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 ${
                    keyBanner.ok
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {keyBanner.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                  )}
                  <span>{keyBanner.text}</span>
                </div>
              )}

              {/* Primary Provider + Model Selection */}
              <form
                onSubmit={handleSave}
                className="space-y-3 rounded-xl border border-slate-800/90 bg-slate-900/50 p-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-200">
                      Story Engine Priority & Models
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Tries Primary first, then auto-rotates across every active key & provider
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <Save className="h-3 w-3" />
                    <span>{saving ? 'Saving...' : 'Save Models'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <label className="space-y-1">
                    <span className="text-slate-300">Primary AI</span>
                    <select
                      value={form.primary_llm ?? 'gemini'}
                      onChange={(e) => setForm({ ...form, primary_llm: e.target.value })}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                    >
                      <option value="gemini">Gemini (#1 Best Story — Multi-Key)</option>
                      <option value="groq">Groq (Fast Free Llama 3.3)</option>
                      <option value="openrouter">OpenRouter (:free Models)</option>
                      <option value="mistral">Mistral (Free Drama Backup)</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-300">Gemini Model</span>
                    <input
                      type="text"
                      value={form.gemini_model ?? 'gemini-2.5-flash'}
                      onChange={(e) => setForm({ ...form, gemini_model: e.target.value })}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-300">Groq Model</span>
                    <input
                      type="text"
                      value={form.groq_model ?? 'llama-3.3-70b-versatile'}
                      onChange={(e) => setForm({ ...form, groq_model: e.target.value })}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-300">OpenRouter Model</span>
                    <input
                      type="text"
                      value={
                        form.openrouter_model ?? 'meta-llama/llama-3.3-70b-instruct:free'
                      }
                      onChange={(e) => setForm({ ...form, openrouter_model: e.target.value })}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-300">Mistral Model</span>
                    <input
                      type="text"
                      value={form.mistral_model ?? 'mistral-small-latest'}
                      onChange={(e) => setForm({ ...form, mistral_model: e.target.value })}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                    />
                  </label>
                </div>
              </form>

              {/* Add Multiple Keys to Pool */}
              <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-slate-200">
                    <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
                    <span>Add Free API Key(s) — Paste 5+ Gemini Keys at Once!</span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {PROVIDER_META[newProvider].bestFor} &bull; {PROVIDER_META[newProvider].freeQuota}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <select
                    value={newProvider}
                    onChange={(e) => setNewProvider(e.target.value as LlmProvider)}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-100"
                  >
                    <option value="gemini">Google Gemini (Free, No Card)</option>
                    <option value="groq">Groq Cloud (Free, No Card)</option>
                    <option value="openrouter">OpenRouter (:free, No Card)</option>
                    <option value="mistral">Mistral (Free Experiment)</option>
                  </select>
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Label e.g. Gemini Gmail #2"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-100"
                  />
                  <input
                    type="number"
                    value={newDailyLimit}
                    onChange={(e) => setNewDailyLimit(e.target.value)}
                    placeholder="Daily req limit (optional)"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-100"
                  />
                </div>

                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    value={newKeysText}
                    onChange={(e) => setNewKeysText(e.target.value)}
                    placeholder={`Paste 1 or multiple ${PROVIDER_META[newProvider].name} keys (one per line for multi-key auto-rotation)...`}
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-[11px] text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddKeys()}
                    disabled={addingKeys || !newKeysText.trim()}
                    className="flex shrink-0 items-center gap-1.5 self-stretch rounded-lg bg-emerald-600 px-4 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{addingKeys ? 'Adding...' : 'Add to Pool'}</span>
                  </button>
                </div>
              </div>

              {/* Active Pool Key Cards */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-200">
                    Configured Keys & Live Quota Monitor
                  </h3>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[11px] text-slate-400">
                      1 full episode ≈ 3 AI calls &bull; Auto-resets daily
                    </span>
                    {aiKeys.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleCopyAllKeys()}
                        title="Copy all saved API keys for your local PC"
                        className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                      >
                        {copiedAll ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3 text-indigo-300" />
                        )}
                        <span>{copiedAll ? 'Copied All' : 'Copy All Keys'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {aiKeys.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center text-slate-400">
                    No AI keys in pool yet. Paste your free Gemini, Groq, or OpenRouter keys above!
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {aiKeys.map((k) => {
                      const badge = KEY_STATUS_BADGE[k.status];
                      const isCurrentActive = quotaOverview?.activeKeyId === k.id;
                      const isSwapping = swapKeyId === k.id;
                      const isBusy = busyKeyId === k.id;
                      const barColor =
                        k.status === 'quota_exhausted' || k.status === 'invalid'
                          ? 'bg-rose-500'
                          : k.usage_pct >= 80 || k.status === 'warning'
                            ? 'bg-amber-400'
                            : 'bg-emerald-400';

                      return (
                        <div
                          key={k.id}
                          className={`space-y-2 rounded-xl border p-3.5 ${
                            isCurrentActive
                              ? 'border-indigo-500/50 bg-slate-900/90'
                              : 'border-slate-800 bg-slate-900/75'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-300">
                                {k.provider}
                              </span>
                              <span className="font-semibold text-slate-100">{k.label}</span>
                              <code className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-400">
                                {k.key_masked}
                              </code>
                              {isCurrentActive && (
                                <span className="rounded-md border border-indigo-400/40 bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold text-indigo-200">
                                  ACTIVE NOW
                                </span>
                              )}
                              <span
                                className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleCopySingleKey(k.id)}
                                disabled={isBusy}
                                title="Copy full API key to clipboard"
                                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                              >
                                {copiedKeyId === k.id ? (
                                  <Check className="h-3 w-3 text-emerald-400" />
                                ) : (
                                  <Copy className="h-3 w-3 text-indigo-300" />
                                )}
                                <span>{copiedKeyId === k.id ? 'Copied' : 'Copy'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleRevealKey(k.id)}
                                disabled={isBusy}
                                title={revealedKeys[k.id] ? 'Hide API key' : 'Show API key'}
                                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                              >
                                {revealedKeys[k.id] ? (
                                  <EyeOff className="h-3 w-3" />
                                ) : (
                                  <Eye className="h-3 w-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSwapKeyId(isSwapping ? null : k.id);
                                  setSwapKeyInput('');
                                }}
                                disabled={isBusy}
                                title="Hot-swap with a new API key & reset quota"
                                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                              >
                                <ArrowLeftRight className="h-3 w-3 text-amber-300" />
                                <span>Swap Key</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleTestKey(k.id)}
                                disabled={isBusy}
                                title="Send quick live test request"
                                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                              >
                                <Zap className="h-3 w-3 text-sky-300" />
                                <span>{isBusy ? '...' : 'Test'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleResetKey(k.id)}
                                disabled={isBusy}
                                title="Reset today's usage counter"
                                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                              >
                                <RotateCcw className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteKey(k.id)}
                                disabled={isBusy}
                                title="Remove key from pool"
                                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-rose-300 hover:bg-slate-700"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>

                          {revealedKeys[k.id] && (
                            <div className="flex items-center gap-2 rounded-lg border border-indigo-500/30 bg-slate-950/90 px-2.5 py-1.5">
                              <input
                                type="text"
                                readOnly
                                value={revealedKeys[k.id]}
                                onFocus={(e) => e.target.select()}
                                className="flex-1 bg-transparent font-mono text-[11px] text-indigo-200 focus:outline-none"
                              />
                              <span className="text-[10px] text-slate-400">Click to select</span>
                            </div>
                          )}

                          {/* Usage bar & exact numbers */}
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-400">
                              <span className="tabular-nums">
                                Used today:{' '}
                                <strong className="text-slate-200">
                                  {k.requests_today} / {k.daily_limit_est}
                                </strong>{' '}
                                calls ({k.usage_pct}%) &bull;{' '}
                                {(k.tokens_today / 1000).toFixed(1)}k tokens
                              </span>
                              <span className="tabular-nums font-medium text-slate-200">
                                Left: {k.remaining_requests} calls (~{k.episodes_remaining_est}{' '}
                                episodes)
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
                              <div
                                className={`h-full transition-all ${barColor}`}
                                style={{ width: `${Math.min(100, k.usage_pct)}%` }}
                              />
                            </div>
                          </div>

                          {k.last_error && (
                            <div className="rounded-lg border border-rose-500/25 bg-rose-950/30 px-2.5 py-1.5 text-[11px] text-rose-200">
                              {k.last_error}
                            </div>
                          )}

                          {isSwapping && (
                            <div className="flex gap-2 pt-1">
                              <input
                                type="password"
                                value={swapKeyInput}
                                onChange={(e) => setSwapKeyInput(e.target.value)}
                                placeholder={`Paste fresh ${k.provider.toUpperCase()} API key...`}
                                className="flex-1 rounded-lg border border-indigo-500/50 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-100"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSwapKeySave(k.id)}
                                disabled={isBusy || !swapKeyInput.trim()}
                                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
                              >
                                Replace & Reset
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-300">TTS Provider</span>
                  <select
                    value={form.tts_provider ?? 'edge-tts'}
                    onChange={(e) => setForm({ ...form, tts_provider: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  >
                    <option value="edge-tts">Edge-TTS (Free Local Default)</option>
                    <option value="kokoro">Kokoro (Local Endpoint)</option>
                    <option value="elevenlabs">ElevenLabs API</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-300">Kokoro Endpoint</span>
                  <input
                    type="text"
                    value={form.kokoro_endpoint ?? 'http://localhost:8880'}
                    onChange={(e) => setForm({ ...form, kokoro_endpoint: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-300">
                    YouTube Client ID {settings?.has_youtube_client ? '(configured)' : ''}
                  </span>
                  <input
                    type="text"
                    placeholder="Google Cloud OAuth Client ID"
                    onChange={(e) => setForm({ ...form, youtube_client_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-300">YouTube Client Secret</span>
                  <input
                    type="password"
                    placeholder="Google Cloud OAuth Secret"
                    onChange={(e) => setForm({ ...form, youtube_client_secret: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="block space-y-1">
                  <span className="text-slate-300">YouTube OAuth2 Redirect URI</span>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.youtube_redirect_uri ?? currentCallbackUrl}
                      onChange={(e) => setForm({ ...form, youtube_redirect_uri: e.target.value })}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, youtube_redirect_uri: currentCallbackUrl })
                      }
                      className="shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                    >
                      Use Current
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const uri = form.youtube_redirect_uri || currentCallbackUrl;
                        void navigator.clipboard?.writeText(uri);
                        setCopiedUri(true);
                        setTimeout(() => setCopiedUri(false), 1800);
                      }}
                      title="Copy Redirect URI for Google Cloud Console"
                      className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                    >
                      {copiedUri ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedUri ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </label>
                <p className="text-[11px] text-slate-400">
                  Add this exact URL under Google Cloud &rarr; Authorised redirect URIs:{' '}
                  <code className="text-indigo-300">{currentCallbackUrl}</code>
                </p>
              </div>

              {/* Live YouTube OAuth2 Connection Box */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-200">YouTube OAuth2 Account</div>
                    <div className="text-[11px] text-slate-400">
                      {ytStatus?.valid
                        ? `Connected${ytStatus.channelTitle ? ` as ${ytStatus.channelTitle}` : ''}${ytStatus.accountEmail ? ` (${ytStatus.accountEmail})` : ''}`
                        : ytStatus?.error
                          ? `Token error: ${ytStatus.error}`
                          : ytStatus?.configured
                            ? 'Save Client ID & Secret, then connect your Google account'
                            : 'Add YOUTUBE_CLIENT_ID & SECRET above first'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onYouTubeLogin}
                      disabled={!settings?.has_youtube_client || checkingYt}
                      className="flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-rose-500 disabled:opacity-40"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>{ytStatus?.connected ? 'Reconnect' : 'Connect YouTube'}</span>
                    </button>
                    {ytStatus?.connected && (
                      <>
                        <button
                          type="button"
                          onClick={handleVerifyYt}
                          disabled={checkingYt}
                          title="Verify & refresh OAuth2 token"
                          className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${checkingYt ? 'animate-spin' : ''}`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={handleDisconnectYt}
                          disabled={checkingYt}
                          title="Disconnect YouTube account"
                          className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-rose-300 hover:bg-slate-700"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-300">
                    Telegram Bot Token {settings?.has_telegram_token ? '(configured)' : ''}
                  </span>
                  <input
                    type="password"
                    placeholder="BotFather token"
                    onChange={(e) => setForm({ ...form, telegram_bot_token: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-300">Telegram Chat ID</span>
                  <input
                    type="text"
                    value={form.telegram_chat_id ?? ''}
                    onChange={(e) => setForm({ ...form, telegram_chat_id: e.target.value })}
                    placeholder="e.g. 123456789 (send /start to bot)"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3 border-t border-slate-800 pt-3">
                <label className="space-y-1">
                  <span className="text-slate-300">US Peak Hours (EST)</span>
                  <input
                    type="text"
                    value={form.youtube_peak_hours_est ?? '11:30,15:30,18:30,20:30'}
                    placeholder="11:30,15:30,18:30,20:30"
                    onChange={(e) => setForm({ ...form, youtube_peak_hours_est: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300">Hit Views (&ge;)</span>
                  <input
                    type="number"
                    value={form.analytics_hit_views ?? '10000'}
                    onChange={(e) => setForm({ ...form, analytics_hit_views: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300">Hit Retention % (&ge;)</span>
                  <input
                    type="number"
                    value={form.analytics_hit_retention_pct ?? '70'}
                    onChange={(e) =>
                      setForm({ ...form, analytics_hit_retention_pct: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300">Flop Views (&le;)</span>
                  <input
                    type="number"
                    value={form.analytics_flop_views ?? '1000'}
                    onChange={(e) => setForm({ ...form, analytics_flop_views: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300">Flop Retention % (&le;)</span>
                  <input
                    type="number"
                    value={form.analytics_flop_retention_pct ?? '45'}
                    onChange={(e) =>
                      setForm({ ...form, analytics_flop_retention_pct: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-300">Analytics Age (hrs)</span>
                  <input
                    type="number"
                    value={form.analytics_min_age_hours ?? '48'}
                    onChange={(e) => setForm({ ...form, analytics_min_age_hours: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Settings'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
