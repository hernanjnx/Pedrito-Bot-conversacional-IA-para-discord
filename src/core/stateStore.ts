import path from 'node:path';
import { readJson, ensureDir } from '../utils/fsutil';
import type { Persona } from './session';
import { pathToFileURL } from 'node:url';
import { promises as fs } from 'node:fs';

export type GuildState = {
  activePersonaName?: string;
  activePersona?: Persona; // snapshot if not saved under a name
  ignoreUserIds?: string[];
  musicBotId?: string;
};

const baseDir = path.join('data', 'state');

function fileForJson(guildId: string) {
  return path.join(baseDir, `${guildId}.json`);
}

function fileForModule(guildId: string) {
  return path.join(baseDir, `${guildId}.mjs`);
}

export async function loadGuildState(guildId: string): Promise<GuildState | null> {
  await ensureDir(baseDir);
  // Try module first
  const modFile = fileForModule(guildId);
  try {
    const url = pathToFileURL(path.resolve(modFile));
    const mod: any = await import(url.href + `?t=${Date.now()}`);
    const st = (mod?.default || mod) as GuildState | null;
    if (st && typeof st === 'object') return st;
  } catch {}
  // Fallback to JSON
  try {
    return await readJson<GuildState>(fileForJson(guildId), null as any);
  } catch {
    return null;
  }
}

export async function saveGuildState(guildId: string, state: GuildState): Promise<void> {
  await ensureDir(baseDir);
  const file = fileForModule(guildId);
  const src = `// Auto-generated guild state module\nexport default ${JSON.stringify(state, null, 2)};\n`;
  await fs.writeFile(file, src, 'utf8');
}
