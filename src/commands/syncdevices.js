/*
    /syncdevices - fetches the servers and devices (Smart Switch, Smart Alarm, Storage Monitor) of the Rust+ account
    (app state and recent pairing history, what app.playrust.com shows) and adds the ones the bot does not have yet.
    Needs the Facepunch login token (/facepunchtoken). Administrators only.
*/

const Builder = require('@discordjs/builders');

const DiscordEmbeds = require('../discordTools/discordEmbeds.js');

module.exports = {
    name: 'syncdevices',

    getData(client, guildId) {
        return new Builder.SlashCommandBuilder()
            .setName('syncdevices')
            .setDescription('Fetch servers and devices from the Rust+ account (administrators only).')
            .addBooleanOption(option => option
                .setName('force')
                .setDescription('Also post the devices already in the bot to Discord again (e.g. after clearing channels).')
                .setRequired(false))
            .addBooleanOption(option => option
                .setName('new_servers')
                .setDescription('Also add servers paired recently that have no devices yet.')
                .setRequired(false));
    },

    async execute(client, interaction) {
        const verifyId = Math.floor(100000 + Math.random() * 900000);
        client.logInteraction(interaction, verifyId, 'slashCommand');

        if (!await client.validatePermissions(interaction)) return;

        if (!client.isAdministrator(interaction)) {
            const str = client.intlGet(interaction.guildId, 'missingPermission');
            await client.interactionReply(interaction, DiscordEmbeds.getActionInfoEmbed(1, str));
            return;
        }

        await interaction.deferReply({ ephemeral: true });

        const force = interaction.options.getBoolean('force') ?? false;
        const newServers = interaction.options.getBoolean('new_servers') ?? false;

        let str, failed = true;
        try {
            const result = await require('../util/FcmListener.js').syncPairingHistory(
                client, interaction.guild, force, newServers);

            if (result.error === 'noToken') {
                str = 'Brak tokenu Facepunch. Najpierw wklej go przez /facepunchtoken.';
            }
            else if (result.error) {
                str = 'Nie ustawiono konta (hoster) dla tego serwera Discord, najpierw dodaj dane logowania.';
            }
            else {
                failed = false;
                str = `Dodano: serwery ${result.servers}, przelaczniki ${result.switches}, ` +
                    `alarmy ${result.alarms}, monitory skrzynek ${result.storageMonitors}. ` +
                    `Pominieto (juz w bocie): ${result.existing}.`;
                if (result.serversWithoutDevices > 0) {
                    str += ` Serwery bez urzadzen do dodania (pominiete): ${result.serversWithoutDevices}.`;
                }
                if (result.noServer > 0) {
                    str += ` ${result.noServer} urzadzen bez serwera w bocie.`;
                }
                if (force) {
                    const r = result.reposted;
                    str += ` Force: ponownie wyslano na Discord przelaczniki ${r.switches}, alarmy ${r.alarms}, ` +
                        `monitory skrzynek ${r.storageMonitors}` +
                        (result.repostScope === 'connected' ?
                            ' (tylko serwer, z ktorym bot jest polaczony).' :
                            ' (bot nie jest polaczony z serwerem, wyslano urzadzenia ze wszystkich serwerow).');
                    if (result.repostSkipped > 0) {
                        str += ` Pominieto monitory skrzynek z innych serwerow: ${result.repostSkipped}.`;
                    }
                }
                if (result.failed > 0) str += ` Bledy: ${result.failed}, szczegoly w logu.`;
                if (result.sourceErrors.length > 0) str += ` Nie udalo sie pobrac: ${result.sourceErrors.join('; ')}.`;
            }
        }
        catch (e) {
            client.log('ERROR', `/syncdevices: ${e}`, 'error');
            str = `Nie udalo sie pobrac historii: ${e.message}`;
        }

        await client.interactionEditReply(interaction, DiscordEmbeds.getActionInfoEmbed(failed ? 1 : 0, str));
    },
};
