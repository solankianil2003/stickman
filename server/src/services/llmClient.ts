import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { logger } from './logger.js';
import { getEffectiveSecret, getStudioSettings } from './settingsStore.js';

interface JsonLlmParams {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  nodeId?: string;
  episodeId?: string | null;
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

async function callGeminiJson(params: JsonLlmParams, apiKey: string, model: string): Promise<unknown> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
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
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    });
    if (res.ok || (res.status !== 503 && res.status !== 429)) {
      break;
    }
    await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
  }

  if (!res || !res.ok) {
    const body = res ? await res.text() : 'No response';
    throw new Error(`Gemini API ${res?.status ?? 0}: ${body.slice(0, 240)}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini returned empty response text.');
  }
  return extractJsonObject(text);
}

async function callGroqJson(params: JsonLlmParams, apiKey: string, model: string): Promise<unknown> {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: params.temperature ?? 0.7,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Groq API ${res.status}: ${body.slice(0, 240)}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = json.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('Groq returned empty response text.');
  }
  return extractJsonObject(text);
}

export async function callJsonLlm<T = Record<string, unknown>>(params: JsonLlmParams): Promise<{
  data: T;
  provider: 'gemini' | 'groq';
  model: string;
}> {
  const settings = getStudioSettings();
  const geminiKey = getEffectiveSecret('gemini_api_key', config.geminiApiKey);
  const groqKey = getEffectiveSecret('groq_api_key', config.groqApiKey);

  const order: Array<'gemini' | 'groq'> =
    settings.primary_llm === 'groq' ? ['groq', 'gemini'] : ['gemini', 'groq'];

  const errors: string[] = [];

  for (const provider of order) {
    if (provider === 'gemini' && geminiKey) {
      try {
        const data = (await callGeminiJson(params, geminiKey, settings.gemini_model)) as T;
        return { data, provider: 'gemini', model: settings.gemini_model };
      } catch (err) {
        const msg = (err as Error).message;
        errors.push(`gemini: ${msg}`);
        logger.log(
          params.nodeId || 'system',
          `Gemini call failed, trying fallback if configured: ${msg}`,
          'warn',
          params.episodeId ?? null
        );
      }
    }

    if (provider === 'groq' && groqKey) {
      try {
        const data = (await callGroqJson(params, groqKey, settings.groq_model)) as T;
        return { data, provider: 'groq', model: settings.groq_model };
      } catch (err) {
        const msg = (err as Error).message;
        errors.push(`groq: ${msg}`);
        logger.log(
          params.nodeId || 'system',
          `Groq call failed: ${msg}`,
          'warn',
          params.episodeId ?? null
        );
      }
    }
  }

  if (errors.length === 0) {
    throw new Error('No GEMINI_API_KEY or GROQ_API_KEY configured in .env or Studio Settings.');
  }
  throw new Error(`All configured LLM providers failed (${errors.join(' | ')})`);
}

export async function callGeminiVisionJson<T = Record<string, unknown>>(params: {
  prompt: string;
  imagePath: string;
}): Promise<{ data: T; model: string }> {
  const settings = getStudioSettings();
  const geminiKey = getEffectiveSecret('gemini_api_key', config.geminiApiKey);
  if (!geminiKey) {
    throw new Error('GEMINI_API_KEY is required for Gemini Vision QA check.');
  }

  const bytes = fs.readFileSync(params.imagePath);
  const ext = path.extname(params.imagePath).toLowerCase();
  const mimeType = ext === '.png' ? 'image/png' : 'image/jpeg';

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    settings.gemini_model
  )}:generateContent?key=${encodeURIComponent(geminiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: params.prompt },
            {
              inlineData: {
                mimeType,
                data: bytes.toString('base64'),
              },
            },
          ],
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
    throw new Error(`Gemini Vision API ${res.status}: ${body.slice(0, 240)}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini Vision returned empty text.');
  }

  return { data: extractJsonObject(text) as T, model: settings.gemini_model };
}
