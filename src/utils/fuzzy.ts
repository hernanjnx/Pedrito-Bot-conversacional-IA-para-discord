export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const al = a.length, bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;
  const prev = new Array(bl + 1);
  const curr = new Array(bl + 1);
  for (let j = 0; j <= bl; j++) prev[j] = j;
  for (let i = 1; i <= al; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= bl; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        curr[j - 1] + 1,
        prev[j] + 1,
        prev[j - 1] + cost,
      );
    }
    for (let j = 0; j <= bl; j++) prev[j] = curr[j];
  }
  return prev[bl];
}

export function normalizeEs(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}+/gu, '')
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function containsWakeWordFuzzy(text: string, wakeWords: string[], maxEdits = 2): { matched: string; via: 'exact' | 'fuzzy'; dist?: number } | null {
  const normText = normalizeEs(text);
  const tokens = normText.split(' ').filter(Boolean);
  const normKeys = wakeWords.map((w) => normalizeEs(w));
  // Fast exact pass
  for (const k of normKeys) {
    if (k && normText.includes(k)) return { matched: k, via: 'exact' };
  }
  // Fuzzy pass token-wise
  for (const t of tokens) {
    for (const k of normKeys) {
      if (!k) continue;
      const len = Math.max(k.length, t.length);
      const thr = Math.min(maxEdits, len <= 6 ? 1 : 2);
      const d = levenshtein(t, k);
      if (d <= thr) return { matched: k, via: 'fuzzy', dist: d };
    }
  }
  return null;
}

