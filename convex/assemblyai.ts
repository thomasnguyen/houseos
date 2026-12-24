// AssemblyAI: speech to text for Ask. This makes a token for one short session, and the browser streams the microphone straight to AssemblyAI
// with it. The token opens speech to text only and must be used within a minute, and its session ends by itself after a minute, so our key
// never leaves the server. voice.ts calls this, after the rate limits.
import { env } from './_generated/server';
import { logTrouble, post } from './utils/partner';

const RATE = 16_000, OPEN_WITHIN = 60, LASTS = 60; // samples a second; seconds
const LISTEN = `wss://streaming.assemblyai.com/v3/ws?sample_rate=${RATE}&speech_model=assemblyai-stt-3-7-realtime-agent`;
const shut = { enabled: false }, ONLY_SPEECH_TO_TEXT = { tts: shut, speech_to_speech: shut, llm_gateway: shut, sync: shut, dictation: shut };

// null: it didn't work, and the log says in one word why.
export async function speechToken(key: string) {
  try {
    const ask = { product: 'streaming', expires_in_seconds: OPEN_WITHIN, max_session_duration_seconds: LASTS, access: ONLY_SPEECH_TO_TEXT };
    const { token } = await post(`${env.ASSEMBLYAI_BASE_URL || 'https://token.assemblyai.com'}/v1/token`, key, ask, 10_000); // the key alone, no "Bearer"
    return typeof token === 'string' && token ? { token, url: LISTEN, sampleRate: RATE, expiresIn: OPEN_WITHIN, seconds: LASTS } : null;
  } catch (e) { logTrouble('assemblyai', e); return null; }
}
