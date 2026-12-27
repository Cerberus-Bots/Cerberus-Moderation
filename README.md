<p align="center">
  <img src="./logo.png" width="140" alt="Cerberus Moderation mint shield logo">
</p>

<h1 align="center">Cerberus Moderation</h1>
<p align="center">Guardian tools for Discord communities · Private, permission-aware moderation</p>
<p align="center">
  <a href="https://cerberus-moderation.pages.dev/">Website</a> ·
  <a href="https://github.com/Cerberus-Bots">Cerberus Bots</a> ·
  <a href="#setup">Self-host setup</a> ·
  <a href="./LICENSE">MIT license</a>
</p>

Cerberus Moderation is a universal server-install application with a mint guardian theme. Source is available for self-hosting; public hosted bot availability and the official brand invite have not been verified. Music and Tickets remain separate applications.

## Commands

| Command | Purpose | Required staff permission |
| --- | --- | --- |
| `/help` | Private help and website link | None |
| `/warn` | Record a warning for a member without sending them a DM | Moderate Members |
| `/warnings` | Read a member's last five staff-only warnings | Moderate Members |
| `/timeout` | Confirmed timeout for 1–1440 minutes | Moderate Members |
| `/purge` | Confirmed deletion of up to 20 recent messages in a regular text channel | Manage Messages |

Staff permissions are verified at runtime, in addition to Discord's default command permissions. Warnings and timeouts respect role hierarchy; server owners, administrators, self-targeting and bots cannot be targets. Timeout also requires bot moderation permission and role hierarchy. Purge skips messages older than 14 days. The mint Guardian embeds identify success, information, denied actions and uncertain outcomes using text labels, not color alone. Responses are private and disable mentions. No privileged Gateway intents, automated bans, background surveillance or Administrator permission are required.

## Setup

1. Clone this repository and use Node.js 24 and npm. Run `npm ci --ignore-scripts` inside the project folder.
2. Create a dedicated Discord application and bot in the [Discord Developer Portal](https://discord.com/developers/applications).
3. Enable **Guild Install** (not User Install) in the Developer Portal and install it in a test server with the `bot` and `applications.commands` scopes. Grant only View Channels, Read Message History, Send Messages, Moderate Members and Manage Messages in channels where those commands should work. Never grant Administrator. Put the bot role only above the roles it genuinely needs to moderate.
4. Copy [`.env.example`](./.env.example) to `.env`, fill your token and application ID. No server (guild) ID is required. Keep the token private.
5. Run `npm run register` (replaces this dedicated application's global slash-command definitions, not other bots). Run `npm start`.
6. Test with nonprivileged staff and disposable test channels before granting production access. Nothing deploys automatically.

The bot handles server-only commands in every guild where it is installed. It does not accept DMs or user installs. Global commands may take time to propagate. Each server owner chooses to install it and grants scoped permissions; there is no Administrator requirement.

### Invite your own application

Use the Developer Portal's installation settings for your dedicated test application, or replace `YOUR_APPLICATION_ID` in this template:

```text
https://discord.com/oauth2/authorize?client_id=YOUR_APPLICATION_ID&integration_type=0&scope=bot%20applications.commands&permissions=1099511704576
```

The template requests Guild Install and only View Channel, Send Messages, Read Message History, Manage Messages and Moderate Members. Review the actual Discord authorization screen, remove powers you do not need, and only invite to a server you control or administer. It is not an official hosted Cerberus invite.

## Data & privacy

Warnings are stored in a SQLite database under `CERBERUS_DATA_DIR`, scoped per server and member. They contain user and moderator IDs, a brief staff-only reason and timestamp. Do not put credentials, personal information or other sensitive content into reasons. Configure a persistent private volume for hosting; back up this directory securely. The current version does not automatically prune warnings: the server owner is responsible for retention and applicable privacy requirements. Timeout and deletion actions are recorded by Discord's own audit mechanisms where supported. No prompts or chat messages are sent to an external provider.

## Test

`npm run check` runs syntax checks and node:test unit/mocked interaction tests. No bot credentials or live Discord requests are needed.

See the [MIT license](./LICENSE).
