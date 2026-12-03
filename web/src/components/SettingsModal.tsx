import React, { useEffect, useState } from 'react';
import { X, Save, ExternalLink, RefreshCw, LogOut } from 'lucide-react';
import type { StudioSettings, YouTubeAuthStatus } from '@stickman/shared';
import { api } from '../api/client';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  onYouTubeLogin: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  onSaved,
  onYouTubeLogin,
}) => {
  const [settings, setSettings] = useState<StudioSettings | null>(null);
  const [ytStatus, setYtStatus] = useState<YouTubeAuthStatus | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [checkingYt, setCheckingYt] = useState(false);

  const loadAll = async () => {
    const [{ settings: s }, yt] = await Promise.all([
      api.getSettings(),
      api.getYouTubeAuthStatus(false),
    ]);
    setSettings(s);
    setYtStatus(yt);
    setForm({
      primary_llm: s.primary_llm,
      gemini_model: s.gemini_model,
      groq_model: s.groq_model,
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
    void loadAll();
  }, [open]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.saveSettings(form);
      await loadAll();
      onSaved();
      onClose();
    } finally {
      setSaving(false);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-800 bg-[#0d1322] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Studio Integrations & Models</h2>
            <p className="text-[11px] text-slate-400">
              Stored locally in SQLite (.env values used as fallback)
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

        <form onSubmit={handleSave} className="space-y-4 p-5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-300">Primary LLM</span>
              <select
                value={form.primary_llm ?? 'gemini'}
                onChange={(e) => setForm({ ...form, primary_llm: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
              >
                <option value="gemini">Gemini API</option>
                <option value="groq">Groq API</option>
              </select>
            </label>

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
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-300">
                Gemini API Key {settings?.has_gemini_key ? '(configured)' : ''}
              </span>
              <input
                type="password"
                placeholder="Leave blank to keep existing"
                onChange={(e) => setForm({ ...form, gemini_api_key: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-300">
                Groq API Key {settings?.has_groq_key ? '(configured)' : ''}
              </span>
              <input
                type="password"
                placeholder="Leave blank to keep existing"
                onChange={(e) => setForm({ ...form, groq_api_key: e.target.value })}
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

          <label className="block space-y-1">
            <span className="text-slate-300">YouTube OAuth2 Redirect URI</span>
            <input
              type="text"
              value={form.youtube_redirect_uri ?? 'http://localhost:3001/auth/youtube/callback'}
              onChange={(e) => setForm({ ...form, youtube_redirect_uri: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
            />
          </label>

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
                      <RefreshCw className={`h-3.5 w-3.5 ${checkingYt ? 'animate-spin' : ''}`} />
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
                value={form.youtube_peak_hours_est ?? '12:00,18:00'}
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
                onChange={(e) => setForm({ ...form, analytics_hit_retention_pct: e.target.value })}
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
                onChange={(e) => setForm({ ...form, analytics_flop_retention_pct: e.target.value })}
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
      </div>
    </div>
  );
};
