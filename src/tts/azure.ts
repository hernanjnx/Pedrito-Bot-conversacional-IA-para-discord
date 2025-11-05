import { env } from '../env';
import * as sdk from 'microsoft-cognitiveservices-speech-sdk';
import { PassThrough } from 'node:stream';
import { StreamType } from '@discordjs/voice';
import { getTtsPrefs } from './prefs';

function deriveRegionFromEndpoint(endpoint?: string | null): string | null {
  if (!endpoint) return null;
  try {
    const u = new URL(endpoint);
    const host = u.host; // e.g., brazilsouth.api.cognitive.microsoft.com
    const region = host.split('.')[0];
    return region || null;
  } catch {
    return null;
  }
}

export async function ttsAzure(guildId: string, text: string): Promise<Buffer> {
  const region = env.AZURE_TTS_REGION || deriveRegionFromEndpoint(env.AZURE_TTS_ENDPOINT);
  if (!env.AZURE_TTS_KEY || !region) {
    // Fallback beep when not configured
    return generateBeepWav(0.6);
  }

  // Use subscription + region (more reliable than fromEndpoint for general cognitive endpoints)
  const speechConfig = sdk.SpeechConfig.fromSubscription(env.AZURE_TTS_KEY, region);

  // WAV 48kHz 16-bit stereo to match Discord resource format
  speechConfig.speechSynthesisOutputFormat = sdk.SpeechSynthesisOutputFormat.Riff48Khz16BitMonoPcm;
  const prefs = await getTtsPrefs(guildId);
  const voiceName = (prefs?.voice) || env.AZURE_TTS_VOICE || 'es-ES-LorenzoNeural';
  const languageFromVoice = (() => { const m = voiceName.match(/^[a-z]{2,3}-[A-Z]{2,3}/); return m ? m[0] : undefined; })();
  const language = (prefs?.language) || env.AZURE_TTS_LANGUAGE || languageFromVoice || 'es-ES';
  speechConfig.speechSynthesisLanguage = language;
  speechConfig.speechSynthesisVoiceName = voiceName;

  const synthesizer = new sdk.SpeechSynthesizer(speechConfig);
  const ssml = buildSSML(text, voiceName, language, prefs || undefined);

  try {
    console.log(`[tts] buffered synth start guild=${guildId} region=${region} voice=${voiceName} lang=${language} textChars=${text.length}`);
    const result = await speakSsmlAsync(synthesizer, ssml);
    const arr = Buffer.from(new Uint8Array(result.audioData));
    console.log(`[tts] buffered synth ok bytes=${arr.length}`);
    return arr;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[tts] buffered synth failed:', msg);
    return generateBeepWav(0.4);
  } finally {
    synthesizer.close();
  }
}

function speakSsmlAsync(synth: sdk.SpeechSynthesizer, ssml: string): Promise<sdk.SpeechSynthesisResult> {
  return new Promise((resolve, reject) => {
    synth.speakSsmlAsync(
      ssml,
      (result) => {
        if (result.reason === sdk.ResultReason.SynthesizingAudioCompleted) {
          resolve(result);
        } else {
          const details = sdk.CancellationDetails.fromResult(result);
          const errMsg = `Azure TTS incomplete: ${sdk.ResultReason[result.reason]} - ${details.reason}${details.errorDetails ? ' - ' + details.errorDetails : ''}`;
          console.error('[tts] cancellation:', errMsg);
          reject(new Error(errMsg));
        }
      },
      (err) => {
        const msg = (err as any)?.message ?? String(err);
        console.error('[tts] speakSsmlAsync error:', msg);
        reject(err);
      }
    );
  });
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Simple 48kHz 16-bit stereo sine beep WAV (fallback)
function generateBeepWav(seconds: number): Buffer {
  const sr = 48000;
  const samples = Math.floor(sr * seconds);
  const channels = 2;
  const bytesPerSample = 2;
  const data = Buffer.alloc(samples * channels * bytesPerSample);
  const freq = 440;
  for (let i = 0; i < samples; i++) {
    const t = i / sr;
    const amp = Math.sin(2 * Math.PI * freq * t) * 0.2;
    const s = Math.floor(Math.max(-1, Math.min(1, amp)) * 32767);
    data.writeInt16LE(s, i * channels * bytesPerSample);
    data.writeInt16LE(s, i * channels * bytesPerSample + 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sr, 24);
  header.writeUInt32LE(sr * channels * bytesPerSample, 28);
  header.writeUInt16LE(channels * bytesPerSample, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

function buildSSML(text: string, voice: string, xmlLang: string, prefs?: { rate?: string; pitch?: string; style?: string; styleDegree?: string; role?: string }): string {
  const rate = (prefs?.rate) || env.AZURE_TTS_RATE || '';
  const pitch = (prefs?.pitch) || env.AZURE_TTS_PITCH || '';
  const style = (prefs?.style) || env.AZURE_TTS_STYLE || '';
  const styleDegree = (prefs?.styleDegree) || env.AZURE_TTS_STYLEDEGREE || '';
  const role = (prefs?.role) || env.AZURE_TTS_ROLE || '';

  const prosodyOpen = rate || pitch ? `<prosody${rate ? ` rate=\"${rate}\"` : ''}${pitch ? ` pitch=\"${pitch}\"` : ''}>` : '';
  const prosodyClose = rate || pitch ? `</prosody>` : '';
  const msttsNs = 'xmlns:mstts="https://www.w3.org/2001/mstts"';
  const expressOpen = style || role
    ? `<mstts:express-as${style ? ` style=\"${style}\"` : ''}${styleDegree ? ` styledegree=\"${styleDegree}\"` : ''}${role ? ` role=\"${role}\"` : ''}>`
    : '';
  const expressClose = style || role ? `</mstts:express-as>` : '';

  return `<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<speak version=\"1.0\" xml:lang=\"${xmlLang}\" ${msttsNs}>\n  <voice name=\"${voice}\">\n    ${expressOpen}${prosodyOpen}${escapeXml(text)}${prosodyClose}${expressClose}\n  </voice>\n</speak>`;
}

// ---------- Low-latency streaming TTS (reusable synthesizer) ----------
type GuildSynth = {
  synthesizer: sdk.SpeechSynthesizer;
  setTarget: (target: PassThrough | null) => void;
  region: string;
  voiceName: string;
  language: string;
};

const synths = new Map<string, GuildSynth>();

function createStreamingSynth(region: string, voiceName: string, language: string) {
  const speechConfig = sdk.SpeechConfig.fromSubscription(env.AZURE_TTS_KEY!, region);
  speechConfig.speechSynthesisOutputFormat = sdk.SpeechSynthesisOutputFormat.Ogg48Khz16BitMonoOpus;
  speechConfig.speechSynthesisVoiceName = voiceName;
  speechConfig.speechSynthesisLanguage = language;

  const out = new PassThrough();
  const callback = new (class extends (sdk as any).PushAudioOutputStreamCallback {
    write(dataBuffer: ArrayBuffer) {
      out.write(Buffer.from(new Uint8Array(dataBuffer)));
    }
    close() {
      out.end();
    }
  })();

  const pushStream = (sdk.PushAudioOutputStream as any).create(callback) as sdk.PushAudioOutputStream;
  const audioConfig = sdk.AudioConfig.fromStreamOutput(pushStream);
  const synthesizer = new sdk.SpeechSynthesizer(speechConfig, audioConfig);
  return { synthesizer, out };
}

export async function ttsAzureStream(guildId: string, text: string): Promise<{ stream: PassThrough; inputType: StreamType }> {
  const region = env.AZURE_TTS_REGION || deriveRegionFromEndpoint(env.AZURE_TTS_ENDPOINT);
  if (!env.AZURE_TTS_KEY || !region) throw new Error('Azure TTS not configured');

  const prefs = await getTtsPrefs(guildId);
  const voiceName = (prefs?.voice) || env.AZURE_TTS_VOICE || 'es-ES-LorenzoNeural';
  const languageFromVoice = (() => { const m = voiceName.match(/^[a-z]{2,3}-[A-Z]{2,3}/); return m ? m[0] : undefined; })();
  const language = (prefs?.language) || env.AZURE_TTS_LANGUAGE || languageFromVoice || 'es-ES';

  const ssml = buildSSML(text, voiceName, language, prefs || undefined);
  console.log(`[tts] streaming synth start guild=${guildId} region=${region} voice=${voiceName} lang=${language} textChars=${text.length}`);
  const { synthesizer, out } = createStreamingSynth(region, voiceName, language);

  // Start synthesis; don't consume data here (use 'readable' to avoid losing header).
  let started = false;
  let timer: any;
  const FIRST_BYTE_TIMEOUT_MS = 3000;
  const startPromise = new Promise<void>((resolve, reject) => {
    out.once('readable', () => {
      started = true;
      clearTimeout(timer);
      console.log('[tts] streaming first bytes');
      resolve();
    });
    timer = setTimeout(() => {
      if (!started) {
        try { out.end(); } catch {}
        console.error('[tts] streaming timeout waiting for first bytes');
        reject(new Error('Azure TTS streaming timeout'));
      }
    }, FIRST_BYTE_TIMEOUT_MS);

    speakSsmlAsync(synthesizer, ssml)
      .then(() => {
        if (!started) {
          clearTimeout(timer);
          try { out.end(); } catch {}
          console.error('[tts] streaming completed before first bytes');
          reject(new Error('Azure TTS completed with no audio bytes'));
        }
      })
      .catch((e) => {
        clearTimeout(timer);
        if (!started) {
          try { out.end(); } catch {}
          const msg = (e as any)?.message ?? String(e);
          console.error('[tts] streaming failed before start:', msg);
          reject(e);
        } else {
          try { out.end(); } catch {}
          const msg = (e as any)?.message ?? String(e);
          console.warn('[tts] streaming error after start (ended stream):', msg);
        }
      })
      .finally(() => {
        try { synthesizer.close(); } catch {}
      });
  });

  await startPromise;
  return { stream: out, inputType: StreamType.OggOpus };
}

export function disposeAzureSynth(guildId: string) {
  // No-op for now (we create per-call streaming synthesizers)
  const s = synths.get(guildId);
  if (s) try { s.synthesizer.close(); } catch {}
  synths.delete(guildId);
}

export async function warmupAzureSynth(guildId: string) {
  const region = env.AZURE_TTS_REGION || deriveRegionFromEndpoint(env.AZURE_TTS_ENDPOINT);
  if (!env.AZURE_TTS_KEY || !region) return;
  const voiceName = env.AZURE_TTS_VOICE || 'es-ES-LorenzoNeural';
  const languageFromVoice = (() => {
    const m = voiceName.match(/^[a-z]{2,3}-[A-Z]{2,3}/);
    return m ? m[0] : undefined;
  })();
  const language = env.AZURE_TTS_LANGUAGE || languageFromVoice || 'es-ES';
  try {
    console.log('[tts] warmup start');
    const { synthesizer } = createStreamingSynth(region, voiceName, language);
    await speakSsmlAsync(synthesizer, buildSSML('', voiceName, language));
    try { synthesizer.close(); } catch {}
    console.log('[tts] warmup ok');
  } catch (e) {
    console.warn('[tts] warmup failed', e instanceof Error ? e.message : String(e));
  }
}
