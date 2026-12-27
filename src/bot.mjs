import { Client, Events, GatewayIntentBits } from 'discord.js';
import { resolve } from 'node:path';
import { openWarnings } from './storage.mjs';
import { runCommand } from './moderation.mjs';

const token = process.env.DISCORD_TOKEN;
const guildId = process.env.DISCORD_GUILD_ID;
if (!token || !/^\d{17,20}$/.test(guildId ?? '')) {
  console.error('Configuration requires DISCORD_TOKEN and a valid DISCORD_GUILD_ID.');
  process.exit(1);
}
const warnings = openWarnings(resolve(process.env.CERBERUS_DATA_DIR || './data', 'warnings.sqlite'));
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.once(Events.ClientReady, () => console.log('Cerberus Moderation is connected.'));
client.on(Events.Error, () => console.error('Discord connection error.'));
client.on(Events.InteractionCreate, interaction => {
  if (!interaction.isChatInputCommand() || interaction.guildId !== guildId) return;
  runCommand(interaction, warnings).catch(() => console.error('Interaction failed; no details logged.'));
});
const stop = () => {
  client.destroy();
  warnings.close();
  process.exit(0);
};
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
try {
  await client.login(token);
} catch {
  console.error('Could not log in. Verify the bot token and connectivity.');
  client.destroy();
  warnings.close();
  process.exitCode = 1;
}
