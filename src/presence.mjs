import { ActivityType } from 'discord.js';

export function setReadyPresence(readyClient) {
  readyClient.user.setPresence({
    status: 'online',
    activities: [{
      name: '/help | cerberus-moderation.pages.dev',
      type: ActivityType.Playing,
    }],
  });
}
