import { ActivityType } from 'discord.js';

export function setReadyPresence(readyClient) {
  readyClient.user.setPresence({
    status: 'online',
    activities: [{
      name: '/help | https://cerberus-moderation.pages.dev/',
      type: ActivityType.Playing,
    }],
  });
}
