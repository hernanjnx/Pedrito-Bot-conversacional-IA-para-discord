import { ChatInputCommandInteraction, MessageFlags } from 'discord.js';
import { GuildSession, sessions } from '../../../core/session';
import { loadGuildState, saveGuildState } from '../../../core/stateStore';

export async function handleMusic(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild;
  if (!guild) return interaction.reply({ content: 'Guild not found.', flags: MessageFlags.Ephemeral });
  let session = sessions.get(guild.id);
  if (!session) { session = new GuildSession(); sessions.set(guild.id, session); }
  const sub = interaction.options.getSubcommand();
  const state = (await loadGuildState(guild.id)) || {} as any;
  if (sub === 'set') {
    const botid = interaction.options.getString('botid', true);
    state.musicBotId = botid;
    session.musicBotId = botid;
    await saveGuildState(guild.id, state);
    return interaction.reply({ content: `Bot de música configurado: <@${botid}>`, flags: MessageFlags.Ephemeral });
  }
  if (sub === 'get') {
    const botid = state.musicBotId;
    return interaction.reply({ content: botid ? `Bot de música: <@${botid}>` : 'Sin bot de música configurado.', flags: MessageFlags.Ephemeral });
  }
}

