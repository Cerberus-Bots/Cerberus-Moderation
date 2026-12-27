import { REST, Routes } from 'discord.js';
import { commands } from './commands.mjs';

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.DISCORD_CLIENT_ID;
const guildId = process.env.DISCORD_GUILD_ID;
if (!token || !/^\d{17,20}$/.test(clientId ?? '') || !/^\d{17,20}$/.test(guildId ?? '')) {
  console.error('Configuration requires DISCORD_TOKEN, DISCORD_CLIENT_ID and DISCORD_GUILD_ID.');
  process.exit(1);
}
try {
  // This application should be dedicated to Cerberus Moderation. Register only
  // within the requested test/approved guild, never globally.
  await new REST({ version: '10' }).setToken(token).put(Routes.applicationGuildCommands(clientId,guildId), { body: commands });
  console.log('Cerberus Moderation guild commands registered.');
} catch {
  console.error('Command registration failed. Verify application identity, guild and token.');
  process.exitCode = 1;
}
