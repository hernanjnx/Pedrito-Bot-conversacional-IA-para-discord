import { retry } from '../utils/retry';
import { env } from '../env';

export async function sttGroq(wavBuffer: Buffer, langHint?: 'es' | 'ar' | 'en'): Promise<string> {
  if (!env.GROQ_API_KEY) {
    // Mock: pretend we transcribed something
    return '[mock] no GROQ_API_KEY set';
  }

  const form = new FormData();
  const blob = new Blob([new Uint8Array(wavBuffer)], { type: 'audio/wav' });
  form.append('file', blob, 'audio.wav');
  form.append('model', 'whisper-large-v3-turbo');
  if (langHint) form.append('language', langHint);
  form.append('response_format', 'text');

  const url = 'https://api.groq.com/openai/v1/audio/transcriptions';

  try {
    const text = await retry(async () => {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
          Accept: 'text/plain, */*',
        },
        // add a conservative timeout to avoid hanging connections
        signal: (AbortSignal as any)?.timeout?.(20000),
        body: form as any,
      });
      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Groq STT failed ${res.status}: ${body}`);
      }
      return res.text();
    });
    return text;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // If Groq is having a server-side issue, gracefully skip this turn
    if (/Groq STT failed\s+5\d{2}/.test(msg) || /ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg)) {
      console.warn('[stt] transient Groq error; skipping turn:', msg);
      return '';
    }
    // Propagate non-transient errors (e.g., auth problems)
    throw err;
  }
}
