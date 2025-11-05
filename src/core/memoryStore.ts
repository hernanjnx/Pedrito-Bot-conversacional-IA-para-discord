import path from 'node:path';
import { ensureDir } from '../utils/fsutil';
import { promises as fs } from 'node:fs';

const baseDir = path.join('data', 'memory');

export async function saveMemory(guildId: string, summary: string) {
  const txt = path.join(baseDir, `${guildId}.txt`);
  await ensureDir(baseDir);
  await fs.writeFile(txt, summary ?? '', 'utf8');
}

export async function loadMemory(guildId: string): Promise<string> {
  const txt = path.join(baseDir, `${guildId}.txt`);
  try {
    const raw = await fs.readFile(txt, 'utf8');
    return raw || '';
  } catch {
    // Backward compatibility: try legacy JSON
    try {
      const json = path.join(baseDir, `${guildId}.json`);
      const raw = await fs.readFile(json, 'utf8');
      const obj = JSON.parse(raw);
      return obj?.summary || '';
    } catch {
      return '';
    }
  }
}
