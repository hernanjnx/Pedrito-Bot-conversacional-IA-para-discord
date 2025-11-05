#!/usr/bin/env tsx
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { savePersona } from '../src/llm/personaStore';

async function exists(p: string) {
  try { await fs.stat(p); return true; } catch { return false; }
}

async function* walk(dir: string): AsyncGenerator<string> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(full);
    else yield full;
  }
}

async function main() {
  const baseDir = path.join('data', 'personas');
  if (!(await exists(baseDir))) {
    console.log('[migrate] personas directory not found:', baseDir);
    return;
  }
  const deleteJson = process.argv.includes('--delete-json');
  let migrated = 0;
  let skipped = 0;
  for await (const file of walk(baseDir)) {
    if (!file.endsWith('.json')) continue;
    const rel = path.relative(baseDir, file);
    const parts = rel.split(path.sep);
    if (parts.length !== 2) { skipped++; continue; }
    const guildId = parts[0];
    const name = parts[1].replace(/\.json$/, '');
    const mjs = path.join(baseDir, guildId, `${name}.mjs`);
    try {
      if (await exists(mjs)) {
        console.log(`[skip] ${guildId}/${name} -> already migrated (.mjs exists)`);
        skipped++;
        continue;
      }
      const raw = await fs.readFile(file, 'utf8');
      const persona = JSON.parse(raw);
      await savePersona(guildId, name, persona);
      console.log(`[ok] migrated ${guildId}/${name}.json -> .mjs`);
      migrated++;
      if (deleteJson) {
        await fs.unlink(file);
        console.log(`[ok] deleted ${rel}`);
      }
    } catch (e) {
      console.warn('[migrate] failed for', rel, e instanceof Error ? e.message : String(e));
      skipped++;
    }
  }
  console.log(`[migrate] done. migrated=${migrated} skipped=${skipped}`);
}

main().catch((e) => {
  console.error('[migrate] fatal', e);
  process.exit(1);
});

