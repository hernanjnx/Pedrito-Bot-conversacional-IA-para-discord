import { ChatInputCommandInteraction, MessageFlags } from 'discord.js';
import { GuildSession, sessions } from '../../../core/session';
import { saveMemory } from '../../../core/memoryStore';

export async function handleMemory(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild;
  if (!guild) return interaction.reply({ content: 'Guild not found.', flags: MessageFlags.Ephemeral });
  let session = sessions.get(guild.id);
  if (!session) {
    session = new GuildSession();
    sessions.set(guild.id, session);
  }
  const sub = interaction.options.getSubcommand();
  if (sub === 'get') {
    const preview = (session.memory || '(vacío)');
    return interaction.reply({ content: 'Memoria actual:\n' + (preview.length > 1900 ? preview.slice(0, 1900) + '…' : preview), flags: MessageFlags.Ephemeral });
  }
  if (sub === 'clear') {
    session.memory = '';
    await saveMemory(guild.id, '');
    return interaction.reply({ content: 'Memoria borrada.', flags: MessageFlags.Ephemeral });
  }
}

