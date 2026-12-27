import { Client, Events, GatewayIntentBits } from 'discord.js';
import { resolve } from 'node:path';
import { openWarnings } from './storage.mjs';
import { handleInteraction } from './moderation.mjs';
import { setReadyPresence } from './presence.mjs';

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('Configuration requires DISCORD_TOKEN.');
  process.exit(1);
}
const warnings = openWarnings(resolve(process.env.CERBERUS_DATA_DIR || './data', 'warnings.sqlite'));
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.once(Events.ClientReady, readyClient => {
  try { setReadyPresence(readyClient); }
  catch { console.error('Could not set Discord presence.'); }
  console.log('Cerberus Moderation is connected.');
});
client.on(Events.Error, () => console.error('Discord connection error.'));
client.on(Events.InteractionCreate, interaction => {
  handleInteraction(interaction, warnings).catch(() => console.error('Interaction failed; no details logged.'));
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
