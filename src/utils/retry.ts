export async function retry<T>(fn: () => Promise<T>, attempts = 3, delaysMs = [100, 300, 900]): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const delay = delaysMs[i] ?? delaysMs[delaysMs.length - 1];
      if (i < attempts - 1) {
        await new Promise((res) => setTimeout(res, delay));
      }
    }
  }
  throw lastErr;
}

