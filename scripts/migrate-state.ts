#!/usr/bin/env tsx
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { saveGuildState } from '../src/core/stateStore';

async function exists(p: string) {
  try { await fs.stat(p); return true; } catch { return false; }
}

async function main() {
  const baseDir = path.join('data', 'state');
  if (!(await exists(baseDir))) {
    console.log('[migrate] state dir not found:', baseDir);
    return;
  }
  const deleteJson = process.argv.includes('--delete-json');
  const items = await fs.readdir(baseDir);
  let migrated = 0; let skipped = 0;
  for (const f of items) {
    if (!f.endsWith('.json')) continue;
    const guildId = f.replace(/\.json$/, '');
    const jsonFile = path.join(baseDir, f);
    try {
      const raw = await fs.readFile(jsonFile, 'utf8');
      const state = JSON.parse(raw);
      await saveGuildState(guildId, state);
      console.log(`[ok] migrated state ${f} -> ${guildId}.mjs`);
      migrated++;
      if (deleteJson) { await fs.unlink(jsonFile); console.log(`[ok] deleted ${f}`); }
    } catch (e) {
      console.warn('[migrate] state failed for', f, e instanceof Error ? e.message : String(e));
      skipped++;
    }
  }
  console.log(`[migrate] state done. migrated=${migrated} skipped=${skipped}`);
}

main().catch((e) => { console.error('[migrate] fatal', e); process.exit(1); });

