import { Readable } from 'node:stream';
import { createAudioResource } from '@discordjs/voice';
import { sessions } from '../../core/session';
import { opusToWavBuffer, wavRms } from '../../audio/wav';
import { sttGroq } from '../../stt/groq';
import { llmGemini } from '../../llm/gemini';
import { llmGeminiMultiTurn } from '../../llm/geminiMultiTurn';
import { ttsAzure, ttsAzureStream } from '../../tts/azure';
import { env } from '../../env';
import { getDiscordClient } from '../../core/discordClient';
import { DEFAULT_MUTE_S, MIN_CHARS, MIN_MS, MIN_RMS, MIN_WORDS, PEAK_RMS_RATIO } from './config';
import { containsWakeWord, detectVoiceCommand, isAckOrFiller, normalizeText } from './text';

export async function captureAndProcessTurn(guildId: string, opusStream: Readable, speakerId: string) {
  const session = sessions.get(guildId);
  if (!session || !session.connection || !session.player) return;

  // Convert incoming OPUS to WAV (48k, 16-bit, 2ch)
  const wav = await opusToWavBuffer(opusStream);
  if (wav.dataMs < MIN_MS) {
    console.log(`[audio] clip too short (${wav.dataMs} ms), ignoring`);
    session.capturing = false;
    session.capturingUsers.delete(speakerId);
    return;
  }

  // Energy gate to ignore small noises
  const { rms, peak } = wavRms(wav.buffer);
  if (rms < MIN_RMS) {
    console.log(`[audio] low energy (rms=${Math.round(rms)} < ${MIN_RMS}), ignoring`);
    session.capturing = false;
    session.capturingUsers.delete(speakerId);
    return;
  }
  // Impact noise gate: very high peak compared to rms in a short clip
  const ratio = peak / Math.max(1, rms);
  if (wav.dataMs < 1200 && ratio > PEAK_RMS_RATIO) {
    console.log(`[audio] impulsive noise (peak/rms=${ratio.toFixed(1)}), ignoring`);
    session.capturing = false;
    session.capturingUsers.delete(speakerId);
    return;
  }

  if (session.busy) {
    console.log('[session] busy, dropping clip');
    session.capturingUsers.delete(speakerId);
    return;
  }

  session.busy = true;
  try {
    console.log(`[stt] sending ${Math.round(wav.dataMs)} ms to Groq`);
    const text = await sttGroq(wav.buffer, 'es');
    if (!text.trim()) {
      console.log('[stt] empty transcript');
      session.capturing = false;
      session.busy = false;
      session.currentSpeakerId = null;
      return;
    }
    console.log('[stt] text:', text);

    const now = Date.now();
    // Resolve speaker name (prefer displayName; fallback to username; last resort: ID)
    async function resolveSpeakerName(): Promise<string> {
      const cached = session!.userNames.get(speakerId);
      if (cached) return cached;
      try {
        const client = getDiscordClient();
        const guild = client?.guilds.cache.get(guildId) || (client ? await client.guilds.fetch(guildId) : null);
        const member = guild ? (guild.members.cache.get(speakerId) || await guild.members.fetch(speakerId)) : null;
        const name = member?.displayName || member?.user?.globalName || member?.user?.username || speakerId;
        session!.userNames.set(speakerId, name);
        return name;
      } catch {
        return speakerId;
      }
    }
    const speakerName = await resolveSpeakerName();
    const norm = normalizeText(text);
    // Mute window check
    if (session.muteUntil && now < session.muteUntil) {
      const cmd = detectVoiceCommand(norm, session.wakeWords);
      if (cmd?.type === 'unmute') {
        session.muteUntil = 0;
        console.log('[voice-cmd] unmute');
      } else {
        console.log('[mute] skipping processing while muted');
      }
      session.capturing = false;
      session.busy = false;
      session.currentSpeakerId = null;
      session.capturingUsers.delete(speakerId);
      return;
    }

    // Wake word requirement (optional via env or per-session) with follow-up window exception
    const inFollowUp = !!(session.followUpUntil && now < session.followUpUntil);
    const requireWake = session.requireWakeWord || String(env.REQUIRE_WAKE_WORD || '').toLowerCase() === 'true';
    if (requireWake && !inFollowUp) {
      if (!containsWakeWord(norm, session.wakeWords)) {
        console.log('[wake] no wake word found; ignoring');
        session.capturing = false;
        session.busy = false;
        session.currentSpeakerId = null;
        session.capturingUsers.delete(speakerId);
        return;
      }
    }

    // Drop very short or filler unless explicitly directed via wake-word
    const wordCount = norm.split(' ').filter(Boolean).length;
    if (!containsWakeWord(norm, session.wakeWords) && (norm.length < MIN_CHARS || wordCount < MIN_WORDS || isAckOrFiller(norm))) {
      console.log('[nlp] too short/filler; ignoring');
      session.capturing = false;
      session.busy = false;
      session.currentSpeakerId = null;
      session.capturingUsers.delete(speakerId);
      return;
    }

    // Voice commands
    const cmd = detectVoiceCommand(norm, session.wakeWords);
    if (cmd?.type === 'mute') {
      const secs = DEFAULT_MUTE_S;
      session.muteUntil = Date.now() + secs * 1000;
      console.log(`[voice-cmd] mute for ${secs}s (until=${new Date(session.muteUntil).toISOString()})`);
      session.capturing = false;
      session.busy = false;
      session.currentSpeakerId = null;
      session.capturingUsers.delete(speakerId);
      return;
    }
    if (cmd?.type === 'unmute') {
      session.muteUntil = 0;
      console.log('[voice-cmd] unmute');
      session.capturing = false;
      session.busy = false;
      session.currentSpeakerId = null;
      session.capturingUsers.delete(speakerId);
      return;
    }
    if (cmd?.type === 'play') {
      // Post a play command to the last known text channel. Do not run LLM/TTS.
      const chId = session.lastTextChannelId;
      const sanitize = (q: string) => q.replace(/["'`*~\[\]{}()<>|\\]/g, ' ').replace(/[¡!¿?.,;:]+/g, ' ').replace(/\s+/g, ' ').trim();
      const query = sanitize(cmd.query);
      if (chId) {
        try {
          const client = getDiscordClient();
          const ch = client ? await client.channels.fetch(chId) : null;
          const botId = session.musicBotId;
          const content = botId ? `<@${botId}> play ${query}` : `!p ${query}`;
          // @ts-ignore send exists for text-based channels
          await (ch as any)?.send?.(content);
          console.log(`[voice-cmd] play -> ${content}`);
        } catch (e) {
          console.warn('[voice-cmd] play send failed', e instanceof Error ? e.message : String(e));
        }
      } else {
        console.warn('[voice-cmd] play skipped: no remembered text channel');
      }
      session.capturing = false;
      session.busy = false;
      session.currentSpeakerId = null;
      session.capturingUsers.delete(speakerId);
      return;
    }

    const useMT = String(env.USE_MULTI_TURN || '').toLowerCase() === 'true';
    const reply = useMT
      ? await llmGeminiMultiTurn(guildId, text, session.persona, session.memory, speakerName)
      : await llmGemini(text, session.persona, session.memory, speakerName);
    console.log('Using ' + (useMT ? 'multi-turn' : 'single-turn') + ' LLM');
    console.log('[llm] reply:', reply);

    // Low-latency: try streaming Opus directly; fallback to buffered WAV
    try {
      console.log('[tts] streaming attempt');
      const { stream, inputType } = await ttsAzureStream(guildId, reply);
      const resource = createAudioResource(stream, { inputType });
      session.player.play(resource);
    } catch (e) {
      console.warn('[tts] streaming failed, falling back to buffered', e instanceof Error ? e.message : String(e));
      const audioBuf = await ttsAzure(guildId, reply);
      const resource = createAudioResource(Readable.from(audioBuf));
      session.player.play(resource);
    }

  } catch (err) {
    console.error('[pipeline] failure', err);
    // Immediate release on failure so guild is not blocked
    session.busy = false;
    session.capturing = false;
    session.currentSpeakerId = null;
    session.capturingUsers.delete(speakerId);
  } finally {
    // Reset busy after playback completes or after a timeout safeguard.
    // Make sure we don't accumulate many 'idle' listeners across turns.
    const release = () => {
      session.busy = false;
      session.capturing = false;
      session.currentSpeakerId = null;
    };
    let timer: any;
    const onIdle = () => {
      clearTimeout(timer);
      release();
      session.capturingUsers.delete(speakerId);
    };
    timer = setTimeout(() => {
      try { (session.player as any).off?.('idle', onIdle); } catch {}
      try { (session.player as any).removeListener?.('idle', onIdle); } catch {}
      release();
      session.capturingUsers.delete(speakerId);
    }, 30_000);
    session.player.once('idle', onIdle);
  }
}
