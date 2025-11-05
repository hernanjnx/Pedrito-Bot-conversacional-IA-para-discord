import { Client, GatewayIntentBits, REST, Routes, ChatInputCommandInteraction } from 'discord.js';
import { env } from '../../env';
import { setDiscordClient } from '../../core/discordClient';
import { commandsJson } from './definitions';
import { routeInteraction } from './router';

export async function bootstrapBot() {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildVoiceStates,
    ],
  });

  const rest = new REST({ version: '10' }).setToken(env.DISCORD_BOT_TOKEN);
  setDiscordClient(client);

  client.once('ready', async () => {
    console.log(`[bot] Logged in as ${client.user?.tag}`);
    if (!client.user) return;

    // Clear global commands to avoid duplicates
    try {
      await rest.put(Routes.applicationCommands(client.user.id), { body: [] });
      console.log('[bot] Cleared legacy global commands');
    } catch (err) {
      console.warn('[bot] Could not clear global commands (non-fatal):', err instanceof Error ? err.message : String(err));
    }

    // Register per guild for instant availability
    const guilds = [...client.guilds.cache.values()];
    for (const g of guilds) {
      try {
        await rest.put(Routes.applicationGuildCommands(client.user.id, g.id), { body: commandsJson });
        console.log(`[bot] Registered commands in guild ${g.id} (${g.name})`);
      } catch (err) {
        console.error(`[bot] Failed to register commands in guild ${g.id}`, err);
      }
    }
  });

  client.on('guildCreate', async (g) => {
    if (!client.user) return;
    try {
      await rest.put(Routes.applicationGuildCommands(client.user.id, g.id), { body: commandsJson });
      console.log(`[bot] Registered commands on guildCreate ${g.id} (${g.name})`);
    } catch (err) {
      console.error(`[bot] Failed to register commands on guildCreate ${g.id}`, err);
    }
  });

  client.on('interactionCreate', async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    await routeInteraction(interaction as ChatInputCommandInteraction);
  });

  await client.login(env.DISCORD_BOT_TOKEN);
}

