// AssemblyAI: speech to text for Ask. This makes a token for one short session, and the browser streams the microphone straight to AssemblyAI
// with it. The token opens speech to text only and must be used within a minute, and its session ends by itself after a minute, so our key
// never leaves the server. voice.ts calls this, after the rate limits.
import { env, type ActionCtx } from './_generated/server';
import { logTrouble, post } from './utils/partner';
import { report } from './utils/report';

const SAMPLE_RATE = 16_000; // samples a second
const OPEN_WITHIN = 60; // seconds
const LASTS = 60; // seconds
const LISTEN =
  'wss://streaming.assemblyai.com/v3/ws' +
  `?sample_rate=${SAMPLE_RATE}&speech_model=assemblyai-stt-3-7-realtime-agent`;

const off = { enabled: false };
const ONLY_SPEECH_TO_TEXT = { tts: off, speech_to_speech: off, llm_gateway: off, sync: off, dictation: off };

export type SpeechToken = {
  token: string;
  url: string;
  sampleRate: number;
  expiresIn: number;
  seconds: number;
};

// null: it didn't work, and the log says in one word why
export async function speechToken(ctx: ActionCtx, key: string): Promise<SpeechToken | null> {
  const host = env.ASSEMBLYAI_BASE_URL || 'https://token.assemblyai.com';
  const request = {
    product: 'streaming',
    expires_in_seconds: OPEN_WITHIN,
    max_session_duration_seconds: LASTS,
    access: ONLY_SPEECH_TO_TEXT,
  };
  try {
    const { token } = await post(`${host}/v1/token`, key, request, 10_000); // the key alone, no "Bearer"
    if (typeof token !== 'string' || !token) return null;
    return { token, url: LISTEN, sampleRate: SAMPLE_RATE, expiresIn: OPEN_WITHIN, seconds: LASTS };
  } catch (e) {
    logTrouble('assemblyai', e);
    await report(ctx, 'assemblyai', e);
    return null;
  }
}
