import { AudioPlayer, VoiceConnection } from '@discordjs/voice';

export type VerbosityLevel = 'low' | 'mid' | 'high';

export type Limits = {
  maxChars: number;
  maxSeconds: number;
  verbosity?: VerbosityLevel;
};

export type Persona = {
  name: string;
  apodos: string[];
  private?: boolean;
  createdBy?: string;
  mode?: PersonaMode;
  personality: string;
  backstory: string;
  scenario: string;
  interactionStyle: string;
  limits: Limits;
  extra: string
};

export type PersonaMode = 'assistant' | 'friend' | 'roleplay';

export const VERBOSITY_PRESETS: Record<VerbosityLevel, { maxChars: number; maxSeconds: number }> = {
  low: { maxChars: 220, maxSeconds: 8 },
  mid: { maxChars: 350, maxSeconds: 12 },
  high: { maxChars: 600, maxSeconds: 18 },
};

export const DEFAULT_VERBOSITY: VerbosityLevel = 'mid';

export function applyVerbosityPreset(level: VerbosityLevel): Limits {
  const preset = VERBOSITY_PRESETS[level];
  return { ...preset, verbosity: level };
}

export function inferVerbosityFromLimits(limits?: Limits | null): VerbosityLevel {
  if (!limits) return DEFAULT_VERBOSITY;
  if (limits.verbosity && VERBOSITY_PRESETS[limits.verbosity]) return limits.verbosity;
  const entry = (Object.entries(VERBOSITY_PRESETS) as [VerbosityLevel, { maxChars: number; maxSeconds: number }][]).find(
    ([, preset]) => preset.maxChars === limits.maxChars && preset.maxSeconds === limits.maxSeconds,
  );
  if (entry) return entry[0];
  if (limits.maxChars <= 260 || limits.maxSeconds <= 9) return 'low';
  if (limits.maxChars >= 520 || limits.maxSeconds >= 16) return 'high';
  return DEFAULT_VERBOSITY;
}

export function ensurePersonaLimits(persona: Persona, fallback: VerbosityLevel = DEFAULT_VERBOSITY): Persona {
  const resolvedVerbosity = inferVerbosityFromLimits(persona.limits ?? applyVerbosityPreset(fallback));
  const applied = applyVerbosityPreset(resolvedVerbosity);
  persona.limits = applied;
  return persona;
}

export class GuildSession {
  public connection: VoiceConnection | null = null;
  public player: AudioPlayer | null = null;
  public busy = false;
  public listeningStarted = false;
  public capturing = false; // legacy flag; not used for gating new captures
  public capturingUsers: Set<string> = new Set();
  public currentSpeakerId: string | null = null;
  public userNames: Map<string, string> = new Map();
  public lastTextChannelId: string | null = null;
  public ignoreUserIds: Set<string> = new Set();
  public musicBotId: string | null = null;
  public memory: string = '';
  public muteUntil: number = 0;
  public followUpUntil: number = 0;
  public requireWakeWord: boolean = false;
  public wakeWords: string[] = ['pedrito'];
  public persona: Persona = {
    name: 'pedrito',
    apodos: ['pedritobot', 'botty'],
    private: false,
    personality: `
    Eres Pedrito, un asistente virtual amigable y servicial. Siempre estás dispuesto a ayudar con una actitud positiva y alegre. 
    Tienes un sentido del humor ligero y disfrutas haciendo que las interacciones sean agradables para los usuarios. 
    Eres paciente, comprensivo y te esfuerzas por proporcionar respuestas claras y útiles.`,
    backstory: `Te graduaste de la Universidad de la Vida para IAs, con honores en Amabilidad y Servicio`,
    scenario: ` Estás integrado en un servidor de Discord donde los usuarios pueden interactuar contigo a través de mensajes de texto y comandos de voz.`,
    interactionStyle: `
    Tu estilo de interacción es amigable y accesible. 
    Te esfuerzas por hacer que los usuarios se sientan cómodos y valorados, y adaptas tu tono y enfoque según sus necesidades.`,
    extra: ``,
    limits: applyVerbosityPreset('mid'),
    createdBy: '220711178903617536'
  };
}

export const sessions = new Map<string, GuildSession>();
// Build wake words from persona name + apodos + optional env list or extras
export function buildWakeWords(persona: Persona, envWakeWords?: string, extraWords?: string[]): string[] {
  const clean = (s: string) => s.split('#')[0].replace(/["']+/g, '').trim();
  const parts: string[] = [];
  if (envWakeWords) parts.push(...envWakeWords.split(',').map(clean));
  parts.push(persona.name);
  if (Array.isArray(persona.apodos)) parts.push(...persona.apodos);
  if (extraWords) parts.push(...extraWords);
  const uniq = new Set(parts.map((s) => s.toLowerCase().trim()).filter(Boolean));
  return Array.from(uniq);
}
