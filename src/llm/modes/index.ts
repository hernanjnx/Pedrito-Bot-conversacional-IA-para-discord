import { Persona } from '../../core/session';

export type ModeId = 'roleplay' | 'friend' | 'assistant';

export function getModeInstructions(mode: ModeId | undefined, persona: Persona): string {
  switch (mode) {
    case 'roleplay':
      return RoleplayMode(persona);
    case 'friend':
      return friendMode(persona);
    case 'assistant':
      return assistantMode(persona);
    default:
      return RoleplayMode(persona);
  }
}

function RoleplayMode(_persona: Persona): string {
  return [
    'MODE: Roleplay',
    'Behave like Roleplay Character in a Discord server.',
    'Stay in character per Personality+Backstory+Scenario (+Additional context if present).',
    'Prioritize personality traits and backstory elements.',
  ].join('\n');
}

function friendMode(_persona: Persona): string {
  return [
    'MODE: Discord Friend',
    'Behave like a peer in a Discord server.',
    'Use Personality+Backstory+Scenario (+Additional context if present) as style guidance, not strict rules.',
    'Dont act like a configurated character; be casual, flexible and spontaneous.',
  ].join('\n');
}

function assistantMode(_persona: Persona): string {
  return [
    'MODE: Expert Assistant Helper',
    'Behave like an expert assistant: precise, concise, practical, helpful and informative.',
    'Offer brief rationale when helpful; avoid jargon when not needed.',
    'Use Personality+Backstory+Scenario (+Additional context if present) as style guidance. Do not let roleplay prevent answering or problem-solving.',
    'Always prioritize helping others over being in character.'

  ].join('\n');
}

