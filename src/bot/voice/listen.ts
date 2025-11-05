import { EndBehaviorType } from '@discordjs/voice';
import { sessions } from '../../core/session';
import { getDiscordClient } from '../../core/discordClient';
import { captureAndProcessTurn } from './processor';

export function startListening(guildId: string) {
  const session = sessions.get(guildId);
  if (!session?.connection || !session.player) return;
  if (session.listeningStarted) return;
  session.listeningStarted = true;

  const receiver = session.connection.receiver;

  receiver.speaking.on('start', async (userId) => {
    if (!session.connection) return;
    // Ignore bots and configured ignored users
    try {
      const client = getDiscordClient();
      const guild = client?.guilds.cache.get(guildId) || (client ? await client.guilds.fetch(guildId) : null);
      const member = guild ? (guild.members.cache.get(userId) || await guild.members.fetch(userId)) : null;
      if (member?.user?.bot) return;
      const name = member?.displayName || member?.user?.globalName || member?.user?.username || '';
      if (name && name.toLowerCase().startsWith('marcos') && name.includes('�Y~^')) return;
      if (session.ignoreUserIds.has(userId)) return;
    } catch {}
    if (session.busy) {
      // Drop new speech events while a turn is active
      return;
    }
    // Avoid duplicate subscriptions for the same user
    if (session.capturingUsers.has(userId)) return;
    session.capturingUsers.add(userId);

    const opusStream = receiver.subscribe(userId, {
      end: { behavior: EndBehaviorType.AfterSilence, duration: 400 },
    });

    captureAndProcessTurn(guildId, opusStream as any, userId).catch((err) => {
      console.error('[pipeline] error', err);
      try { sessions.get(guildId)?.capturingUsers.delete(userId); } catch {}
    });
  });
}

