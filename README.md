# Cerberus Moderation

<img src="logo.png" alt="Cerberus bot logo" width="144">

Permission-scoped Discord moderation by [Cerberus Bots](https://github.com/Cerberus-Bots). This is a universal server-install bot, not a live hosted bot. Music and Tickets remain separate applications.

## Commands

| Command | Purpose | Required staff permission |
| --- | --- | --- |
| /help | Private help | None |
| /warn | Record a warning for a member without sending them a DM | Moderate Members |
| /warnings | Read a member's last five staff-only warnings | Moderate Members |
| /timeout | Confirmed timeout for 1–1440 minutes | Moderate Members |
| /purge | Confirmed deletion of up to 20 recent messages in a regular text channel | Manage Messages |

Staff permissions are verified at runtime, in addition to Discord's default command permissions. Warnings and timeouts respect role hierarchy; server owners, administrators, self-targeting and bots cannot be targets. Timeout also requires bot moderation permission and role hierarchy. Purge skips messages older than 14 days. Commands respond privately and disable mentions. No privileged Gateway intents, automated bans, background surveillance or Administrator permission are required.

## Setup

1. Use Node.js 24 and npm. Run `npm ci --ignore-scripts`.
2. Create a dedicated Discord application and bot in the Discord Developer Portal.
3. Enable **Guild Install** (not User Install) in the Developer Portal and install it in a test server with the `bot` and `applications.commands` scopes. Grant only View Channels, Read Message History, Send Messages, Moderate Members and Manage Messages in channels where those commands should work. Never grant Administrator. Put the bot role only above the roles it genuinely needs to moderate.
4. Copy `.env.example` to `.env`, fill your token and application ID. No server (guild) ID is required. Keep the token private.
5. Run `npm run register` (replaces this dedicated application's global slash-command definitions, not other bots). Run `npm start`.
6. Test with nonprivileged staff and disposable test channels before granting production access. Nothing deploys automatically.

The bot handles server-only commands in every guild where it is installed. It does not accept DMs or user installs. Global commands may take time to propagate. Each server owner chooses to install it and grants scoped permissions; there is no Administrator requirement.

For a dedicated application's install link use https://discord.com/oauth2/authorize?client_id=YOUR_APPLICATION_ID&scope=bot%20applications.commands&permissions=1099511704576 (View Channels, Send Messages, Read Message History, Manage Messages, Moderate Members). Replace the placeholder with your application's ID and verify the permissions in Discord before approving. Remove powers you do not need; they are enforced at runtime.

### Data

Warnings are stored in a SQLite database under `CERBERUS_DATA_DIR`, scoped per server and member. They contain user and moderator IDs, a brief staff-only reason and timestamp. Do not put credentials, personal information or other sensitive content into reasons. Configure a persistent private volume for hosting; back up this directory securely. The current version does not automatically prune warnings: the server owner is responsible for retention and applicable privacy requirements. Timeout and deletion actions are recorded by Discord's own audit mechanisms where supported. No prompts or chat messages are sent to an external provider.

### Test

`npm run check` runs syntax checks and node:test unit/mocked interaction tests. No bot credentials or live Discord requests are needed.

MIT licensed.
