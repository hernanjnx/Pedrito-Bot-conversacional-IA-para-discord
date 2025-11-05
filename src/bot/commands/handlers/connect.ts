import { ChatInputCommandInteraction, GuildMember, MessageFlags } from 'discord.js';
import { createAudioPlayer, entersState, getVoiceConnection, joinVoiceChannel, NoSubscriberBehavior, VoiceConnectionStatus } from '@discordjs/voice';
import { GuildSession, sessions, buildWakeWords, ensurePersonaLimits } from '../../../core/session';
import { env } from '../../../env';
import { loadGuildState } from '../../../core/stateStore';
import { maybeUpdateBotNickname } from '../utils/nickname';
import { startListening } from '../../voice';
import { startAutospeak } from '../../autospeak';
import { warmupAzureSynth } from '../../../tts/azure';

export async function handleConnect(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild;
  if (!guild) return interaction.reply({ content: 'Guild not found.', flags: MessageFlags.Ephemeral });
  const member = interaction.member as GuildMember;
  const voice = member?.voice;
  if (!voice?.channelId) {
    return interaction.reply({ content: 'Únete a un canal de voz primero.', flags: MessageFlags.Ephemeral });
  }

  let session = sessions.get(guild.id);
  if (!session) {
    session = new GuildSession();
    sessions.set(guild.id, session);
  }

  // Apply wake-word preferences from env + persona on connect
  session.requireWakeWord = String(env.REQUIRE_WAKE_WORD || '').toLowerCase() === 'true';
  session.wakeWords = buildWakeWords(session.persona, env.WAKE_WORDS);

  // Try restoring last active persona for this guild
  try {
    const state = await loadGuildState(guild.id);
    if (state?.activePersonaName) {
      const { loadPersona } = await import('../../../llm/personaStore');
      const p = await loadPersona(guild.id, state.activePersonaName);
      if (p) {
        session.persona = ensurePersonaLimits(p as any);
        session.wakeWords = buildWakeWords(session.persona, env.WAKE_WORDS);
        console.log(`[persona] restored persona "${state.activePersonaName}" for guild ${guild.id}`);
        await maybeUpdateBotNickname(guild.id, session.persona.name);
      }
    } else if (state?.activePersona) {
      session.persona = ensurePersonaLimits(state.activePersona as any);
      session.wakeWords = buildWakeWords(session.persona, env.WAKE_WORDS);
      console.log(`[persona] restored inline persona for guild ${guild.id}`);
      await maybeUpdateBotNickname(guild.id, session.persona.name);
    }
  } catch (e) {
    console.warn('[persona] restore failed', e instanceof Error ? e.message : String(e));
  }

  const connection = joinVoiceChannel({
    channelId: voice.channelId,
    guildId: guild.id,
    adapterCreator: guild.voiceAdapterCreator as any,
    selfDeaf: false,
  });

  session.connection = connection;
  session.player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play } });
  connection.subscribe(session.player);
  // Remember the text channel where /connect was issued for voice-initiated commands
  try { session.lastTextChannelId = interaction.channelId; } catch {}

  try {
    await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
  } catch (err) {
    console.error('[vc] Failed to connect:', err);
    return interaction.reply({ content: 'No pude unirme al canal de voz.', flags: MessageFlags.Ephemeral });
  }

  connection.on('stateChange', (oldS, newS) => {
    console.log(`[vc] ${guild.id} ${oldS.status} -> ${newS.status}`);
  });

  startListening(guild.id);
  startAutospeak(guild.id);
  // warm up Azure connection to reduce first-turn latency
  warmupAzureSynth(guild.id).catch(() => {});
  return interaction.reply({ content: 'Conectado y escuchando. Habla cuando quieras.', flags: MessageFlags.Ephemeral });
}

