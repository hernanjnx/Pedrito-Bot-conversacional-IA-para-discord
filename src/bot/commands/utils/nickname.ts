import { getDiscordClient } from '../../../core/discordClient';

export async function maybeUpdateBotNickname(guildId: string, name: string) {
  try {
    const client = getDiscordClient();
    if (!client) return;
    const g = client.guilds.cache.get(guildId) || await client.guilds.fetch(guildId);
    const me = g.members.me || await g.members.fetchMe();
    if (!me) return;
    const current = me.nickname || me.user.username;
    if (current === name) return;
    await me.setNickname(name).catch(() => {});
  } catch {
    // insufficient permissions or context; ignore
  }
}

