import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(rootDir, '.env') });

const dataDir = process.env.DATA_DIR
  ? path.resolve(rootDir, process.env.DATA_DIR)
  : path.join(rootDir, 'data');

const sqlitePath = process.env.SQLITE_PATH
  ? path.resolve(rootDir, process.env.SQLITE_PATH)
  : path.join(dataDir, 'studio.db');

export const config = {
  rootDir,
  port: Number(process.env.PORT || 3001),
  webOrigin: process.env.WEB_ORIGIN || 'http://localhost:5173',
  dataDir,
  sqlitePath,
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
  primaryLlm: (process.env.PRIMARY_LLM === 'groq' ? 'groq' : 'gemini') as 'gemini' | 'groq',
  youtubeClientId: process.env.YOUTUBE_CLIENT_ID || '',
  youtubeClientSecret: process.env.YOUTUBE_CLIENT_SECRET || '',
  youtubeRedirectUri:
    process.env.YOUTUBE_REDIRECT_URI || 'http://localhost:3001/auth/youtube/callback',
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
  telegramChatId: process.env.TELEGRAM_CHAT_ID || '',
  ttsProvider: (process.env.TTS_PROVIDER || 'edge-tts') as 'edge-tts' | 'elevenlabs' | 'kokoro',
  elevenlabsApiKey: process.env.ELEVENLABS_API_KEY || '',
  kokoroEndpoint: process.env.KOKORO_ENDPOINT || 'http://localhost:8880',
};
