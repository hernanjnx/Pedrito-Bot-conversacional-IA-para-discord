import { ChatInputCommandInteraction, MessageFlags } from 'discord.js';
import { getVoiceConnection } from '@discordjs/voice';
import { sessions } from '../../../core/session';
import { disposeAzureSynth } from '../../../tts/azure';
import { stopAutospeak } from '../../autospeak';

export async function handleLeave(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild;
  if (!guild) return interaction.reply({ content: 'Guild not found.', flags: MessageFlags.Ephemeral });
  const conn = getVoiceConnection(guild.id);
  if (conn) conn.destroy();
  disposeAzureSynth(guild.id);
  stopAutospeak(guild.id);
  sessions.delete(guild.id);
  return interaction.reply({ content: 'Desconectado del canal de voz.', flags: MessageFlags.Ephemeral });
}

