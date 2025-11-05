import { ChatInputCommandInteraction, MessageFlags } from 'discord.js';
import { disposeAzureSynth } from '../../../tts/azure';
import { getTtsPrefs, setTtsPrefs } from '../../../tts/prefs';

export async function handleVoice(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild;
  if (!guild) return interaction.reply({ content: 'Guild not found.', flags: MessageFlags.Ephemeral });
  const sub = interaction.options.getSubcommand();
  if (sub === 'guide') {
    return interaction.reply({ content: 'Voice options: https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=tts', flags: MessageFlags.Ephemeral });
  }
  if (sub === 'get') {
    const prefs = await getTtsPrefs(guild.id);
    if (!prefs) return interaction.reply({ content: 'Sin preferencias guardadas. Usando variables .env o valores por defecto.', flags: MessageFlags.Ephemeral });
    return interaction.reply({ content: `TTS prefs:\nvoice=${prefs.voice || ''}\nlanguage=${prefs.language || ''}\nstyle=${prefs.style || ''}\nstyleDegree=${prefs.styleDegree || ''}\nrole=${prefs.role || ''}\nrate=${prefs.rate || ''}\npitch=${prefs.pitch || ''}`, flags: MessageFlags.Ephemeral });
  }
  if (sub === 'set') {
    const voice = interaction.options.getString('voice', true);
    const language = interaction.options.getString('language') || undefined;
    const style = interaction.options.getString('style') || undefined;
    const styleDegree = interaction.options.getString('styledegree') || undefined;
    const role = interaction.options.getString('role') || undefined;
    const rate = interaction.options.getString('rate') || undefined;
    const pitch = interaction.options.getString('pitch') || undefined;
    await setTtsPrefs(guild.id, { voice, language, style, styleDegree, role, rate, pitch });
    disposeAzureSynth(guild.id);
    return interaction.reply({ content: 'Voz TTS actualizada para este servidor.', flags: MessageFlags.Ephemeral });
  }
}

