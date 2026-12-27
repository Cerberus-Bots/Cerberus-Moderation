import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';

export const WEBSITE = 'https://cerberus-moderation.pages.dev/';
const LOGO = 'https://raw.githubusercontent.com/Cerberus-Bots/Cerberus-Moderation/main/logo.png';
const PALETTE = Object.freeze({ guide: 0x85f8ce, success: 0x5ed6a5, info: 0x4c9d85, denied: 0xeac46f, error: 0xf18d86 });
const TITLES = Object.freeze({
  warn: 'Warning recorded',
  warnings: 'Member warnings',
  timeout: 'Timeout result',
  purge: 'Channel cleanup result',
});

function card(title, description, kind) {
  return new EmbedBuilder()
    .setAuthor({ name: 'Cerberus Moderation · Guardian', iconURL: LOGO })
    .setColor(PALETTE[kind])
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: 'Private response · Server-scoped moderation' });
}
const safe = () => ({ parse: [], repliedUser: false });

export function helpReply(description) {
  return {
    embeds: [card('Cerberus Moderation', description, 'guide').setURL(WEBSITE).setThumbnail(LOGO)],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Cerberus Moderation website').setStyle(ButtonStyle.Link).setURL(WEBSITE)
    )],
    allowedMentions: safe(),
  };
}

export function actionReply(command, description, kind = 'success') {
  const title = kind === 'denied' ? 'Action not permitted' :
    kind === 'error' ? 'Action could not be verified' : (TITLES[command] ?? 'Moderation result');
  return {
    embeds: [card(title, description, kind)],
    allowedMentions: safe(),
  };
}
