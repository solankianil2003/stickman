import fs from 'node:fs';
import path from 'node:path';
import type { LlmProvider, StudioSettings } from '@stickman/shared';
import {
  getCandidateKeysForCall,
  getCandidateKeysForProvider,
  getInternalApiKeyById,
  listApiKeys,
  recordKeyFailure,
  recordKeySuccess,
} from './apiKeyPoolService.js';
import { logger } from './logger.js';
import { getStudioSettings } from './settingsStore.js';

interface JsonLlmParams {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  nodeId?: string;
  episodeId?: string | null;
}

class LlmProviderHttpError extends Error {
  status: number;
  retryAfterSec?: number;
  constructor(message: string, status: number, retryAfterSec?: number) {
    super(message);
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

interface ProviderCallResult {
  data: unknown;
  tokensUsed: number;
  usedModel?: string;
  headerRemaining?: number;
  headerLimit?: number;
}

const GEMINI_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
];

const GROQ_FALLBACK_MODELS = ['llama-3.1-8b-instant', 'openai/gpt-oss-20b'];

function parseRetryAfter(headers: Headers): number | undefined {
  const raw = headers.get('retry-after');
  if (!raw) return undefined;
  const num = Number(raw);
  if (Number.isFinite(num) && num > 0) return Math.ceil(num);
  return undefined;
}

function parseOptionalInt(val: string | null): number | undefined {
  if (!val) return undefined;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('LLM did not return valid JSON.');
  }
}

export function resolveModelForProvider(
  provider: LlmProvider,
  settings: StudioSettings,
  modelOverride?: string | null
): string {
  if (modelOverride && modelOverride.trim().length > 0) {
    return modelOverride.trim();
  }
  switch (provider) {
    case 'gemini':
      return settings.gemini_model;
    case 'groq':
      return settings.groq_model;
    case 'mistral':
      return settings.mistral_model;
    case 'openrouter':
      return settings.openrouter_model;
  }
}

async function callGeminiJson(
  params: JsonLlmParams,
  apiKey: string,
  model: string
): Promise<ProviderCallResult> {
  const candidateModels = Array.from(new Set([model, ...GEMINI_FALLBACK_MODELS]));
  let lastStatus = 0;
  let lastBody = 'No response';
  let lastRetryAfter: number | undefined;

  for (const candidateModel of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      candidateModel
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const payload = JSON.stringify({
      systemInstruction: {
        parts: [{ text: params.systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: params.userPrompt }],
        },
      ],
      generationConfig: {
        temperature: params.temperature ?? 0.7,
        responseMimeType: 'application/json',
      },
    });

    let res: Response | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      if (res.ok || res.status !== 503) {
        break;
      }
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }

    if (res && res.ok) {
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: {
          totalTokenCount?: number;
          promptTokenCount?: number;
          candidatesTokenCount?: number;
        };
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        throw new Error('Gemini returned empty response text.');
      }

      const tokensUsed =
        json.usageMetadata?.totalTokenCount ??
        (json.usageMetadata?.promptTokenCount || 0) + (json.usageMetadata?.candidatesTokenCount || 0);

      return {
        data: extractJsonObject(text),
        tokensUsed,
        usedModel: candidateModel,
      };
    }

    lastStatus = res?.status ?? 0;
    lastBody = res ? await res.text() : 'No response';
    lastRetryAfter = res ? parseRetryAfter(res.headers) : undefined;

    // Only retry another Gemini model on 404 (deprecated/unavailable model) or 503 (model overload)
    if (lastStatus !== 404 && lastStatus !== 503) {
      break;
    }
  }

  throw new LlmProviderHttpError(
    `Gemini API ${lastStatus}: ${lastBody.slice(0, 240)}`,
    lastStatus,
    lastRetryAfter
  );
}

const OPENAI_COMPAT_ENDPOINTS: Record<Exclude<LlmProvider, 'gemini'>, string> = {
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  mistral: 'https://api.mistral.ai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
};

async function callOpenAiCompatJson(
  provider: Exclude<LlmProvider, 'gemini'>,
  params: JsonLlmParams,
  apiKey: string,
  model: string,
  includeJsonFormat = true
): Promise<ProviderCallResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = 'http://localhost:3000';
    headers['X-Title'] = 'Stickman Story Studio';
  }

  const candidateModels =
    provider === 'groq' ? Array.from(new Set([model, ...GROQ_FALLBACK_MODELS])) : [model];

  let lastStatus = 0;
  let lastBody = 'No response';
  let lastRetryAfter: number | undefined;

  for (const candidateModel of candidateModels) {
    const bodyObj: Record<string, unknown> = {
      model: candidateModel,
      temperature: params.temperature ?? 0.7,
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userPrompt },
      ],
    };
    if (includeJsonFormat) {
      bodyObj.response_format = { type: 'json_object' };
    }

    const res = await fetch(OPENAI_COMPAT_ENDPOINTS[provider], {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyObj),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
      };
      const text = json.choices?.[0]?.message?.content;
      if (!text) {
        throw new Error(`${provider.toUpperCase()} returned empty response text.`);
      }

      const tokensUsed =
        json.usage?.total_tokens ??
        (json.usage?.prompt_tokens || 0) + (json.usage?.completion_tokens || 0);

      return {
        data: extractJsonObject(text),
        tokensUsed,
        usedModel: candidateModel,
        headerRemaining: parseOptionalInt(res.headers.get('x-ratelimit-remaining-requests')),
        headerLimit: parseOptionalInt(res.headers.get('x-ratelimit-limit-requests')),
      };
    }

    lastStatus = res.status;
    lastBody = await res.text();
    lastRetryAfter = parseRetryAfter(res.headers);

    if (
      provider === 'openrouter' &&
      includeJsonFormat &&
      lastStatus === 400 &&
      /response_format|json_object/i.test(lastBody)
    ) {
      return callOpenAiCompatJson(provider, params, apiKey, candidateModel, false);
    }
    if (lastStatus !== 404) {
      break;
    }
  }

  throw new LlmProviderHttpError(
    `${provider.toUpperCase()} API ${lastStatus}: ${lastBody.slice(0, 240)}`,
    lastStatus,
    lastRetryAfter
  );
}

async function invokeSingleKey(
  provider: LlmProvider,
  params: JsonLlmParams,
  apiKey: string,
  model: string
): Promise<ProviderCallResult> {
  if (provider === 'gemini') {
    return callGeminiJson(params, apiKey, model);
  }
  return callOpenAiCompatJson(provider, params, apiKey, model);
}

export async function callJsonLlm<T = Record<string, unknown>>(params: JsonLlmParams): Promise<{
  data: T;
  provider: LlmProvider;
  model: string;
  keyLabel: string;
}> {
  const settings = getStudioSettings();
  const candidates = getCandidateKeysForCall(settings.primary_llm);
  const allKeys = listApiKeys();

  if (allKeys.length === 0) {
    throw new Error(
      'No AI API keys configured. Open AI Pool / Swap AI Key to paste your free Gemini, Groq, or OpenRouter keys.'
    );
  }

  if (candidates.length === 0) {
    const summary = allKeys
      .map((k) => `${k.label} (${k.status.replace('_', ' ')})`)
      .join(', ');
    throw new Error(
      `All configured AI keys are exhausted, in cooldown, or invalid [${summary}]. Open Settings → AI Story Keys & Quota to swap/add a fresh key.`
    );
  }

  const errors: string[] = [];

  for (const keyRow of candidates) {
    const model = resolveModelForProvider(keyRow.provider, settings, keyRow.model_override);
    try {
      const result = await invokeSingleKey(keyRow.provider, params, keyRow.api_key, model);
      recordKeySuccess(
        keyRow.id,
        result.tokensUsed,
        result.headerRemaining,
        result.headerLimit
      );
      return {
        data: result.data as T,
        provider: keyRow.provider,
        model: result.usedModel || model,
        keyLabel: keyRow.label,
      };
    } catch (err) {
      const msg = (err as Error).message;
      const status = err instanceof LlmProviderHttpError ? err.status : 0;
      const retryAfterSec = err instanceof LlmProviderHttpError ? err.retryAfterSec : undefined;
      const nextStatus = recordKeyFailure(keyRow.id, status, msg, retryAfterSec);
      errors.push(`${keyRow.label}: ${msg}`);
      logger.log(
        params.nodeId || 'system',
        `${keyRow.label} (${keyRow.provider}/${model}) failed [${nextStatus}] — auto-rotating to next key: ${msg}`,
        'warn',
        params.episodeId ?? null,
        null,
        { refresh: true }
      );
    }
  }

  throw new Error(
    `All available AI keys failed (${errors.join(' | ')}). Swap or add a fresh key in AI Quota Manager.`
  );
}

export async function testApiKeyInPool(keyId: string): Promise<{
  ok: boolean;
  provider: LlmProvider;
  model: string;
  tokensUsed: number;
  message: string;
}> {
  const row = getInternalApiKeyById(keyId);
  if (!row) {
    throw new Error('API key slot not found.');
  }
  const settings = getStudioSettings();
  const model = resolveModelForProvider(row.provider, settings, row.model_override);

  try {
    const result = await invokeSingleKey(
      row.provider,
      {
        systemPrompt: 'Respond with valid JSON only: {"ok": true, "ready": true}',
        userPrompt: 'Ping check. Reply with {"ok": true, "ready": true}.',
        temperature: 0.1,
      },
      row.api_key,
      model
    );
    recordKeySuccess(row.id, result.tokensUsed, result.headerRemaining, result.headerLimit);
    return {
      ok: true,
      provider: row.provider,
      model,
      tokensUsed: result.tokensUsed,
      message: `${row.label} verified (${model}) — ready for stories!`,
    };
  } catch (err) {
    const msg = (err as Error).message;
    const status = err instanceof LlmProviderHttpError ? err.status : 0;
    const retryAfterSec = err instanceof LlmProviderHttpError ? err.retryAfterSec : undefined;
    recordKeyFailure(row.id, status, msg, retryAfterSec);
    return {
      ok: false,
      provider: row.provider,
      model,
      tokensUsed: 0,
      message: msg,
    };
  }
}

export async function callGeminiVisionJson<T = Record<string, unknown>>(params: {
  prompt: string;
  imagePath?: string;
  imagePaths?: string[];
}): Promise<{ data: T; model: string }> {
  const settings = getStudioSettings();
  const candidates = getCandidateKeysForProvider('gemini');
  if (candidates.length === 0) {
    throw new Error('Active GEMINI_API_KEY is required for Gemini Vision QA check.');
  }

  const pathsToRead = (
    params.imagePaths && params.imagePaths.length > 0
      ? params.imagePaths
      : params.imagePath
        ? [params.imagePath]
        : []
  ).filter((p) => Boolean(p && fs.existsSync(p)));

  if (pathsToRead.length === 0) {
    throw new Error('No image files provided for Gemini Vision QA check.');
  }

  const imageParts = pathsToRead.map((imgPath) => {
    const bytes = fs.readFileSync(imgPath);
    const ext = path.extname(imgPath).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : 'image/jpeg';
    return {
      inlineData: {
        mimeType,
        data: bytes.toString('base64'),
      },
    };
  });

  const errors: string[] = [];
  for (const keyRow of candidates) {
    const model = resolveModelForProvider('gemini', settings, keyRow.model_override);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(keyRow.api_key)}`;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'aistudio-build',
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: params.prompt }, ...imageParts],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        throw new LlmProviderHttpError(
          `Gemini Vision API ${res.status}: ${body.slice(0, 240)}`,
          res.status,
          parseRetryAfter(res.headers)
        );
      }

      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { totalTokenCount?: number };
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        throw new Error('Gemini Vision returned empty text.');
      }

      recordKeySuccess(keyRow.id, json.usageMetadata?.totalTokenCount ?? 0);
      return { data: extractJsonObject(text) as T, model };
    } catch (err) {
      const msg = (err as Error).message;
      const status = err instanceof LlmProviderHttpError ? err.status : 0;
      const retryAfterSec = err instanceof LlmProviderHttpError ? err.retryAfterSec : undefined;
      recordKeyFailure(keyRow.id, status, msg, retryAfterSec);
      errors.push(`${keyRow.label}: ${msg}`);
    }
  }

  throw new Error(`All Gemini Vision keys failed (${errors.join(' | ')})`);
}
