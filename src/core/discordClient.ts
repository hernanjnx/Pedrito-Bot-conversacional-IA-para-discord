import type { Client } from 'discord.js';

let clientRef: Client | null = null;

export function setDiscordClient(c: Client) {
  clientRef = c;
}

export function getDiscordClient(): Client | null {
  return clientRef;
}

