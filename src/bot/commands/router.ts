import { ChatInputCommandInteraction } from 'discord.js';
import { handleHelp } from './handlers/help';
import { handleConnect } from './handlers/connect';
import { handleLeave } from './handlers/leave';
import { handlePersona } from './handlers/persona';
import { handleMemory } from './handlers/memory';
import { handleVoice } from './handlers/voicePrefs';
import { handleIgnore } from './handlers/ignore';
import { handleMusic } from './handlers/music';

export async function routeInteraction(i: ChatInputCommandInteraction) {
  if (i.commandName === 'help') return handleHelp(i);
  if (i.commandName === 'connect') return handleConnect(i);
  if (i.commandName === 'leave') return handleLeave(i);
  if (i.commandName === 'persona') return handlePersona(i);
  if (i.commandName === 'memory') return handleMemory(i);
  if (i.commandName === 'voice') return handleVoice(i);
  if (i.commandName === 'ignore') return handleIgnore(i);
  if (i.commandName === 'music') return handleMusic(i);
}

