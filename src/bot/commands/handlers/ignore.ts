import { ChatInputCommandInteraction, MessageFlags } from 'discord.js';
import { GuildSession, sessions } from '../../../core/session';
import { loadGuildState, saveGuildState } from '../../../core/stateStore';

export async function handleIgnore(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild;
  if (!guild) return interaction.reply({ content: 'Guild not found.', flags: MessageFlags.Ephemeral });
  let session = sessions.get(guild.id);
  if (!session) { session = new GuildSession(); sessions.set(guild.id, session); }
  const sub = interaction.options.getSubcommand();
  const state = (await loadGuildState(guild.id)) || {} as any;
  state.ignoreUserIds ||= [];
  if (sub === 'add') {
    const uid = interaction.options.getString('userid', true);
    if (!state.ignoreUserIds.includes(uid)) state.ignoreUserIds.push(uid);
    session.ignoreUserIds.add(uid);
    await saveGuildState(guild.id, state);
    return interaction.reply({ content: `Usuario ${uid} agregado a ignorados.`, flags: MessageFlags.Ephemeral });
  }
  if (sub === 'remove') {
    const uid = interaction.options.getString('userid', true);
    state.ignoreUserIds = state.ignoreUserIds.filter((x: string) => x !== uid);
    session.ignoreUserIds.delete(uid);
    await saveGuildState(guild.id, state);
    return interaction.reply({ content: `Usuario ${uid} removido de ignorados.`, flags: MessageFlags.Ephemeral });
  }
  if (sub === 'list') {
    const list = state.ignoreUserIds.length ? state.ignoreUserIds.join(', ') : '(vacío)';
    return interaction.reply({ content: `Ignorados: ${list}`, flags: MessageFlags.Ephemeral });
  }
}

