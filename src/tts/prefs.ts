import path from 'node:path';
import { readJson, writeJson, ensureDir } from '../utils/fsutil';

export type TtsPrefs = {
  voice?: string;
  language?: string;
  style?: string;
  styleDegree?: string;
  role?: string;
  rate?: string;
  pitch?: string;
};

const baseDir = path.join('data', 'tts');
const cache = new Map<string, TtsPrefs | null>();

export async function getTtsPrefs(guildId: string): Promise<TtsPrefs | null> {
  if (cache.has(guildId)) return cache.get(guildId)!;
  const file = path.join(baseDir, `${guildId}.json`);
  const prefs = await readJson<TtsPrefs | null>(file, null as any).catch(() => null);
  cache.set(guildId, prefs);
  return prefs;
}

export async function setTtsPrefs(guildId: string, partial: TtsPrefs): Promise<void> {
  const current = (await getTtsPrefs(guildId)) || {};
  const next: TtsPrefs = { ...current, ...partial };
  const file = path.join(baseDir, `${guildId}.json`);
  await ensureDir(baseDir);
  await writeJson(file, next);
  cache.set(guildId, next);
}

