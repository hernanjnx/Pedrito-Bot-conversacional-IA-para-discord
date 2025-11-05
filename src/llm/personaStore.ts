import { DEFAULT_VERBOSITY, Persona, ensurePersonaLimits } from '../core/session';
import { readJson, ensureDir } from '../utils/fsutil';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const baseDir = path.join('data', 'personas');

// Ensure dynamic ESM import even when compiled to CommonJS (avoid TS downlevel to require()).
async function importEsm(specifier: string): Promise<any> {
  // eslint-disable-next-line no-new-func
  const fn = new Function('u', 'return import(u)');
  return fn(specifier);
}

function normalizePersonaKey(name: string): string {
  let n = (name || '').trim();
  for (;;) {
    const lower = n.toLowerCase();
    if (lower.endsWith('.mjs')) n = n.slice(0, -4);
    else if (lower.endsWith('.json')) n = n.slice(0, -5);
    else break;
  }
  n = n.replace(/[\\/]+/g, ' ').replace(/\s+/g, ' ').trim();
  return n;
}

function fileForJson(guildId: string, name: string) {
  return path.join(baseDir, guildId, `${name}.json`);
}

function fileForModule(guildId: string, name: string) {
  return path.join(baseDir, guildId, `${name}.mjs`);
}

export async function savePersona(guildId: string, name: string, persona: Persona) {
  const key = normalizePersonaKey(name);
  const file = fileForModule(guildId, key);
  await ensureDir(path.dirname(file));
  const normalized = ensurePersonaLimits({ ...persona }, DEFAULT_VERBOSITY);
  const src = `// Auto-generated persona module\n// Edit freely. Export default must remain a plain object.\n\nexport default ${JSON.stringify(normalized, null, 2)};\n`;
  await (await import('node:fs/promises')).writeFile(file, src, 'utf8');
}

export async function loadPersona(guildId: string, name: string): Promise<Persona | null> {
  const key = normalizePersonaKey(name);
  const dir = path.join(baseDir, guildId);
  try {
    const files = await (await import('node:fs/promises')).readdir(dir);
    // Find any file whose base name (after stripping repeated extensions) equals key
    const candidates: string[] = [];
    for (const f of files) {
      let b = f;
      for (;;) {
        const lower = b.toLowerCase();
        if (lower.endsWith('.mjs')) b = b.slice(0, -4);
        else if (lower.endsWith('.json')) b = b.slice(0, -5);
        else break;
      }
      if (normalizePersonaKey(b) === key) candidates.push(path.join(dir, f));
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => {
      const ae = a.toLowerCase().endsWith('.mjs') ? 0 : 1;
      const be = b.toLowerCase().endsWith('.mjs') ? 0 : 1;
      if (ae !== be) return ae - be;
      return a.length - b.length; // prefer shortest (avoid double extensions)
    });
    const file = candidates[0];
    if (file.toLowerCase().endsWith('.mjs')) {
      const url = pathToFileURL(path.resolve(file));
      const mod: any = await importEsm(url.href + `?t=${Date.now()}`);
      const p = (mod?.default || mod?.persona) as Persona | any;
      if (!p) return null;
      if (!('name' in p)) p.name = key;
      if (!Array.isArray(p.apodos)) p.apodos = [];
      if (typeof p.private !== 'boolean') p.private = false;
      if (typeof p.mode !== 'string') p.mode = 'assistant';
  return ensurePersonaLimits(p as Persona);
    } else {
      const p = await readJson<Persona | any>(file, null as any);
      if (!p) return null;
      if (!('name' in p)) p.name = key;
      if (!Array.isArray(p.apodos)) p.apodos = [];
      if (typeof p.private !== 'boolean') p.private = false;
      if (typeof p.mode !== 'string') p.mode = 'assistant';
  return ensurePersonaLimits(p as Persona);
    }
  } catch {
    return null;
  }
}

export async function listPersonaNames(guildId: string): Promise<string[]> {
  const dir = path.join(baseDir, guildId);
  await ensureDir(dir);
  try {
    const items = await (await import('node:fs/promises')).readdir(dir);
    const names = new Set<string>();
    for (const f of items) {
      let base = f;
      for (;;) {
        const lower = base.toLowerCase();
        if (lower.endsWith('.mjs')) base = base.slice(0, -4);
        else if (lower.endsWith('.json')) base = base.slice(0, -5);
        else break;
      }
      const key = normalizePersonaKey(base);
      if (key) names.add(key);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}
