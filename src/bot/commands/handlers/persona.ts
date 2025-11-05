import { ChatInputCommandInteraction, MessageFlags } from 'discord.js';
import {
  DEFAULT_VERBOSITY,
  GuildSession,
  Persona,
  VerbosityLevel,
  applyVerbosityPreset,
  buildWakeWords,
  ensurePersonaLimits,
  inferVerbosityFromLimits,
  sessions,
} from '../../../core/session';
import { listPersonaNames, loadPersona, savePersona } from '../../../llm/personaStore';
import { clearMultiTurnCacheForGuild } from '../../../llm/geminiMultiTurn';
import { env } from '../../../env';
import { saveGuildState } from '../../../core/stateStore';
import { maybeUpdateBotNickname } from '../utils/nickname';

export async function handlePersona(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild;
  if (!guild) return interaction.reply({ content: 'Guild not found.', flags: MessageFlags.Ephemeral });
  let session = sessions.get(guild.id);
  if (!session) {
    session = new GuildSession();
    sessions.set(guild.id, session);
  }

  const sub = interaction.options.getSubcommand();
  if (sub === 'get') {
    const p = ensurePersonaLimits(session.persona);
    const verbosity = inferVerbosityFromLimits(p.limits);
    const isOwner = (p as any).createdBy === interaction.user.id;
    if (p.private && !isOwner) {
      const content = `Persona actual:\n- Nombre: ${p.name}\n- Apodos: ${p.apodos?.join(', ') || '(ninguno)'}\n(Detalles ocultos por privacidad)`;
      return interaction.reply({ flags: MessageFlags.Ephemeral, content });
    } else {
      const content = `Persona actual:\n- Nombre: ${p.name}\n- Apodos: ${p.apodos?.join(', ') || '(ninguno)'}\n- Mode: ${p.mode || 'assistant'}\n- Personality: ${p.personality}\n- Backstory: ${p.backstory}\n- Scenario: ${p.scenario}\n- InteractionStyle: ${p.interactionStyle}\n- Extra: ${(p as any).extra ?? ''}\n- Verbosidad: ${verbosity} (${p.limits.maxChars} chars / ${p.limits.maxSeconds} s)`;
      if (content.length <= 1900) {
        return interaction.reply({ flags: MessageFlags.Ephemeral, content });
      }
      const file = Buffer.from(JSON.stringify(p, null, 2), 'utf8');
      return interaction.reply({
        flags: MessageFlags.Ephemeral,
        content: 'Persona actual adjunta como persona.json (contenido excede 2000 caracteres).',
        files: [{ attachment: file, name: 'persona.json' }],
      });
    }
  }

  if (sub === 'edit') {
    const p = ensurePersonaLimits(session.persona);
    const name = interaction.options.getString('name') ?? p.name;
    const apodosStr = interaction.options.getString('apodos');
    const apodos = apodosStr != null ? apodosStr.split(',').map((s) => s.trim()).filter(Boolean) : p.apodos;
    const requestedPriv = interaction.options.getBoolean('private');
    const modeOpt = interaction.options.getString('mode') ?? (p as any).mode ?? 'assistant';
    const verbosityOpt = interaction.options.getString('verbosity') as VerbosityLevel | null;
    let newPrivate = (p as any).private ?? false;
    let warn = '';
    const ownerId = (p as any).createdBy as string | undefined;
    let newOwnerId = ownerId;
    if (requestedPriv !== null) {
      if (ownerId && ownerId !== interaction.user.id) {
        warn = ' Nota: solo el creador puede cambiar la privacidad.';
      } else {
        newPrivate = requestedPriv;
        if (!ownerId) newOwnerId = interaction.user.id;
      }
    }
    const personality = interaction.options.getString('personality') ?? p.personality;
    const backstory = interaction.options.getString('backstory') ?? p.backstory;
    const scenario = interaction.options.getString('scenario') ?? p.scenario;
    const interactionStyle = interaction.options.getString('interactionstyle') ?? p.interactionStyle;
    const extra = interaction.options.getString('extra') ?? (p as any).extra ?? '';
    const limits = verbosityOpt ? applyVerbosityPreset(verbosityOpt) : p.limits;
    session.persona = ensurePersonaLimits({
      name,
      apodos,
      mode: (modeOpt as any),
      personality,
      backstory,
      scenario,
      interactionStyle,
      limits,
      extra,
      private: newPrivate,
      createdBy: newOwnerId,
    } as any);
    clearMultiTurnCacheForGuild(guild.id);
    session.wakeWords = buildWakeWords(session.persona, env.WAKE_WORDS);
    await maybeUpdateBotNickname(guild.id, session.persona.name);
    return interaction.reply({ content: 'Persona editada.' + (warn ? ' ' + warn : ''), flags: MessageFlags.Ephemeral });
  }

  if (sub === 'list') {
    const names = await listPersonaNames(guild.id);
    return interaction.reply({ content: names.length ? `Personas: ${names.join(', ')}` : 'No hay personas guardadas.', flags: MessageFlags.Ephemeral });
  }

  if (sub === 'save') {
    const name = interaction.options.getString('name', true);
    const toSave = ensurePersonaLimits({
      ...(session.persona as any),
      createdBy: (session.persona as any).createdBy ?? interaction.user.id,
    } as Persona, DEFAULT_VERBOSITY);
    await savePersona(guild.id, name, toSave);
    return interaction.reply({ content: `Persona actual guardada como "${name}".`, flags: MessageFlags.Ephemeral });
  }

  if (sub === 'use') {
    const name = interaction.options.getString('name', true);
    const p = await loadPersona(guild.id, name);
    if (!p) return interaction.reply({ content: `No encontré la persona "${name}".`, flags: MessageFlags.Ephemeral });
  session.persona = ensurePersonaLimits(p as any);
    clearMultiTurnCacheForGuild(guild.id);
    session.wakeWords = buildWakeWords(session.persona, env.WAKE_WORDS);
    await saveGuildState(guild.id, { activePersonaName: name });
    session.requireWakeWord = true;
    await maybeUpdateBotNickname(guild.id, session.persona.name);
    return interaction.reply({ content: `Persona cargada: "${name}".`, flags: MessageFlags.Ephemeral });
  }

  if (sub === 'create') {
    const name = interaction.options.getString('name', true);
    const apodosStr = interaction.options.getString('apodos') ?? '';
    const apodos = apodosStr.split(',').map((s) => s.trim()).filter(Boolean);
    const isPrivate = interaction.options.getBoolean('private') ?? false;
    const modeOpt = interaction.options.getString('mode') || 'assistant';
    const personality = interaction.options.getString('personality', true);
    const backstory = interaction.options.getString('backstory', true);
    const scenario = interaction.options.getString('scenario', true);
    const interactionStyle = interaction.options.getString('interactionstyle', true);
    const verbosity = (interaction.options.getString('verbosity', true) as VerbosityLevel) ?? DEFAULT_VERBOSITY;
    const extra = interaction.options.getString('extra') ?? '';
    const limits = applyVerbosityPreset(verbosity);
    const persona: Persona = {
      name,
      apodos,
      mode: modeOpt as any,
      personality,
      backstory,
      scenario,
      interactionStyle,
      limits,
      extra: extra as any,
      private: isPrivate,
      createdBy: interaction.user.id,
    } as any;
    const normalized = ensurePersonaLimits(persona, verbosity);
    await savePersona(guild.id, name, normalized);
    session.persona = normalized;
    clearMultiTurnCacheForGuild(guild.id);
    session.wakeWords = buildWakeWords(session.persona, env.WAKE_WORDS);
    await saveGuildState(guild.id, { activePersonaName: name });
    session.requireWakeWord = true;
    return interaction.reply({ content: `Persona creada y activada: "${name}".`, flags: MessageFlags.Ephemeral });
  }

  return interaction.reply({ content: 'Subcomando no reconocido.', flags: MessageFlags.Ephemeral });
}

