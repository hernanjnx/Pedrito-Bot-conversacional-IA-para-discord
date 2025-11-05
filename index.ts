import { bootstrapBot } from './src/bot/commands';

async function ensureVoiceCrypto(): Promise<void> {
  const sodiumModule = await import('libsodium-wrappers');
  const sodium = (sodiumModule as any)?.default ?? (sodiumModule as any);
  if (sodium?.ready instanceof Promise) {
    await sodium.ready;
  } else if (typeof sodium?.ready === 'function') {
    await sodium.ready();
  }
  // Ensure the optional DAVE dependency is resolved before voice connections need it.
  await import('@snazzah/davey');
}

async function main() {
  await ensureVoiceCrypto();
  await bootstrapBot();
}

main().catch((err) => {
  console.error('Fatal error during bootstrap:', err);
  process.exit(1);
});

