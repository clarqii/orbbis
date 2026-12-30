// O corpo desta função é o index.js que vai dentro do ZIP de cada bot.
// Ele é sempre igual: tudo o que a pessoa configura fica no config.json.
// Assim nenhum texto digitado no editor consegue quebrar o código do bot.
function botRuntime() {
// Bot criado com o Orbbis. As configurações ficam em config.json e o token em .env
const {
  Client, GatewayIntentBits, Partials, ActivityType, Events, EmbedBuilder, PermissionFlagsBits,
  ModalBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
  TextInputBuilder, TextInputStyle, ChannelType, MessageFlags,
} = require('discord.js');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const config = require('./config.json');

const pt = config.lang === 'pt';
const t = (ptText, enText) => (pt ? ptText : enText);
const sys = config.systems;
const commands = config.commands;
const slashCommands = commands.filter(c => c.prefix === '/');
const prefixCommands = commands.filter(c => c.prefix !== '/');
const EPHEMERAL = MessageFlags.Ephemeral;
const MINUTE = 60000;

// Só pede ao Discord as permissões de leitura que os sistemas ligados usam
const readsMessages = Boolean(sys.automod || prefixCommands.length || (sys.logs && (sys.logs.logs_msg_edit || sys.logs.logs_msg_delete)));
const seesMembers = Boolean(sys.welcome || sys.goodbye || sys.autorole || (sys.logs && (sys.logs.logs_joins || sys.logs.logs_leaves)));
const intents = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessageReactions, GatewayIntentBits.GuildModeration];
if (readsMessages) intents.push(GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent);
if (seesMembers) intents.push(GatewayIntentBits.GuildMembers);

const client = new Client({ intents, partials: [Partials.Message, Partials.Channel, Partials.Reaction] });
const recentMessages = new Map();

// ── Dados que sobrevivem a um reinício: avisos, sorteios e enquetes em andamento ──
// Ficam em data.json. Em hospedagens que apagam os arquivos, aponte DATA_DIR para um disco ou volume
const DATA_FILE = path.join(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || __dirname, 'data.json');
const data = { warnings: {}, timed: [] };
try {
  const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  if (saved && typeof saved.warnings === 'object' && saved.warnings && !Array.isArray(saved.warnings)) data.warnings = saved.warnings;
  if (saved && Array.isArray(saved.timed)) data.timed = saved.timed.filter(x => x && x.id && x.channel && Number.isFinite(x.ends));
} catch (err) {
  if (err.code !== 'ENOENT') {
    console.warn(t(`Não consegui ler ${DATA_FILE}: ${err.message}. O bot vai começar sem os dados antigos.`, `Could not read ${DATA_FILE}: ${err.message}. The bot will start without the old data.`));
    try { fs.copyFileSync(DATA_FILE, `${DATA_FILE}.bak`); } catch { /* sem cópia, segue */ }
  }
}
function saveData() {
  try {
    // Escreve ao lado e troca no fim: se o bot cair no meio, o arquivo antigo continua inteiro
    fs.writeFileSync(`${DATA_FILE}.tmp`, JSON.stringify(data));
    fs.renameSync(`${DATA_FILE}.tmp`, DATA_FILE);
  } catch (err) {
    console.warn(t(`Não consegui salvar os dados em ${DATA_FILE}: ${err.message}`, `Could not save data to ${DATA_FILE}: ${err.message}`));
  }
}

// ── Ajudantes ──
const cut = (text, max) => String(text || '').slice(0, max);

function embed({ title, desc, color, image, thumbnail, footer }) {
  const e = new EmbedBuilder().setColor(color || config.accent);
  if (title) e.setTitle(cut(title, 256));
  if (desc) e.setDescription(cut(desc, 4000));
  if (image) e.setImage(image);
  if (thumbnail) e.setThumbnail(thumbnail);
  if (footer) e.setFooter({ text: cut(footer, 2000) });
  return e;
}

function fill(text, member) {
  const values = {
    user: `<@${member.id}>`,
    username: member.user.username,
    server: member.guild.name,
    membercount: String(member.guild.memberCount),
  };
  return String(text || '').replace(/\{(user|username|server|membercount)\}/g, (_, key) => values[key]);
}

const cleanName = name => String(name || '').trim().replace(/^[#@]/, '').toLowerCase();
function findChannel(guild, name) {
  const wanted = cleanName(name);
  if (!wanted) return null;
  return guild.channels.cache.find(c => c.isTextBased() && (c.id === wanted || c.name.toLowerCase() === wanted)) || null;
}
function findRole(guild, name) {
  const wanted = cleanName(name);
  if (!wanted) return null;
  return guild.roles.cache.find(r => r.id === wanted || r.name.toLowerCase() === wanted) || null;
}
async function sendTo(guild, channelName, payload) {
  const channel = findChannel(guild, channelName);
  if (!channel) {
    if (channelName) console.warn(t(`Canal "${channelName}" não encontrado em ${guild.name}.`, `Channel "${channelName}" not found in ${guild.name}.`));
    return;
  }
  await channel.send(payload).catch(err => console.warn(`#${channel.name}: ${err.message}`));
}
const privately = content => ({ content, flags: EPHEMERAL });
const notAllowed = i => i.reply(privately(t('Você não tem permissão para isso.', 'You do not have permission to do that.')));
const sameEmoji = (reaction, emoji) => reaction.emoji.name === emoji || reaction.emoji.toString() === emoji;

function customReply(command, member) {
  const text = fill(command.content, member);
  if (!command.embed_title && !command.embed_footer && !command.image_url) return { content: cut(text, 2000) || '\u2026' };
  return {
    embeds: [embed({
      title: command.embed_title,
      desc: text,
      color: command.embed_color,
      footer: command.embed_footer,
      image: command.img_pos === 'thumbnail' ? '' : command.image_url,
      thumbnail: command.img_pos === 'thumbnail' ? command.image_url : '',
    })],
  };
}

// ── Lista de comandos com barra ──
function buildSlashCommands() {
  const user = required => ({ type: 6, name: 'user', description: t('Membro', 'Member'), required });
  const reason = required => ({ type: 3, name: 'reason', description: t('Motivo', 'Reason'), required });
  const list = slashCommands.map(c => ({ name: c.name, description: cut(c.description, 100) || t('Comando personalizado', 'Custom command') }));
  if (sys.info) {
    if (sys.info.info_ping) list.push({ name: 'ping', description: t('Mostra a latência do bot', 'Check bot latency') });
    if (sys.info.info_serverinfo) list.push({ name: 'serverinfo', description: t('Mostra dados do servidor', 'Show server information') });
    if (sys.info.info_userinfo) list.push({ name: 'userinfo', description: t('Mostra dados de um membro', 'Show user information'), options: [user(false)] });
    if (sys.info.info_avatar) list.push({ name: 'avatar', description: t('Mostra o avatar de um membro', 'Show a user avatar'), options: [user(false)] });
  }
  if (sys.moderation) {
    const P = PermissionFlagsBits;
    list.push(
      { name: 'ban', description: t('Bane um membro', 'Ban a member'), defaultMemberPermissions: P.BanMembers, options: [user(true), reason(false)] },
      { name: 'kick', description: t('Expulsa um membro', 'Kick a member'), defaultMemberPermissions: P.KickMembers, options: [user(true), reason(false)] },
      { name: 'mute', description: t('Silencia um membro por um tempo', 'Timeout a member'), defaultMemberPermissions: P.ModerateMembers, options: [user(true), { type: 4, name: 'minutes', description: t('Duração em minutos', 'Duration in minutes'), required: true, minValue: 1, maxValue: 40320 }, reason(false)] },
      { name: 'warn', description: t('Dá um aviso a um membro', 'Warn a member'), defaultMemberPermissions: P.ModerateMembers, options: [user(true), reason(true)] },
      { name: 'warnings', description: t('Mostra os avisos de um membro', 'Show warnings of a member'), defaultMemberPermissions: P.ModerateMembers, options: [user(true)] },
      { name: 'clearwarn', description: t('Apaga os avisos de um membro', 'Clear warnings of a member'), defaultMemberPermissions: P.ModerateMembers, options: [user(true)] },
      { name: 'purge', description: t('Apaga mensagens do canal', 'Delete messages'), defaultMemberPermissions: P.ManageMessages, options: [{ type: 4, name: 'amount', description: t('Quantidade (1 a 100)', 'Amount (1 to 100)'), required: true, minValue: 1, maxValue: 100 }] },
    );
  }
  if (sys.giveaway) {
    list.push({ name: 'giveaway', description: t('Sorteios', 'Giveaways'),
      // Com um cargo de organizador, o comando aparece para todos e o bot confere o cargo
      ...(sys.giveaway.giveaway_role ? {} : { defaultMemberPermissions: PermissionFlagsBits.ManageGuild }), options: [{ type: 1, name: 'start', description: t('Começa um sorteio', 'Start a giveaway'), options: [
      { type: 3, name: 'prize', description: t('Prêmio', 'Prize'), required: true },
      { type: 4, name: 'minutes', description: t('Duração em minutos', 'Duration in minutes'), required: false, minValue: 1, maxValue: 35000 },
    ] }] });
  }
  if (sys.polls) list.push({ name: 'poll', description: t('Cria uma enquete', 'Create a poll'), options: [{ type: 3, name: 'question', description: t('Pergunta', 'Question'), required: true }] });
  if (sys.tickets) list.push({ name: 'tickets', description: t('Publica o painel de tickets', 'Post the ticket panel'), defaultMemberPermissions: PermissionFlagsBits.ManageChannels });
  if (sys.roles) list.push({ name: 'roles', description: t('Publica o painel de cargos', 'Post the role panel'), defaultMemberPermissions: PermissionFlagsBits.ManageRoles });
  if (sys.verify) list.push({ name: 'verify', description: t('Publica o painel de verificação', 'Post the verification panel'), defaultMemberPermissions: PermissionFlagsBits.ManageGuild });
  return list;
}

client.once(Events.ClientReady, async () => {
  console.log(t(`${config.name} está online como ${client.user.username}`, `${config.name} is online as ${client.user.username}`));
  if (config.statusText) client.user.setPresence({ activities: [{ name: config.statusText, type: ActivityType[config.statusType] }], status: 'online' });
  data.timed.forEach(schedule); // retoma o que estava em andamento; o que venceu com o bot desligado termina agora
  try {
    const list = buildSlashCommands();
    await client.application.commands.set(list);
    console.log(t(`${list.length} comandos com barra registrados`, `${list.length} slash commands registered`));
  } catch (err) {
    console.error(t('Não foi possível registrar os comandos:', 'Could not register the commands:'), err.message);
  }
});

// ── Comandos dos sistemas ──
const handlers = {
  ping: i => i.reply(privately(`Pong! ${client.ws.ping}ms`)),

  serverinfo: i => i.reply({ embeds: [embed({ title: i.guild.name, thumbnail: i.guild.iconURL() }).addFields(
    { name: t('Membros', 'Members'), value: String(i.guild.memberCount), inline: true },
    { name: t('Canais', 'Channels'), value: String(i.guild.channels.cache.size), inline: true },
    { name: t('Cargos', 'Roles'), value: String(i.guild.roles.cache.size), inline: true },
    { name: t('Dono', 'Owner'), value: `<@${i.guild.ownerId}>`, inline: true },
    { name: t('Criado em', 'Created'), value: `<t:${Math.floor(i.guild.createdTimestamp / 1000)}:D>`, inline: true },
  )] }),

  userinfo: async i => {
    const target = i.options.getUser('user') || i.user;
    const member = await i.guild.members.fetch(target.id).catch(() => null);
    return i.reply({ embeds: [embed({ title: target.username, thumbnail: target.displayAvatarURL({ size: 256 }) }).addFields(
      { name: 'ID', value: target.id, inline: true },
      { name: t('Conta criada em', 'Account created'), value: `<t:${Math.floor(target.createdTimestamp / 1000)}:D>`, inline: true },
      { name: t('Entrou em', 'Joined'), value: member ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>` : '-', inline: true },
    )] });
  },

  avatar: i => {
    const target = i.options.getUser('user') || i.user;
    return i.reply({ embeds: [embed({ title: target.username, image: target.displayAvatarURL({ size: 512 }) })] });
  },

  ban: i => punish(i, PermissionFlagsBits.BanMembers, 'bannable', t('banido', 'banned'), (member, reason) => member.ban({ reason })),
  kick: i => punish(i, PermissionFlagsBits.KickMembers, 'kickable', t('expulso', 'kicked'), (member, reason) => member.kick(reason)),
  mute: i => {
    const minutes = i.options.getInteger('minutes');
    return punish(i, PermissionFlagsBits.ModerateMembers, 'moderatable', t(`silenciado por ${minutes} min`, `muted for ${minutes} min`), (member, reason) => member.timeout(minutes * MINUTE, reason));
  },

  warn: async i => {
    if (!i.member.permissions.has(PermissionFlagsBits.ModerateMembers)) return notAllowed(i);
    const target = i.options.getUser('user');
    const reason = i.options.getString('reason');
    const key = `${i.guild.id}:${target.id}`;
    const list = [...(data.warnings[key] || []), { reason, by: i.user.username }];
    data.warnings[key] = list;
    saveData();
    const limit = sys.moderation.mod_warn_threshold;
    if (sys.moderation.mod_dm_on_punish) await target.send(t(`Você recebeu um aviso em **${i.guild.name}**. Motivo: ${reason}. Total: ${list.length}`, `You received a warning in **${i.guild.name}**. Reason: ${reason}. Total: ${list.length}`)).catch(() => {});
    let note = '';
    if (limit > 0 && list.length >= limit) {
      const member = await i.guild.members.fetch(target.id).catch(() => null);
      const kicked = Boolean(member && member.kickable && await member.kick(t('Limite de avisos', 'Warning limit')).catch(() => null));
      note = kicked ? t('\nLimite atingido: membro expulso.', '\nLimit reached: member kicked.') : t('\nLimite atingido, mas não consegui expulsar.', '\nLimit reached, but I could not kick the member.');
      if (kicked) { delete data.warnings[key]; saveData(); }
    }
    const card = embed({ title: t('Aviso registrado', 'Warning issued'), desc: `**${target.username}** (${list.length}${limit > 0 ? `/${limit}` : ''})\n${t('Motivo', 'Reason')}: ${reason}${note}` });
    await sendTo(i.guild, sys.moderation.mod_log_channel, { embeds: [card] });
    return i.reply({ embeds: [card] });
  },

  warnings: i => {
    if (!i.member.permissions.has(PermissionFlagsBits.ModerateMembers)) return notAllowed(i);
    const target = i.options.getUser('user');
    const list = data.warnings[`${i.guild.id}:${target.id}`] || [];
    return i.reply({ embeds: [embed({ title: t(`Avisos de ${target.username}`, `Warnings for ${target.username}`), desc: list.map((w, n) => `${n + 1}. ${w.reason} (${w.by})`).slice(-25).join('\n') || t('Nenhum aviso.', 'No warnings.') })] });
  },

  clearwarn: i => {
    if (!i.member.permissions.has(PermissionFlagsBits.ModerateMembers)) return notAllowed(i);
    const target = i.options.getUser('user');
    delete data.warnings[`${i.guild.id}:${target.id}`];
    saveData();
    return i.reply(t(`Avisos de **${target.username}** apagados.`, `Cleared all warnings for **${target.username}**.`));
  },

  purge: async i => {
    if (!i.member.permissions.has(PermissionFlagsBits.ManageMessages)) return notAllowed(i);
    const deleted = await i.channel.bulkDelete(i.options.getInteger('amount'), true).catch(() => null);
    if (!deleted) return i.reply(privately(t('Não consegui apagar. Confira se o bot pode gerenciar mensagens.', 'Could not delete. Check that the bot can manage messages.')));
    return i.reply(privately(t(`${deleted.size} mensagens apagadas. O Discord não deixa apagar as que têm mais de 14 dias.`, `${deleted.size} messages deleted. Discord does not allow deleting ones older than 14 days.`)));
  },

  giveaway: async i => {
    const cfg = sys.giveaway;
    const organizer = findRole(i.guild, cfg.giveaway_role);
    if (!i.member.permissions.has(PermissionFlagsBits.ManageGuild) && !(organizer && i.member.roles.cache.has(organizer.id))) return notAllowed(i);
    const prize = i.options.getString('prize');
    const minutes = Math.min(i.options.getInteger('minutes') || cfg.giveaway_duration, 35000);
    const emoji = cfg.giveaway_emoji;
    const minAge = cfg.giveaway_min_account_age;
    const ends = Date.now() + minutes * MINUTE;
    await i.reply({ embeds: [embed({ title: t('Sorteio', 'Giveaway'), desc: [
      `**${t('Prêmio', 'Prize')}:** ${prize}`,
      t(`Reaja com ${emoji} para participar`, `React with ${emoji} to enter`),
      `**${t('Termina', 'Ends')}:** <t:${Math.floor(ends / 1000)}:R>`,
      minAge > 0 ? t(`Contas com pelo menos ${minAge} dias`, `Accounts at least ${minAge} days old`) : '',
    ].filter(Boolean).join('\n') })] });
    const message = await i.fetchReply();
    remember({ kind: 'giveaway', id: message.id, channel: i.channel.id, ends, prize, emoji, minAge, text: cfg.giveaway_winner_msg });
    await message.react(emoji);
  },

  poll: async i => {
    const cfg = sys.polls;
    const question = i.options.getString('question');
    await i.reply({ embeds: [embed({ title: question })] });
    const message = await i.fetchReply();
    if (cfg.polls_show_results && cfg.polls_duration > 0) remember({ kind: 'poll', id: message.id, channel: i.channel.id, ends: Date.now() + Math.min(cfg.polls_duration, 35000) * MINUTE, question, yes: cfg.polls_yes, no: cfg.polls_no });
    await message.react(cfg.polls_yes);
    await message.react(cfg.polls_no);
  },

  tickets: async i => {
    if (!i.member.permissions.has(PermissionFlagsBits.ManageChannels)) return i.reply(privately(t('Você precisa poder gerenciar canais.', 'You need the Manage Channels permission.')));
    const cfg = sys.tickets;
    const channel = findChannel(i.guild, cfg.tickets_channel) || i.channel;
    const button = new ButtonBuilder().setCustomId('open_ticket').setLabel(cut(cfg.tickets_btn_label, 80)).setStyle(ButtonStyle.Primary);
    if (cfg.tickets_btn_emoji) button.setEmoji(cfg.tickets_btn_emoji);
    await channel.send({ embeds: [embed({ title: cfg.tickets_embed_title, desc: cfg.tickets_embed_desc })], components: [new ActionRowBuilder().addComponents(button)] });
    return i.reply(privately(t(`Painel publicado em ${channel}.`, `Panel posted in ${channel}.`)));
  },

  roles: async i => {
    if (!i.member.permissions.has(PermissionFlagsBits.ManageRoles)) return notAllowed(i);
    const cfg = sys.roles;
    const channel = findChannel(i.guild, cfg.roles_channel) || i.channel;
    const skipped = [];
    const buttons = [];
    for (const item of cfg.roles_list) {
      const role = findRole(i.guild, item.role);
      const problem = roleProblem(i.guild, role);
      if (problem) { skipped.push(`- ${item.role}: ${problem}`); continue; }
      // O botão guarda o ID do cargo: mudar a lista depois não troca o que um painel antigo entrega
      const button = new ButtonBuilder().setCustomId(`role:${role.id}`).setLabel(cut(item.name || role.name, 80)).setStyle(ButtonStyle.Secondary);
      if (item.emoji) button.setEmoji(item.emoji);
      if (!buttons.some(b => b.id === role.id)) buttons.push({ id: role.id, button });
    }
    const note = skipped.length ? `\n${t('Ficaram de fora:', 'Left out:')}\n${skipped.join('\n')}` : '';
    if (!buttons.length) return i.reply(privately(cut(t('Nenhum cargo da lista pode ser usado.', 'None of the roles in the list can be used.') + note, 2000)));
    const rows = [];
    for (let n = 0; n < Math.min(buttons.length, 25); n += 5) rows.push(new ActionRowBuilder().addComponents(...buttons.slice(n, Math.min(n + 5, 25)).map(b => b.button)));
    await channel.send({ embeds: [embed({ title: cfg.roles_title, desc: cfg.roles_desc })], components: rows });
    return i.reply(privately(cut(t(`Painel publicado em ${channel}.`, `Panel posted in ${channel}.`) + note, 2000)));
  },

  verify: async i => {
    if (!i.member.permissions.has(PermissionFlagsBits.ManageGuild)) return notAllowed(i);
    const cfg = sys.verify;
    const channel = findChannel(i.guild, cfg.verify_channel) || i.channel;
    const role = findRole(i.guild, cfg.verify_role);
    const problem = roleProblem(i.guild, role);
    if (problem) return i.reply(privately(`${cfg.verify_role}: ${problem}`));
    const button = new ButtonBuilder().setCustomId('verify').setLabel(cut(cfg.verify_btn_label, 80)).setStyle(ButtonStyle.Success);
    if (cfg.verify_btn_emoji) button.setEmoji(cfg.verify_btn_emoji);
    await channel.send({ embeds: [embed({ title: cfg.verify_title, desc: cfg.verify_desc })], components: [new ActionRowBuilder().addComponents(button)] });
    return i.reply(privately(t(`Painel publicado em ${channel}. Para esconder o resto do servidor, deixe os outros canais visíveis só para o cargo ${role.name}.`, `Panel posted in ${channel}. To hide the rest of the server, make the other channels visible only to the ${role.name} role.`)));
  },
};

// ── Sorteios e enquetes com hora para acabar ──
function remember(item) {
  data.timed.push(item);
  saveData();
  schedule(item);
}
function forget(item) {
  data.timed = data.timed.filter(x => x !== item);
  saveData();
}
function schedule(item) {
  setTimeout(() => finish(item), Math.min(Math.max(item.ends - Date.now(), 0), 35000 * MINUTE));
}
async function finish(item) {
  try {
    const channel = await client.channels.fetch(item.channel);
    const message = await channel.messages.fetch({ message: item.id, force: true });
    await (item.kind === 'poll' ? endPoll : endGiveaway)(message, item);
    forget(item);
  } catch (err) {
    const what = t('Erro ao encerrar sorteio ou enquete:', 'Error ending a giveaway or poll:');
    // Mensagem ou canal apagado, ou bot sem acesso: não adianta insistir
    if ([10003, 10008, 50001, 50013].includes(err.code) || (item.tries = (item.tries || 0) + 1) >= 10) { console.error(what, err.message); return forget(item); }
    console.warn(what, err.message, t('Vou tentar de novo em 1 minuto.', 'Trying again in 1 minute.'));
    setTimeout(() => finish(item), MINUTE);
  }
}
// O Discord entrega no máximo 100 pessoas por vez, então busca página por página
async function everyoneWho(reaction) {
  const people = [];
  for (let after; ;) {
    const page = await reaction.users.fetch(after ? { limit: 100, after } : { limit: 100 });
    people.push(...page.values());
    if (page.size < 100) return people;
    after = page.lastKey();
  }
}
async function endGiveaway(message, item) {
  const reaction = message.reactions.cache.find(r => sameEmoji(r, item.emoji));
  const people = reaction ? await everyoneWho(reaction) : [];
  const valid = people.filter(u => !u.bot && Date.now() - u.createdTimestamp >= item.minAge * 24 * 60 * MINUTE);
  if (!valid.length) return message.reply(t('O sorteio terminou sem participantes válidos.', 'The giveaway ended with no valid entries.'));
  const winner = valid[Math.floor(Math.random() * valid.length)];
  return message.reply({ content: cut(String(item.text).replaceAll('{winner}', () => `<@${winner.id}>`).replaceAll('{prize}', () => item.prize), 2000), allowedMentions: { users: [winner.id] } });
}
async function endPoll(message, item) {
  const count = emoji => Math.max((message.reactions.cache.find(r => sameEmoji(r, emoji))?.count || 1) - 1, 0);
  const yes = count(item.yes);
  const no = count(item.no);
  const result = yes === no ? t('Empate', 'Tie') : yes > no ? t('O sim venceu', 'Yes wins') : t('O não venceu', 'No wins');
  return message.reply({ embeds: [embed({ title: t('Resultado da enquete', 'Poll results'), desc: `${item.question}\n${item.yes} **${yes}**  ${item.no} **${no}**\n${result}` })] });
}

// ── Cargos por botão e verificação ──
// Um botão que qualquer pessoa clica nunca pode entregar um cargo com poder no servidor
function roleProblem(guild, role) {
  if (!role) return t('não encontrei esse cargo no servidor.', 'I could not find this role in the server.');
  if (role.id === guild.id || role.managed) return t('esse cargo é controlado pelo Discord.', 'this role is controlled by Discord.');
  const P = PermissionFlagsBits;
  if ([P.Administrator, P.ManageGuild, P.ManageRoles, P.ManageChannels, P.ManageMessages, P.ManageWebhooks, P.BanMembers, P.KickMembers, P.ModerateMembers, P.MentionEveryone].some(p => role.permissions.has(p))) return t('esse cargo tem permissões de equipe, então não pode ser dado por botão.', 'this role has staff permissions, so a button cannot give it.');
  if (!role.editable) return t('suba o cargo do bot acima dele e confira se o bot pode gerenciar cargos.', 'move the bot role above it and check that the bot can manage roles.');
  return '';
}

async function onRoleButton(i) {
  const cfg = sys.roles;
  const listed = cfg ? cfg.roles_list.map(item => findRole(i.guild, item.role)).filter(Boolean) : [];
  const role = listed.find(r => r.id === i.customId.slice('role:'.length));
  if (!role) return i.reply(privately(t('Este cargo não está mais disponível.', 'This role is no longer available.')));
  const problem = roleProblem(i.guild, role);
  if (problem) { console.warn(`${role.name}: ${problem}`); return i.reply(privately(t('Não consigo dar esse cargo agora. Avise a equipe do servidor.', 'I cannot give this role right now. Please tell the server team.'))); }
  await i.deferReply({ flags: EPHEMERAL });
  const mine = i.member.roles;
  if (mine.cache.has(role.id)) {
    await mine.remove(role.id);
    return i.editReply(t(`Cargo **${role.name}** retirado.`, `Role **${role.name}** removed.`));
  }
  await mine.add(role.id);
  if (cfg.roles_single) {
    const others = listed.filter(r => r.id !== role.id && mine.cache.has(r.id)).map(r => r.id);
    if (others.length) await mine.remove(others);
  }
  return i.editReply(t(`Cargo **${role.name}** adicionado.`, `Role **${role.name}** added.`));
}

async function onVerifyButton(i) {
  const cfg = sys.verify;
  if (!cfg) return i.reply(privately(t('Este painel não está mais ativo.', 'This panel is no longer active.')));
  const role = findRole(i.guild, cfg.verify_role);
  if (role && i.member.roles.cache.has(role.id)) return i.reply(privately(t('Você já está verificado.', 'You are already verified.')));
  const allowedAt = i.user.createdTimestamp + cfg.verify_min_age * 24 * 60 * MINUTE;
  if (allowedAt > Date.now()) return i.reply(privately(t(`Sua conta do Discord é muito nova. Tente de novo <t:${Math.ceil(allowedAt / 1000)}:R>.`, `Your Discord account is too new. Try again <t:${Math.ceil(allowedAt / 1000)}:R>.`)));
  if (!cfg.verify_question) return giveVerified(i, role);
  const [a, b] = [1 + Math.floor(Math.random() * 9), 1 + Math.floor(Math.random() * 9)];
  const input = new TextInputBuilder().setCustomId('answer').setLabel(t(`Quanto é ${a} + ${b}?`, `What is ${a} + ${b}?`)).setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(4);
  return i.showModal(new ModalBuilder().setCustomId(`verify:${a + b}`).setTitle(t('Verificação', 'Verification')).addComponents(new ActionRowBuilder().addComponents(input)));
}
async function onVerifyAnswer(i) {
  if (!sys.verify) return i.reply(privately(t('Este painel não está mais ativo.', 'This panel is no longer active.')));
  if (i.fields.getTextInputValue('answer').trim() !== i.customId.slice('verify:'.length)) return i.reply(privately(t('A conta não bateu. Clique no botão e tente de novo.', 'That is not the right answer. Click the button and try again.')));
  return giveVerified(i, findRole(i.guild, sys.verify.verify_role));
}
async function giveVerified(i, role) {
  const cfg = sys.verify;
  const problem = roleProblem(i.guild, role);
  if (problem) { console.warn(`${cfg.verify_role}: ${problem}`); return i.reply(privately(t('Não consigo liberar você agora. Avise a equipe do servidor.', 'I cannot let you in right now. Please tell the server team.'))); }
  await i.deferReply({ flags: EPHEMERAL });
  await i.member.roles.add(role.id);
  const old = findRole(i.guild, cfg.verify_remove_role);
  if (old && old.id !== role.id && i.member.roles.cache.has(old.id)) await i.member.roles.remove(old.id).catch(err => console.warn(`${old.name}: ${err.message}`));
  await sendTo(i.guild, cfg.verify_log_channel, { embeds: [embed({ title: t('Membro verificado', 'Member verified'), desc: `<@${i.user.id}> (${i.user.username})` })] });
  return i.editReply(t('Pronto, você foi verificado!', 'All set, you are verified!'));
}

async function punish(i, permission, ability, verb, action) {
  if (!i.member.permissions.has(permission)) return notAllowed(i);
  const target = i.options.getUser('user');
  const reason = i.options.getString('reason') || t('Sem motivo informado', 'No reason provided');
  const member = await i.guild.members.fetch(target.id).catch(() => null);
  if (!member) return i.reply(privately(t('Não encontrei esse membro.', 'Member not found.')));
  if (!member[ability]) return i.reply(privately(t('Não consigo punir esse membro. Suba o cargo do bot acima do cargo dele.', 'I cannot do that to this member. Move the bot role above theirs.')));
  if (sys.moderation.mod_dm_on_punish) await target.send(t(`Você foi ${verb} em **${i.guild.name}**. Motivo: ${reason}`, `You were ${verb} in **${i.guild.name}**. Reason: ${reason}`)).catch(() => {});
  try {
    await action(member, reason);
  } catch (err) {
    return i.reply(privately(t(`O Discord recusou a ação: ${err.message}`, `Discord refused the action: ${err.message}`)));
  }
  await sendTo(i.guild, sys.moderation.mod_log_channel, { embeds: [embed({ title: t(`Membro ${verb}`, `Member ${verb}`), desc: `${target.username}\n${t('Moderador', 'Moderator')}: ${i.user.username}\n${t('Motivo', 'Reason')}: ${reason}` })] });
  return i.reply({ embeds: [embed({ desc: `**${target.username}** ${t('foi', 'was')} ${verb}.\n${t('Motivo', 'Reason')}: ${reason}` })] });
}

// ── Tickets ──
const ticketOwner = channel => /owner:(\d+)/.exec(channel.topic || '')?.[1];
const openTicketOf = (guild, userId) => guild.channels.cache.find(c => ticketOwner(c) === userId);

async function onButton(i) {
  if (i.customId.startsWith('role:')) return onRoleButton(i);
  if (i.customId === 'verify') return onVerifyButton(i);
  if (!sys.tickets) return;
  const cfg = sys.tickets;
  if (i.customId === 'open_ticket') {
    const existing = openTicketOf(i.guild, i.user.id);
    if (existing) return i.reply(privately(t(`Você já tem um ticket aberto: ${existing}`, `You already have an open ticket: ${existing}`)));
    const menu = new StringSelectMenuBuilder().setCustomId('ticket_category').setPlaceholder(t('Escolha uma categoria', 'Select a category')).addOptions(cfg.tickets_categories.slice(0, 25).map((c, n) => {
      const option = { label: cut(c.name, 100), value: String(n) };
      if (c.desc) option.description = cut(c.desc, 100);
      if (c.emoji) option.emoji = c.emoji;
      return option;
    }));
    return i.reply({ content: t('Sobre o que é o seu pedido?', 'What is your request about?'), components: [new ActionRowBuilder().addComponents(menu)], flags: EPHEMERAL });
  }
  if (i.customId === 'close_ticket') {
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('confirm_close').setLabel(t('Fechar', 'Close')).setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('cancel_close').setLabel(t('Cancelar', 'Cancel')).setStyle(ButtonStyle.Secondary),
    );
    return i.reply({ content: t('Fechar este ticket? O canal será apagado.', 'Close this ticket? The channel will be deleted.'), components: [row], flags: EPHEMERAL });
  }
  if (i.customId === 'cancel_close') return i.update({ content: t('O ticket continua aberto.', 'The ticket stays open.'), components: [] });
  if (i.customId === 'confirm_close') {
    if (!ticketOwner(i.channel)) return i.reply(privately(t('Este canal não é um ticket.', 'This is not a ticket channel.')));
    await i.reply(t('Fechando o ticket em 5 segundos.', 'Closing the ticket in 5 seconds.'));
    await sendTo(i.guild, cfg.tickets_log_channel, { embeds: [embed({ title: t('Ticket fechado', 'Ticket closed'), desc: `${i.channel.name}\n${t('Por', 'By')}: ${i.user.username}` })] });
    setTimeout(() => i.channel.delete().catch(err => console.warn(err.message)), 5000);
  }
}

async function onSelect(i) {
  if (!sys.tickets || i.customId !== 'ticket_category') return;
  const modal = new ModalBuilder().setCustomId(`ticket_modal_${i.values[0]}`).setTitle(t('Abrir ticket', 'Open ticket'));
  modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('issue').setLabel(t('Descreva o problema', 'Describe the issue')).setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000)));
  if (sys.tickets.tickets_allow_image) modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('image').setLabel(t('Link de uma imagem (opcional)', 'Image link (optional)')).setStyle(TextInputStyle.Short).setRequired(false).setPlaceholder('https://')));
  return i.showModal(modal);
}

async function onModal(i) {
  if (i.customId.startsWith('verify:')) return onVerifyAnswer(i);
  if (!sys.tickets || !i.customId.startsWith('ticket_modal_')) return;
  const cfg = sys.tickets;
  const category = cfg.tickets_categories[Number(i.customId.slice('ticket_modal_'.length))] || { name: 'Ticket' };
  const issue = i.fields.getTextInputValue('issue');
  const image = cfg.tickets_allow_image ? i.fields.getTextInputValue('image').trim() : '';
  await i.deferReply({ flags: EPHEMERAL });
  const { guild, user } = i;
  const existing = openTicketOf(guild, user.id);
  if (existing) return i.editReply(t(`Você já tem um ticket aberto: ${existing}`, `You already have an open ticket: ${existing}`));

  const P = PermissionFlagsBits;
  const folderName = cfg.tickets_category || 'Tickets';
  const folder = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === folderName)
    || await guild.channels.create({ name: folderName, type: ChannelType.GuildCategory }).catch(() => null);
  const last = Math.max(0, ...guild.channels.cache.map(c => Number(/^ticket-(\d+)$/.exec(c.name)?.[1] || 0)));
  const staff = findRole(guild, cfg.tickets_ping_role);
  const access = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles];
  const channel = await guild.channels.create({
    name: `ticket-${String(last + 1).padStart(4, '0')}`,
    type: ChannelType.GuildText,
    parent: folder ? folder.id : null,
    topic: `owner:${user.id}`,
    permissionOverwrites: [
      { id: guild.id, deny: [P.ViewChannel] },
      { id: user.id, allow: access },
      { id: client.user.id, allow: access },
      ...(staff ? [{ id: staff.id, allow: access }] : []),
    ],
  });
  const quote = issue.split('\n').map(line => `> ${line}`).join('\n');
  const close = new ButtonBuilder().setCustomId('close_ticket').setLabel(cut(cfg.tickets_close_label, 80)).setStyle(ButtonStyle.Danger);
  await channel.send({
    content: `<@${user.id}>${staff ? ` <@&${staff.id}>` : ''}`,
    embeds: [embed({ title: cfg.tickets_embed_title, desc: `${fill(cfg.tickets_welcome_msg, i.member)}\n\n**${t('Categoria', 'Category')}:** ${category.name}\n${quote}`, image: /^https?:\/\/\S+$/.test(image) ? image : '' })],
    components: [new ActionRowBuilder().addComponents(close)],
  });
  await sendTo(guild, cfg.tickets_log_channel, { embeds: [embed({ title: t('Ticket aberto', 'Ticket opened'), desc: `${user.username}\n${t('Categoria', 'Category')}: ${category.name}\n${channel}` })] });
  return i.editReply(t(`Ticket criado: ${channel}`, `Ticket created: ${channel}`));
}

client.on(Events.InteractionCreate, async i => {
  try {
    if (!i.inGuild()) {
      if (i.isRepliable()) await i.reply(privately(t('Use este comando dentro de um servidor.', 'Use this command inside a server.')));
      return;
    }
    if (i.isButton()) return await onButton(i);
    if (i.isStringSelectMenu()) return await onSelect(i);
    if (i.isModalSubmit()) return await onModal(i);
    if (!i.isChatInputCommand()) return;
    const custom = slashCommands.find(c => c.name === i.commandName);
    if (custom) return await i.reply(customReply(custom, i.member));
    if (Object.hasOwn(handlers, i.commandName)) await handlers[i.commandName](i);
  } catch (err) {
    console.error(t('Erro ao responder:', 'Interaction error:'), err);
    const message = t('Algo deu errado. Confira as permissões do bot e tente de novo.', 'Something went wrong. Check the bot permissions and try again.');
    if (i.deferred) await i.editReply(message).catch(() => {});
    else if (i.isRepliable() && !i.replied) await i.reply(privately(message)).catch(() => {});
  }
});

// ── Mensagens: auto-moderação e comandos com prefixo ──
// Compara a palavra inteira: "cu" não pega "curso". Com * no fim ou no começo, pega as variações
const LETTER = '[\\p{L}\\p{N}]';
const bannedWords = (sys.automod ? sys.automod.automod_words : '').normalize('NFC').split(',').map(w => w.trim()).filter(w => /[^*\s]/.test(w)).map(w => {
  const core = w.replace(/^\*+|\*+$/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`${w.startsWith('*') ? '' : `(?<!${LETTER})`}${core}${w.endsWith('*') ? '' : `(?!${LETTER})`}`, 'iu');
});

function breaksRules(msg) {
  const cfg = sys.automod;
  if (cfg.automod_ignore_staff && msg.member.permissions.has(PermissionFlagsBits.ManageMessages)) return false;
  const text = msg.content.normalize('NFC').toLowerCase();
  if (bannedWords.some(word => word.test(text))) return true;
  if (cfg.automod_anti_invite && /discord(?:app)?\.com\/invite\/|discord\.gg\//.test(text)) return true;
  if (cfg.automod_anti_spam) {
    const key = `${msg.guild.id}:${msg.author.id}`;
    const now = Date.now();
    const times = [...(recentMessages.get(key) || []).filter(time => now - time < 5000), now];
    recentMessages.set(key, times);
    if (times.length >= 5) { recentMessages.delete(key); return true; }
  }
  return false;
}
if (sys.automod && sys.automod.automod_anti_spam) {
  setInterval(() => { for (const [key, times] of recentMessages) if (Date.now() - times.at(-1) > 5000) recentMessages.delete(key); }, MINUTE).unref();
}

client.on(Events.MessageCreate, async msg => {
  if (msg.author.bot || !msg.guild || !msg.member) return;
  try {
    if (sys.automod && breaksRules(msg)) {
      const cfg = sys.automod;
      await msg.delete().catch(() => {});
      const notice = await msg.channel.send(fill(cfg.automod_warn_msg, msg.member)).catch(() => null);
      if (notice) setTimeout(() => notice.delete().catch(() => {}), 5000);
      const punishments = {
        timeout: () => msg.member.timeout(5 * MINUTE, 'AutoMod'),
        kick: () => msg.member.kick('AutoMod'),
        ban: () => msg.member.ban({ reason: 'AutoMod' }),
      };
      if (punishments[cfg.automod_action]) await punishments[cfg.automod_action]().catch(err => console.warn(`AutoMod: ${err.message}`));
      await sendTo(msg.guild, cfg.automod_log_channel, { embeds: [embed({ title: 'AutoMod', desc: `${msg.author.username} (${cfg.automod_action})\n${cut(msg.content, 300)}` })] });
      return;
    }
    const first = msg.content.trim().split(/\s+/)[0].toLowerCase();
    const command = prefixCommands.find(c => first === (c.prefix + c.name).toLowerCase());
    if (command) await msg.reply(customReply(command, msg.member));
  } catch (err) { console.error(t('Erro ao ler mensagem:', 'Message error:'), err); }
});

// ── Entrada e saída de membros ──
function memberCard(kind, member) {
  const cfg = sys[kind];
  const text = fill(cfg[`${kind}_msg`], member);
  const image = cfg[`${kind}_image`];
  if (!cfg[`${kind}_embed`]) return { content: cut(text, 2000), ...(image ? { embeds: [embed({ image })] } : {}) };
  return { embeds: [embed({ title: fill(cfg[`${kind}_embed_title`], member), desc: text, color: cfg[`${kind}_embed_color`], image, thumbnail: member.user.displayAvatarURL() })] };
}

client.on(Events.GuildMemberAdd, async member => {
  if (sys.welcome) {
    const card = memberCard('welcome', member);
    if (sys.welcome.welcome_dm) await member.send(card).catch(() => {});
    else await sendTo(member.guild, sys.welcome.welcome_channel, card);
  }
  if (sys.autorole && (sys.autorole.autorole_bots || !member.user.bot)) {
    const role = findRole(member.guild, sys.autorole.autorole_role);
    if (role) await member.roles.add(role).catch(err => console.warn(t(`Não consegui dar o cargo ${role.name}: ${err.message}`, `Could not give the role ${role.name}: ${err.message}`)));
    else console.warn(t(`Cargo "${sys.autorole.autorole_role}" não encontrado.`, `Role "${sys.autorole.autorole_role}" not found.`));
  }
  if (sys.logs && sys.logs.logs_joins) await sendTo(member.guild, sys.logs.logs_channel, { embeds: [embed({ title: t('Entrou no servidor', 'Member joined'), desc: `<@${member.id}> (${member.user.username})` })] });
});

client.on(Events.GuildMemberRemove, async member => {
  if (sys.goodbye) await sendTo(member.guild, sys.goodbye.goodbye_channel, memberCard('goodbye', member));
  if (sys.logs && sys.logs.logs_leaves) await sendTo(member.guild, sys.logs.logs_channel, { embeds: [embed({ title: t('Saiu do servidor', 'Member left'), desc: member.user.username })] });
});

// ── Registros ──
client.on(Events.MessageUpdate, async (before, after) => {
  if (!sys.logs || !sys.logs.logs_msg_edit || !after.guild || !after.author || after.author.bot || before.content === after.content) return;
  await sendTo(after.guild, sys.logs.logs_channel, { embeds: [embed({ title: t('Mensagem editada', 'Message edited'), desc: `${after.author.username}, ${after.channel}\n**${t('Antes', 'Before')}:** ${cut(before.content, 500) || '-'}\n**${t('Depois', 'After')}:** ${cut(after.content, 500) || '-'}` })] });
});
client.on(Events.MessageDelete, async msg => {
  if (!sys.logs || !sys.logs.logs_msg_delete || !msg.guild || msg.partial || msg.author.bot) return;
  await sendTo(msg.guild, sys.logs.logs_channel, { embeds: [embed({ title: t('Mensagem apagada', 'Message deleted'), desc: `${msg.author.username}, ${msg.channel}\n${cut(msg.content, 500) || t('[sem texto]', '[no text]')}` })] });
});
client.on(Events.GuildBanAdd, async ban => {
  if (sys.logs && sys.logs.logs_bans) await sendTo(ban.guild, sys.logs.logs_channel, { embeds: [embed({ title: t('Membro banido', 'Member banned'), desc: ban.user.username })] });
});
client.on(Events.GuildBanRemove, async ban => {
  if (sys.logs && sys.logs.logs_bans) await sendTo(ban.guild, sys.logs.logs_channel, { embeds: [embed({ title: t('Banimento removido', 'Member unbanned'), desc: ban.user.username })] });
});

client.on(Events.Error, err => console.error(err.message));

client.login(process.env.TOKEN).catch(err => {
  if (/disallowed intents/i.test(err.message)) {
    console.error(t('O Discord recusou a conexão. No Developer Portal, abra seu app > Bot e ligue:', 'Discord refused the connection. In the Developer Portal, open your app > Bot and turn on:'));
    if (seesMembers) console.error('- Server Members Intent');
    if (readsMessages) console.error('- Message Content Intent');
  } else {
    console.error(t('Não foi possível entrar. Confira o TOKEN no arquivo .env.', 'Could not log in. Check the TOKEN in the .env file.'), err.message);
  }
  process.exit(1);
});
}

const BOT_RUNTIME = botRuntime.toString().replace(/\r\n/g, '\n').replace(/^function botRuntime\(\) \{\n/, '').replace(/\}$/, '');
if (typeof module !== 'undefined') module.exports = BOT_RUNTIME;
