import { Readable } from 'node:stream';
import { createAudioResource, StreamType } from '@discordjs/voice';
import { sessions } from '../core/session';
import { env } from '../env';
import { llmGemini } from '../llm/gemini';
import { llmGeminiMultiTurn } from '../llm/geminiMultiTurn';
import { ttsAzure, ttsAzureStream } from '../tts/azure';

const timers = new Map<string, NodeJS.Timeout>();

function pickDelayMs(): number {
  const min = Math.max(30, Number(env.AUTOSPEAK_MIN_S || 210));
  const max = Math.max(min + 1, Number(env.AUTOSPEAK_MAX_S || 420));
  const secs = Math.floor(min + Math.random() * (max - min + 1));
  return secs * 1000;
}

export function startAutospeak(guildId: string) {
  if (String(env.AUTOSPEAK_ENABLED || '').toLowerCase() !== 'true') return;
  if (timers.has(guildId)) return;
  scheduleNext(guildId);
}

export function stopAutospeak(guildId: string) {
  const t = timers.get(guildId);
  if (t) clearTimeout(t);
  timers.delete(guildId);
}

function scheduleNext(guildId: string) {
  const delay = pickDelayMs();
  const t = setTimeout(() => runAutospeakTurn(guildId).catch(() => {}), delay);
  timers.set(guildId, t);
}

async function runAutospeakTurn(guildId: string) {
  try {
    const session = sessions.get(guildId);
    if (!session || !session.connection || !session.player) return scheduleNext(guildId);
    if (session.busy) return scheduleNext(guildId);
    const now = Date.now();
    if (session.muteUntil && now < session.muteUntil) return scheduleNext(guildId);

    console.log('[auto] scheduling spontaneous turn');
    session.busy = true;
    try {
      const useMT = String(env.USE_MULTI_TURN || '').toLowerCase() === 'true';
      // Short Spanish cue to produce a spontaneous, in-character line
      const cue = 'Intervención espontánea: di una línea corta en tu estilo; puedes referenciar la memoria reciente o invitar a hablar.';
      const reply = useMT
        ? await llmGeminiMultiTurn(guildId, cue, session.persona, session.memory, 'Auto')
        : await llmGemini(cue, session.persona, session.memory, 'Auto');

      try {
        const { stream, inputType } = await ttsAzureStream(guildId, reply);
        const resource = createAudioResource(stream, { inputType: inputType as StreamType });
        session.player.play(resource);
      } catch (e) {
        const audioBuf = await ttsAzure(guildId, reply);
        const resource = createAudioResource(Readable.from(audioBuf));
        session.player.play(resource);
      }

      // Release after playback or timeout, similar to voice.ts
      const release = () => { session.busy = false; session.capturing = false; session.currentSpeakerId = null; };
      let timer: any;
      const onIdle = () => {
        clearTimeout(timer);
        // Open a short follow-up window to accept replies without wake-word
        const followS = Number(env.AUTOSPEAK_FOLLOWUP_S || 12);
        session.followUpUntil = Date.now() + Math.max(3, followS) * 1000;
        console.log(`[auto] follow-up window open for ${Math.max(3, followS)}s`);
        release();
        scheduleNext(guildId);
      };
      timer = setTimeout(() => {
        try { (session.player as any).off?.('idle', onIdle); } catch {}
        try { (session.player as any).removeListener?.('idle', onIdle); } catch {}
        // Even if playback didn't complete cleanly, still open a follow-up window
        const followS = Number(env.AUTOSPEAK_FOLLOWUP_S || 12);
        session.followUpUntil = Date.now() + Math.max(3, followS) * 1000;
        console.log(`[auto] follow-up window open for ${Math.max(3, followS)}s (timeout)`);
        release();
        scheduleNext(guildId);
      }, 30_000);
      session.player.once('idle', onIdle);
    } catch {
      session.busy = false;
      scheduleNext(guildId);
    }
  } catch {
    scheduleNext(guildId);
  }
}
