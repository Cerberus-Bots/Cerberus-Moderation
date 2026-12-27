import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ChannelType, MessageFlags, PermissionFlagsBits as P } from 'discord.js';

class ModerationError extends Error {}
const deny = (message) => { throw new ModerationError(message); };
const allow = (permissions, permission) => permissions?.has(permission) === true;
const text = (value) => typeof value === 'string' ? value.trim() : '';
const reason = (value) => {
  const result = text(value);
  if (!result || result.length > 160 || /[\u0000-\u001f\u007f]/u.test(result)) deny('Provide a brief reason (1–160 characters, one line).');
  return result;
};
const range = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const escape = value => String(value).replace(/[\\`*_~|<>]/g, '\\$&');
const payload = content => ({ content, allowedMentions: { parse: [], repliedUser: false } });

function requirePermission(interaction, permission) {
  if (!allow(interaction.memberPermissions, permission)) deny('You do not have the required permission in this server.');
}

async function targetMember(interaction) {
  const id = interaction.options.getUser('member', true).id;
  try {
    return await interaction.guild.members.fetch({ user: id, force: true });
  } catch {
    deny('That member is no longer in this server or could not be located.');
  }
}

async function checkTarget(interaction, target) {
  const guild = interaction.guild;
  if (target.id === guild.ownerId || target.id === interaction.user.id || target.user?.bot) {
    deny('You cannot moderate the server owner, yourself or another bot.');
  }
  if (allow(target.permissions, P.Administrator)) deny('You cannot moderate a server administrator.');
  const actor = await guild.members.fetch({ user: interaction.user.id, force: true });
  if (!allow(actor.permissions, P.ModerateMembers)) deny('Your moderator permissions have changed.');
  if (actor.id !== guild.ownerId && actor.roles.highest.comparePositionTo(target.roles.highest) <= 0) {
    deny('You can only moderate members below your highest role.');
  }
}

const WEBSITE = 'https://cerberus-moderation.pages.dev/';
const HELP = [
  '/warn — record a staff-only warning (does not DM the member)',
  '/warnings — read the last five warnings',
  '/timeout — apply a confirmed 1–1440 minute timeout',
  '/purge — delete up to 20 recent messages after explicit confirmation',
  'Staff permissions and role hierarchy are checked before changes.'
].join('\n');

export async function runCommand(interaction, warnings) {
  if (!interaction.isChatInputCommand()) return;
  // Never leak staff responses or mentions into a public channel.
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  let result;
  try {
    if (!interaction.inGuild() || !interaction.guild) deny('Use this command in a Discord server.');
    switch (interaction.commandName) {
      case 'help':
        return await interaction.editReply({
          embeds: [new EmbedBuilder().setTitle('Cerberus Moderation').setURL(WEBSITE).setColor(0x85f8ce).setDescription(HELP)],
          components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setLabel('Cerberus Moderation website').setStyle(ButtonStyle.Link).setURL(WEBSITE)
          )],
          allowedMentions: { parse: [], repliedUser: false },
        });
      case 'warn': {
        requirePermission(interaction, P.ModerateMembers);
        const member = await targetMember(interaction);
        await checkTarget(interaction, member);
        const why = reason(interaction.options.getString('reason', true));
        const id = warnings.add(interaction.guild.id, member.id, interaction.user.id, why);
        result = `Warning #${id} recorded for user ID ${member.id}. No direct message was sent.`;
        break;
      }
      case 'warnings': {
        requirePermission(interaction, P.ModerateMembers);
        const member = await targetMember(interaction);
        await checkTarget(interaction, member);
        const rows = warnings.recent(interaction.guild.id, member.id);
        result = rows.length
          ? ['**Recent warnings (staff only)**', ...rows.map(r => `#${r.id} · ${r.created_at.slice(0,10)} · ${escape(r.reason)}`)].join('\n')
          : 'No warnings recorded for this member in this server.';
        break;
      }
      case 'timeout': {
        requirePermission(interaction, P.ModerateMembers);
        const minutes = interaction.options.getInteger('minutes', true);
        if (!range(minutes, 1, 1440)) deny('Timeout must be 1–1440 minutes.');
        if (interaction.options.getBoolean('confirm', true) !== true) deny('No timeout applied. Select confirm: true to authorize it.');
        const member = await targetMember(interaction);
        await checkTarget(interaction, member);
        const why = reason(interaction.options.getString('reason', true));
        if (!allow(interaction.appPermissions, P.ModerateMembers) || !member.moderatable) {
          deny('The bot needs Moderate Members permission and a higher role than the target.');
        }
        await member.timeout(minutes * 60_000, why);
        result = `Timeout applied for ${minutes} minute(s) to user ID ${member.id}.`;
        break;
      }
      case 'purge': {
        requirePermission(interaction, P.ManageMessages);
        const count = interaction.options.getInteger('count', true);
        if (!range(count, 2, 20)) deny('Select between 2 and 20 messages.');
        if (interaction.options.getBoolean('confirm', true) !== true) deny('No messages deleted. Select confirm: true to authorize deletion.');
        if (interaction.channel?.type !== ChannelType.GuildText || typeof interaction.channel.bulkDelete !== 'function') {
          deny('Use /purge in a regular server text channel.');
        }
        if (![P.ViewChannel, P.ReadMessageHistory, P.ManageMessages].every(p => allow(interaction.appPermissions, p))) {
          deny('The bot needs View Channel, Read Message History and Manage Messages in this channel.');
        }
        // Do not trust the permission snapshot from before deferReply. Re-fetch
        // the actor and channel before resolving messages and again before deletion.
        async function currentPurgeChannel() {
          const channel = await interaction.guild.channels.fetch(interaction.channel.id, { force: true });
          if (channel?.type !== ChannelType.GuildText || typeof channel.bulkDelete !== 'function') {
            deny('Use /purge in a regular server text channel.');
          }
          const actor = await interaction.guild.members.fetch({ user: interaction.user.id, force: true });
          const current = channel.permissionsFor(actor);
          if (![P.ViewChannel, P.ManageMessages].every(p => allow(current, p))) {
            deny('Your permission to manage messages in this channel has changed.');
          }
          return channel;
        }
        const channel = await currentPurgeChannel();
        // Resolve a bounded list before the final authorization check; passing a
        // number into bulkDelete would do an extra awaited fetch after the check.
        // Keep Discord.js's normal message-cache behavior: its single-message
        // bulkDelete path reports the deleted count using the cached message.
        const messages = await channel.messages.fetch({ limit: count, cache: true });
        const ids = [...messages.keys()];
        const authorized = await currentPurgeChannel();
        const deleted = await authorized.bulkDelete(ids, true);
        result = `Deleted ${deleted.size} message(s). Messages older than 14 days were skipped.`;
        break;
      }
      default:
        deny('Unknown command. Run /help.');
    }
  } catch (error) {
    // Provider errors can contain sensitive information. Do not echo raw details.
    result = error instanceof ModerationError ? error.message : 'The action could not be verified. Check bot permissions or the server audit log before retrying.';
  }
  await interaction.editReply(payload(result));
}

// The same bot accepts guild interactions from any server where it is installed.
// All permissions and warning lookups stay scoped to the interaction's guild.
export function handleInteraction(interaction, warnings) {
  return runCommand(interaction, warnings);
}
