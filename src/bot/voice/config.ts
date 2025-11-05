import { env } from '../../env';

export const MIN_MS = 400; // filter clips shorter than 400ms

export function parseNum(input: string | undefined, fallback: number): number {
  if (!input) return fallback;
  const cleaned = input.split('#')[0].replace(/["']+/g, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

export const MIN_RMS = parseNum(env.AUDIO_MIN_RMS, 900); // simple energy gate
export const MIN_CHARS = parseNum(env.MIN_CHARS, 10);
export const MIN_WORDS = parseNum(env.MIN_WORDS, 2);
export const PEAK_RMS_RATIO = parseNum(env.NOISE_PEAK_RMS_RATIO, 28);
export const DEFAULT_MUTE_S = parseNum(env.MUTE_DEFAULT_SECONDS, 120);

