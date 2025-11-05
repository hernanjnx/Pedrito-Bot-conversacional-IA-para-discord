import { env } from '../../env';
import { containsWakeWordFuzzy } from '../../utils/fuzzy';

export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    // remove diacritics
    .replace(/\p{Diacritic}+/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function containsWakeWord(textNorm: string, wakeWords: string[]): boolean {
  const useFuzzy = String(env.WAKE_FUZZY || '').toLowerCase() === 'true';
  if (!useFuzzy) {
    return wakeWords.some((w) => textNorm.includes(normalizeText(w)));
  }
  const res = containsWakeWordFuzzy(textNorm, wakeWords, Number(env.WAKE_MAX_EDITS || '2') || 2);
  if (res) {
    if (res.via === 'fuzzy') {
      console.log(`[wake] fuzzy match d=${res.dist} for "${res.matched}"`);
    }
    return true;
  }
  return false;
}

export function isAckOrFiller(textNorm: string): boolean {
  const words = textNorm.split(' ').filter(Boolean);
  const short = words.length <= 3 && textNorm.length <= 14;
  const fillers = ['gracias', 'ok', 'okay', 'vale', 'aja', 'aja', 'si', 'sí', 'si.', 'sip', 'mmm', 'eh', 'ah', 'dale'];
  return short && fillers.some((f) => textNorm === normalizeText(f) || textNorm.startsWith(normalizeText(f) + ' '));
}

export type VoiceCmd = { type: 'mute' } | { type: 'unmute' } | { type: 'play'; query: string };

export function detectVoiceCommand(textNorm: string, wakeWords: string[]): VoiceCmd | null {
  const hasWake = containsWakeWord(textNorm, wakeWords);
  const cleaned = hasWake
    ? wakeWords.reduce((acc, w) => acc.replace(new RegExp(normalizeText(w), 'g'), '').trim(), textNorm)
    : textNorm;
  // Mute commands
  if (/\b(ca(?:ll|y)ate|callate|callate un ratito|callate un rato|silencio|sh{1,})\b/.test(cleaned)) {
    return { type: 'mute' as const };
  }
  // Unmute
  if (/\b(habla|puedes hablar|sigue|continua|continua por favor|desmuteate|desmutearte|ya puedes hablar)\b/.test(cleaned)) {
    return { type: 'unmute' as const };
  }
  // Play music in linked text channel: "reproduce <cancion>" or "pon(e/é) <cancion>"
  const m1 = cleaned.match(/\breproduce\s+(.{2,})$/i);
  if (m1) return { type: 'play', query: m1[1].trim() };
  const m2 = cleaned.match(/\bpon(?:e|é)?\s+(.{2,})$/i);
  if (m2) return { type: 'play', query: m2[1].trim() };
  return null;
}

