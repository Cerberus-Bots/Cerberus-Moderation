import { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType, ApplicationIntegrationType } from 'discord.js';

const staff = (name, description, permission) => new SlashCommandBuilder()
  .setName(name).setDescription(description)
  .setContexts(InteractionContextType.Guild).setIntegrationTypes(ApplicationIntegrationType.GuildInstall)
  .setDefaultMemberPermissions(permission);
const target = option => option.setName('member').setDescription('Server member').setRequired(true);
const reason = option => option.setName('reason').setDescription('Brief staff-only reason (no private information)').setRequired(true).setMaxLength(160);
const confirm = option => option.setName('confirm').setDescription('Confirm this action').setRequired(true);

export const commands = [
  new SlashCommandBuilder().setName('help').setDescription('Show Cerberus Moderation commands').setContexts(InteractionContextType.Guild).setIntegrationTypes(ApplicationIntegrationType.GuildInstall),
  staff('warn', 'Record a staff-only member warning', PermissionFlagsBits.ModerateMembers)
    .addUserOption(target).addStringOption(reason),
  staff('warnings', 'View the five newest warnings for a member', PermissionFlagsBits.ModerateMembers)
    .addUserOption(target),
  staff('timeout', 'Temporarily prevent a member from sending messages', PermissionFlagsBits.ModerateMembers)
    .addUserOption(target)
    .addIntegerOption(o => o.setName('minutes').setDescription('Timeout duration, 1–1440 minutes').setRequired(true).setMinValue(1).setMaxValue(1440))
    .addStringOption(reason).addBooleanOption(confirm),
  staff('purge', 'Delete 2–20 recent messages in this text channel', PermissionFlagsBits.ManageMessages)
    .addIntegerOption(o => o.setName('count').setDescription('Maximum number of recent messages').setRequired(true).setMinValue(2).setMaxValue(20))
    .addBooleanOption(confirm)
].map(command => command.toJSON());
