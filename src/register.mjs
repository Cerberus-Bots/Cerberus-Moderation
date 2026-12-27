import { REST, Routes } from 'discord.js';
import { pathToFileURL } from 'node:url';
import { commands } from './commands.mjs';

// Only run this for the dedicated Moderation application: global registration
// replaces that application's global command definitions, not other applications.
export async function registerCommands({ token, clientId, createRest = () => new REST({version: 10}) }) {
  if (!token || !/^\d{17,20}$/.test(clientId ?? '')) {
    throw new Error('Configuration requires DISCORD_TOKEN and DISCORD_CLIENT_ID.');
  }
  await createRest().setToken(token).put(Routes.applicationCommands(clientId), { body: commands });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await registerCommands({token: process.env.DISCORD_TOKEN, clientId: process.env.DISCORD_CLIENT_ID});
    console.log('Cerberus Moderation global server commands registered.');
  } catch {
    console.error('Command registration failed. Verify the dedicated application ID and bot token.');
    process.exitCode = 1;
  }
}
