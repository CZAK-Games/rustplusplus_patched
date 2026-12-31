/*
    Clan chat <-> Discord. The #clanchat channel is created only when the connected account is in a clan.
    Asking for the clan and its chat once per connection is also what makes the server send clan messages.
*/

const Constants = require('../util/constants.js');
const DiscordEmbeds = require('../discordTools/discordEmbeds.js');
const DiscordMessages = require('../discordTools/discordMessages.js');
const DiscordTools = require('../discordTools/discordTools.js');
const SetupGuildChannels = require('../discordTools/SetupGuildChannels.js');

const RETRY_MS = 15 * 1000;

async function request(rustplus, data) {
    if (!(await rustplus.waitForAvailableTokens(1))) return { error: 'tokens' };
    return await rustplus.sendRequestAsync(data, 10000).catch((e) => e);
}

/*  Looks for a clan; when there is one, makes sure the channel exists. A timeout is retried once. */
async function detect(rustplus, client, retry = true) {
    const response = await request(rustplus, { getClanInfo: {} });
    const clan = response?.clanInfo?.clanInfo;

    if (!clan) {
        if (retry && String(response).includes('Timeout')) {
            setTimeout(() => {
                if (client.rustplusInstances[rustplus.guildId] === rustplus) detect(rustplus, client, false);
            }, RETRY_MS);
        }
        else {
            rustplus.log('CLAN', `No clan chat: ${response?.error?.error ?? response?.error ?? response}`);
        }
        return;
    }

    await request(rustplus, { getClanChat: {} });

    const guild = DiscordTools.getGuild(rustplus.guildId);
    const category = guild.channels.cache.get(client.getInstance(rustplus.guildId).channelId.category);
    if (!category) return;

    await SetupGuildChannels.addTextChannel('clanchat', 'clanchat', client, guild, category, true);
    rustplus.log('CLAN', `Clan chat active: ${clan.name}`);
}

async function onMessage(rustplus, client, clanMessage) {
    const channelId = client.getInstance(rustplus.guildId).channelId.clanchat;
    if (!channelId) return;

    /* The bot's own message coming back: it is already in the Discord channel. */
    const sent = rustplus.clanMessagesSentByBot ?? [];
    const index = sent.indexOf(clanMessage.message);
    if (index !== -1 && clanMessage.steamId.toString() === rustplus.playerId) {
        sent.splice(index, 1);
        return;
    }

    await DiscordMessages.sendMessage(rustplus.guildId, {
        embeds: [DiscordEmbeds.getEmbed({
            color: Constants.COLOR_TEAMCHAT_DEFAULT,
            description: `**${clanMessage.name}**: ${clanMessage.message}`
        })]
    }, null, channelId);
}

async function send(rustplus, text) {
    const message = text.slice(0, Constants.MAX_LENGTH_TEAM_MESSAGE);
    if (!message.trim()) return;

    rustplus.clanMessagesSentByBot = [...(rustplus.clanMessagesSentByBot ?? []), message].slice(-20);
    const response = await request(rustplus, { sendClanMessage: { message: message } });
    if (!response?.success) {
        rustplus.log('CLAN', `Message not confirmed: ${response?.error?.error ?? response?.error ?? response}`);
    }
}

module.exports = { detect, onMessage, send };
