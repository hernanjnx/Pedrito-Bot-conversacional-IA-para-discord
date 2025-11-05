import { SlashCommandBuilder } from 'discord.js';

// Keep parity with original commands structure; export as raw JSON
const builders = [
  new SlashCommandBuilder()
    .setName('help')
    .setDescription('Resumen de funciones y control por voz'),
  new SlashCommandBuilder()
    .setName('connect')
    .setDescription('Connect the bot to your current voice channel'),
  new SlashCommandBuilder()
    .setName('leave')
    .setDescription('Disconnect the bot from the voice channel'),
  new SlashCommandBuilder()
    .setName('memory')
    .setDescription('Inspect or clear conversation memory')
    .addSubcommand((sub) => sub.setName('get').setDescription('Show current memory summary'))
    .addSubcommand((sub) => sub.setName('clear').setDescription('Clear memory summary')),
  new SlashCommandBuilder()
    .setName('voice')
    .setDescription('Manage TTS voice settings')
    .addSubcommand((sub) => sub.setName('guide').setDescription('Link to available voices'))
    .addSubcommand((sub) => sub.setName('get').setDescription('Show current TTS settings'))
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('Set TTS voice and style (per guild)')
        .addStringOption((o) => o.setName('voice').setDescription('Voice name, e.g., es-ES-LorenzoNeural').setRequired(true))
        .addStringOption((o) => o.setName('language').setDescription('BCP-47 lang, e.g., es-ES'))
        .addStringOption((o) => o.setName('style').setDescription('Style, e.g., chat'))
        .addStringOption((o) => o.setName('styledegree').setDescription('Style degree, e.g., 1.2'))
        .addStringOption((o) => o.setName('role').setDescription('Role, e.g., YoungAdultMale'))
        .addStringOption((o) => o.setName('rate').setDescription('Rate, e.g., +5%'))
        .addStringOption((o) => o.setName('pitch').setDescription('Pitch, e.g., +2st'))
    ),
  new SlashCommandBuilder()
    .setName('persona')
    .setDescription('Manage persona for this guild')
    .addSubcommand((sub) => sub.setName('get').setDescription('Show current persona'))
    .addSubcommand((sub) =>
      sub
        .setName('edit')
        .setDescription('Edit persona fields (partial)')
        .addStringOption((o) => o.setName('name').setDescription('Nuevo nombre del personaje'))
        .addStringOption((o) => o.setName('apodos').setDescription('Apodos separados por coma'))
        .addStringOption((o) =>
          o
            .setName('mode')
            .setDescription('Modo de interacción (assistant|friend|roleplay)')
            .addChoices(
              { name: 'assistant', value: 'assistant' },
              { name: 'friend', value: 'friend' },
              { name: 'roleplay', value: 'roleplay' },
            )
        )
        .addStringOption((o) => o.setName('personality').setDescription('Personality'))
        .addStringOption((o) => o.setName('backstory').setDescription('Backstory'))
        .addStringOption((o) => o.setName('scenario').setDescription('Scenario'))
        .addStringOption((o) => o.setName('interactionstyle').setDescription('Interaction style'))
        .addStringOption((o) => o.setName('extra').setDescription('Extra context'))
        .addStringOption((o) =>
          o
            .setName('verbosity')
            .setDescription('Nivel de verbosidad (low|mid|high)')
            .addChoices(
              { name: 'Low · respuestas breves', value: 'low' },
              { name: 'Mid · equilibrio', value: 'mid' },
              { name: 'High · respuestas extensas', value: 'high' },
            )
        )
        .addBooleanOption((o) => o.setName('private').setDescription('Ocultar detalles al consultar'))
    )
    .addSubcommand((sub) => sub.setName('list').setDescription('List saved personas'))
    .addSubcommand((sub) =>
      sub
        .setName('save')
        .setDescription('Save current persona under a name')
        .addStringOption((o) => o.setName('name').setDescription('Persona name').setRequired(true))
        .addStringOption((o) => o.setName('apodos').setDescription('Apodos separados por coma'))
        .addBooleanOption((o) => o.setName('private').setDescription('Ocultar detalles al consultar'))
    )
    .addSubcommand((sub) =>
      sub
        .setName('use')
        .setDescription('Load a saved persona by name')
        .addStringOption((o) => o.setName('name').setDescription('Persona name').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('create')
        .setDescription('Create and save a named persona')
        .addStringOption((o) => o.setName('name').setDescription('Persona name').setRequired(true))
        .addStringOption((o) =>
          o
            .setName('mode')
            .setDescription('Modo de interacción (assistant|friend|roleplay)')
            .addChoices(
              { name: 'assistant', value: 'assistant' },
              { name: 'friend', value: 'friend' },
              { name: 'roleplay', value: 'roleplay' },
            )
            .setRequired(true))
        .addStringOption((o) => o.setName('personality').setDescription('Personality').setRequired(true))
        .addStringOption((o) => o.setName('backstory').setDescription('Backstory').setRequired(true))
        .addStringOption((o) => o.setName('scenario').setDescription('Scenario').setRequired(true))
        .addStringOption((o) => o.setName('interactionstyle').setDescription('Interaction style').setRequired(true))
        .addStringOption((o) =>
          o
            .setName('verbosity')
            .setDescription('Nivel de verbosidad (low|mid|high)')
            .addChoices(
              { name: 'Low · respuestas breves', value: 'low' },
              { name: 'Mid · equilibrio', value: 'mid' },
              { name: 'High · respuestas extensas', value: 'high' },
            )
            .setRequired(true))
        .addStringOption((o) => o.setName('apodos').setDescription('Apodos separados por coma'))
        .addBooleanOption((o) => o.setName('private').setDescription('Ocultar detalles al consultar'))
        .addStringOption((o) => o.setName('extra').setDescription('Extra context'))
    ),
  new SlashCommandBuilder()
    .setName('ignore')
    .setDescription('Gestionar usuarios ignorados (no se escuchan)')
    .addSubcommand((sub) => sub.setName('add').setDescription('Ignorar a un usuario por ID').addStringOption((o) => o.setName('userid').setDescription('ID de usuario').setRequired(true)))
    .addSubcommand((sub) => sub.setName('remove').setDescription('Dejar de ignorar un usuario por ID').addStringOption((o) => o.setName('userid').setDescription('ID de usuario').setRequired(true)))
    .addSubcommand((sub) => sub.setName('list').setDescription('Listar usuarios ignorados')),
  new SlashCommandBuilder()
    .setName('music')
    .setDescription('Configurar bot de música')
    .addSubcommand((sub) => sub.setName('set').setDescription('Establecer el ID del bot de música').addStringOption((o) => o.setName('botid').setDescription('ID de bot de música').setRequired(true)))
    .addSubcommand((sub) => sub.setName('get').setDescription('Mostrar configuración de música')),
];

export const commandsJson = builders.map((c) => c.toJSON());

