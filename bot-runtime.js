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
const DAY = 24 * 60 * MINUTE;

// Só pede ao Discord as permissões de leitura que os sistemas ligados usam
const readsMessages = Boolean(sys.automod || prefixCommands.length || (sys.logs && (sys.logs.logs_msg_edit || sys.logs.logs_msg_delete)));
const seesMembers = Boolean(sys.welcome || sys.goodbye || sys.autorole || (sys.logs && (sys.logs.logs_joins || sys.logs.logs_leaves)));
const intents = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessageReactions, GatewayIntentBits.GuildModeration];
if (readsMessages) intents.push(GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent);
else if (sys.levels) intents.push(GatewayIntentBits.GuildMessages); // o XP só precisa saber que a pessoa escreveu, não o que ela escreveu
if (seesMembers) intents.push(GatewayIntentBits.GuildMembers);

const client = new Client({ intents, partials: [Partials.Message, Partials.Channel, Partials.Reaction] });
const recentMessages = new Map();
const caughtSpam = new Map(); // quando cada pessoa foi pega fazendo spam

// ── Dados que sobrevivem a um reinício: avisos, níveis, moedas, sorteios e enquetes em andamento ──
// Ficam em data.json. Em hospedagens que apagam os arquivos, aponte DATA_DIR para um disco ou volume
const DATA_FILE = path.join(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || __dirname, 'data.json');
const data = { warnings: {}, levels: {}, wallets: {}, banners: {}, timed: [] };
const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const keepValid = (list, valid) => (isObject(list) ? Object.fromEntries(Object.entries(list).filter(([, v]) => valid(v))) : {});
try {
  const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  if (isObject(saved)) {
    data.warnings = keepValid(saved.warnings, Array.isArray);
    data.levels = keepValid(saved.levels, xp => Number.isFinite(xp) && xp >= 0);
    data.banners = keepValid(saved.banners, isObject);
    data.wallets = keepValid(saved.wallets, w => isObject(w) && Number.isFinite(w.coins) && w.coins >= 0);
  }
  if (saved && Array.isArray(saved.timed)) data.timed = saved.timed.filter(x => x && x.id && x.channel && Number.isFinite(x.ends));
} catch (err) {
  if (err.code !== 'ENOENT') {
    console.warn(t(`Não consegui ler ${DATA_FILE}: ${err.message}. O bot vai começar sem os dados antigos.`, `Could not read ${DATA_FILE}: ${err.message}. The bot will start without the old data.`));
    try { fs.copyFileSync(DATA_FILE, `${DATA_FILE}.bak`); } catch { /* sem cópia, segue */ }
  }
}
let saving = null;
function saveData() {
  clearTimeout(saving);
  saving = null;
  try {
    // Escreve ao lado e troca no fim: se o bot cair no meio, o arquivo antigo continua inteiro
    fs.writeFileSync(`${DATA_FILE}.tmp`, JSON.stringify(data));
    fs.renameSync(`${DATA_FILE}.tmp`, DATA_FILE);
  } catch (err) {
    console.warn(t(`Não consegui salvar os dados em ${DATA_FILE}: ${err.message}`, `Could not save data to ${DATA_FILE}: ${err.message}`));
  }
}

// O XP muda a cada mensagem, então espera um pouco e grava tudo de uma vez
function saveSoon() {
  if (!saving) saving = setTimeout(saveData, 15000);
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => { if (saving) saveData(); process.exit(0); });

// ── Ajudantes ──
const num = n => n.toLocaleString(pt ? 'pt-BR' : 'en-US');
const keyOf = (guild, user) => `${guild.id}:${user.id}`;
const inTime = when => `<t:${Math.ceil(when / 1000)}:R>`;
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

// ── Banner com a foto e o nome da pessoa ──
const bannerSystems = ['welcome', 'goodbye', 'levels'].filter(id => sys[id] && sys[id][`${id}_banner`]);
let artist = null;
if (bannerSystems.length) {
  try {
    artist = { ...require('./banner.js'), render: require('@resvg/resvg-js').renderAsync };
  } catch (err) {
    console.warn(t('Os banners ficaram desligados: falta um pacote. Rode npm install na pasta do bot.', 'Banners are off: a package is missing. Run npm install in the bot folder.'), err.message.split('\n')[0]);
  }
}
const BANNER_STYLES = { plain: t('Liso', 'Plain'), waves: t('Ondas', 'Waves'), dots: t('Pontos', 'Dots'), orbits: t('Órbitas', 'Orbits') };
const BANNER_COLORS = { '#7c3aed': t('Roxo', 'Purple'), '#5865f2': t('Azul', 'Blue'), '#0b8fc7': t('Azul claro', 'Light blue'), '#1f9d55': t('Verde', 'Green'), '#f0b232': t('Amarelo', 'Yellow'), '#e8662a': t('Laranja', 'Orange'), '#d93a3f': t('Vermelho', 'Red'), '#e0408f': t('Rosa', 'Pink'), '#23232a': t('Preto', 'Black'), '#ececf1': t('Branco', 'White') };
const membersPickBanner = Boolean(artist && bannerSystems.includes('levels') && sys.levels.levels_banner_members);
const bannerImages = membersPickBanner ? sys.levels.levels_banner_list.slice(0, 20).map(x => ({ id: `img:${cut(x.name, 90)}`, ...x })) : [];

// Baixa uma imagem e devolve os dados dela, do jeito que o desenho aceita
async function picture(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (Number(res.headers.get('content-length')) > 4e6) throw new Error(t('a imagem passa de 4 MB', 'the image is over 4 MB'));
  const bytes = Buffer.from(await res.arrayBuffer());
  const type = { '89504e47': 'png', 47494638: 'gif' }[bytes.toString('hex', 0, 4)] || (bytes[0] === 0xff && bytes[1] === 0xd8 ? 'jpeg' : '');
  if (!type || bytes.length > 4e6) throw new Error(t('use uma imagem PNG, JPG ou GIF de até 4 MB', 'use a PNG, JPG or GIF image up to 4 MB'));
  return `data:image/${type};base64,${bytes.toString('base64')}`;
}
// Os últimos fundos ficam na memória para não baixar de novo a cada banner
const backdrops = new Map();
function backdrop(url) {
  if (!backdrops.has(url)) {
    if (backdrops.size >= 4) backdrops.delete(backdrops.keys().next().value);
    backdrops.set(url, picture(url).catch(err => {
      console.warn(t(`Não consegui usar a imagem do banner (${url}): ${err.message}`, `Could not use the banner image (${url}): ${err.message}`));
      setTimeout(() => backdrops.delete(url), 10 * MINUTE);
      return '';
    }));
  }
  return backdrops.get(url);
}
// O que a pessoa escolheu no /banner. Se a imagem saiu da lista, vale o banner do servidor
function lookOf(guild, user) {
  const saved = membersPickBanner && data.banners[keyOf(guild, user)];
  if (!saved) return {};
  const look = saved.color ? { color: saved.color } : {};
  const mine = bannerImages.find(x => x.id === saved.background);
  if (mine) look.image = mine.image;
  else if (Object.hasOwn(BANNER_STYLES, saved.background || '')) Object.assign(look, { style: saved.background, image: '' });
  return look;
}
// Devolve o arquivo para anexar, ou null. Sem o banner, a mensagem sai do jeito comum
async function drawBanner(id, guild, user, shown, extra = {}) {
  if (!artist || !bannerSystems.includes(id)) return null;
  const option = key => sys[id][`${id}_banner_${key}`];
  try {
    const name = artist.nameFor(shown, user.username);
    const words = { user: name, username: name, server: guild.name, membercount: String(guild.memberCount) };
    const write = text => String(text || '').replace(/\{(user|username|server|membercount)\}/g, (_, key) => words[key]);
    const look = { style: option('style'), color: option('color'), image: option('image'), ...extra.look };
    const [photo, background] = await Promise.all([picture(user.displayAvatarURL({ extension: 'png', forceStatic: true, size: 256 })).catch(() => ''), look.image ? backdrop(look.image) : '']);
    const drawing = artist.svg({ style: look.style, color: look.color, background, photo, name, top: write(extra.top ?? option('top')), bottom: write(extra.bottom ?? option('bottom')), bar: extra.bar });
    const image = await artist.render(drawing, { font: { fontFiles: ['banner-500.ttf', 'banner-700.ttf'].map(f => path.join(__dirname, f)), loadSystemFonts: false, defaultFontFamily: 'Host Grotesk' } });
    return { attachment: image.asPng(), name: 'banner.png' };
  } catch (err) {
    console.warn(t(`Não consegui desenhar o banner: ${err.message}`, `Could not draw the banner: ${err.message}`));
    return null;
  }
}
function rankBanner(guild, user, shown) {
  const { level, xp, need } = progress(data.levels[keyOf(guild, user)] || 0);
  const place = ranking(data.levels, guild).findIndex(x => x.id === user.id) + 1;
  return drawBanner('levels', guild, user, shown, { look: lookOf(guild, user), top: place ? t(`${place}º lugar`, `#${place}`) : guild.name, bottom: `${t('Nível', 'Level')} ${level}, ${num(xp)} / ${num(need)} XP`, bar: xp / need });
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
// O Discord aceita no máximo 5 botões por linha
function inRows(buttons) {
  const rows = [];
  for (let n = 0; n < buttons.length; n += 5) rows.push(new ActionRowBuilder().addComponents(...buttons.slice(n, n + 5)));
  return rows;
}
const privately = content => ({ content, flags: EPHEMERAL });
const notAllowed = i => i.reply(privately(t('Você não tem permissão para isso.', 'You do not have permission to do that.')));
const sameEmoji = (reaction, emoji) => reaction.emoji.name === emoji || reaction.emoji.toString() === emoji;

// ── Comandos criados no editor ──
// Troca {user}, {server} e os campos do comando de uma vez só: o que a pessoa digita não vira outra variável
function fillCommand(text, member, command, values, plain) {
  const person = u => (plain ? u.globalName || u.username : `<@${u.id}>`);
  const words = { user: person(member.user), username: member.user.username, server: member.guild.name, membercount: String(member.guild.memberCount) };
  for (const o of command.options) { const v = values[o.name]; words[o.name] = v === undefined || v === null ? '' : o.kind === 'user' ? person(v) : String(v); }
  return String(text || '').replace(/\{([\p{L}\p{N}_-]{1,32})\}/gu, (all, key) => (Object.hasOwn(words, key.toLowerCase()) ? words[key.toLowerCase()] : all));
}
function customReply(command, member, values = {}) {
  const all = [command.content, ...command.replies].filter(x => x.trim());
  const text = fillCommand(all[Math.floor(Math.random() * all.length)] || '', member, command, values);
  const given = new Set(); // dois botões do mesmo cargo fariam o Discord recusar a mensagem
  const buttons = command.buttons.map(b => {
    const button = new ButtonBuilder();
    if (b.label) button.setLabel(cut(b.label, 80));
    if (b.emoji) button.setEmoji(b.emoji);
    if (b.kind === 'link') return button.setStyle(ButtonStyle.Link).setURL(b.value);
    const role = findRole(member.guild, b.value);
    const problem = roleProblem(member.guild, role);
    if (problem) { console.warn(`${command.prefix}${command.name}, ${b.value}: ${problem}`); return null; }
    if (given.has(role.id)) return null;
    given.add(role.id);
    return button.setStyle(ButtonStyle.Secondary).setCustomId(`role:${role.id}`);
  }).filter(Boolean);
  const reply = {
    ...(buttons.length ? { components: inRows(buttons) } : {}),
    // Com campos, o texto vem de quem usa: ele pode marcar pessoas, mas não cargos nem @everyone
    ...(command.options.length ? { allowedMentions: { parse: ['users'] } } : {}),
  };
  if (!command.embed_title && !command.embed_footer && !command.image_url) return { content: cut(text, 2000).trim() || '\u2026', ...reply };
  const title = fillCommand(command.embed_title, member, command, values, true).trim();
  return {
    ...reply,
    embeds: [embed({
      title,
      desc: text.trim() || (title || command.image_url ? '' : '\u2026'),
      color: command.embed_color,
      footer: fillCommand(command.embed_footer, member, command, values, true),
      image: command.img_pos === 'thumbnail' ? '' : command.image_url,
      thumbnail: command.img_pos === 'thumbnail' ? command.image_url : '',
    })],
  };
}
// Diz por que a pessoa não pode usar o comando agora, ou devolve vazio e começa a contar a espera
const resting = new Map();
function refuse(command, member) {
  if (command.role && !member.permissions.has(PermissionFlagsBits.ManageGuild)) {
    const role = findRole(member.guild, command.role);
    if (!role || !member.roles.cache.has(role.id)) return t(`Só quem tem o cargo **${command.role}** pode usar este comando.`, `Only members with the **${command.role}** role can use this command.`);
  }
  if (!command.cooldown) return '';
  const key = `${command.prefix}${command.name}:${keyOf(member.guild, member)}`;
  const until = resting.get(key) || 0;
  if (until > Date.now()) return t(`Calma! Você pode usar de novo ${inTime(until)}.`, `Slow down! You can use it again ${inTime(until)}.`);
  resting.set(key, Date.now() + command.cooldown * 1000);
  return '';
}
if (commands.some(c => c.cooldown)) setInterval(() => { for (const [key, until] of resting) if (until < Date.now()) resting.delete(key); }, 5 * MINUTE).unref();
async function runSlash(command, i) {
  const no = refuse(command, i.member);
  if (no) return i.reply(privately(no));
  const read = { user: 'getUser', text: 'getString', number: 'getNumber' };
  const values = Object.fromEntries(command.options.map(o => [o.name, i.options[read[o.kind]](o.name)]));
  return i.reply({ ...customReply(command, i.member, values), ...(command.hidden ? { flags: EPHEMERAL } : {}) });
}
// Com prefixo, os campos vêm escritos na mensagem, na ordem: !abracar @pessoa
async function runPrefix(command, msg) {
  const words = msg.content.trim().split(/\s+/).slice(1);
  const values = Object.create(null);
  for (const [n, o] of command.options.entries()) {
    const word = words[0];
    if (word === undefined) continue;
    if (o.kind === 'user') {
      const id = (word.match(/^<@!?(\d{15,25})>$/) || word.match(/^(\d{15,25})$/) || [])[1];
      const found = id && await msg.guild.members.fetch(id).catch(() => null);
      if (found) { values[o.name] = found.user; words.shift(); }
    } else if (o.kind === 'number') {
      const value = Number(word.replace(',', '.'));
      if (Number.isFinite(value)) { values[o.name] = value; words.shift(); }
    } else {
      values[o.name] = cut(n === command.options.length - 1 ? words.splice(0).join(' ') : words.shift(), 300);
    }
  }
  const say = async content => { const m = await msg.reply(content).catch(() => null); if (m) setTimeout(() => m.delete().catch(() => {}), 8000); };
  if (command.options.some(o => o.required && values[o.name] === undefined)) return say(`${t('Use assim', 'Use it like this')}: \`${command.prefix}${command.name} ${command.options.map(o => `${o.kind === 'user' ? '@' : ''}${o.name}${o.required ? '' : '?'}`).join(' ')}\``);
  const no = refuse(command, msg.member);
  if (no) return say(no);
  return msg.reply(customReply(command, msg.member, values));
}

// ── Lista de comandos com barra ──
function buildSlashCommands() {
  const user = required => ({ type: 6, name: 'user', description: t('Membro', 'Member'), required });
  const reason = required => ({ type: 3, name: 'reason', description: t('Motivo', 'Reason'), required });
  const list = slashCommands.map(c => ({ name: c.name, description: cut(c.description, 100) || t('Comando personalizado', 'Custom command'), options: c.options.map(o => ({ type: { user: 6, text: 3, number: 10 }[o.kind], name: o.name, description: { user: t('Pessoa', 'Member'), text: t('Texto', 'Text'), number: t('Número', 'Number') }[o.kind], required: o.required, ...(o.kind === 'text' ? { maxLength: 300 } : {}) })) }));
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
  if (sys.levels) {
    list.push(
      { name: 'rank', description: t('Mostra o nível de um membro', 'Show a member level'), options: [user(false)] },
      ...(membersPickBanner ? [{ name: 'banner', description: t('Muda o seu banner do /rank', 'Change your /rank banner'), options: [
        { type: 3, name: 'background', description: t('Fundo do banner', 'Banner background'), required: false, choices: [...Object.entries(BANNER_STYLES).map(([value, name]) => ({ name, value })), ...bannerImages.map(x => ({ name: cut(x.name, 100), value: x.id })), { name: t('Voltar ao banner do servidor', 'Back to the server banner'), value: 'reset' }] },
        { type: 3, name: 'color', description: t('Cor do banner', 'Banner color'), required: false, choices: Object.entries(BANNER_COLORS).map(([value, name]) => ({ name, value })) },
      ] }] : []),
      { name: 'leaderboard', description: t('Mostra quem tem mais XP', 'Show who has the most XP') },
      { name: 'setlevel', description: t('Muda o nível de um membro', 'Change a member level'), defaultMemberPermissions: PermissionFlagsBits.ManageGuild, options: [user(true), { type: 4, name: 'level', description: t('Nível', 'Level'), required: true, minValue: 0, maxValue: 500 }] },
    );
  }
  if (sys.economy) {
    const amount = (min, max) => ({ type: 4, name: 'amount', description: t('Quantidade', 'Amount'), required: true, minValue: min, maxValue: max });
    list.push(
      { name: 'balance', description: t('Mostra o saldo de um membro', 'Show a member balance'), options: [user(false)] },
      { name: 'daily', description: t('Pega o prêmio do dia', 'Claim the daily reward') },
      { name: 'work', description: t('Trabalha para ganhar moedas', 'Work to earn coins') },
      { name: 'pay', description: t('Envia moedas para outra pessoa', 'Send coins to someone'), options: [user(true), amount(1, MAX_COINS)] },
      { name: 'shop', description: t('Abre a loja de cargos', 'Open the role shop') },
      { name: 'richest', description: t('Mostra quem tem mais moedas', 'Show who has the most coins') },
      { name: 'coins', description: t('Dá ou tira moedas de um membro', 'Give or take coins from a member'), defaultMemberPermissions: PermissionFlagsBits.ManageGuild, options: [user(true), amount(-MAX_COINS, MAX_COINS)] },
    );
    if (sys.economy.economy_bet) list.push({ name: 'bet', description: t('Aposta moedas: dobra ou perde', 'Bet coins: double or nothing'), options: [amount(1, MAX_COINS)] });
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
    const { count, note } = await addWarning(i.guild, target, reason, i.user.username);
    const card = embed({ title: t('Aviso registrado', 'Warning issued'), desc: `**${target.username}** (${t(count === 1 ? '1 aviso' : `${count} avisos`, count === 1 ? '1 warning' : `${count} warnings`)})\n${t('Motivo', 'Reason')}: ${reason}\n${note}` });
    await sendTo(i.guild, sys.moderation.mod_log_channel, { embeds: [card] });
    return i.reply({ embeds: [card] });
  },

  warnings: i => {
    if (!i.member.permissions.has(PermissionFlagsBits.ModerateMembers)) return notAllowed(i);
    const target = i.options.getUser('user');
    const list = activeWarnings(keyOf(i.guild, target));
    return i.reply({ embeds: [embed({ title: t(`Avisos de ${target.username}`, `Warnings for ${target.username}`), desc: list.map((w, n) => `${n + 1}. ${w.reason} (${w.by})`).slice(-25).join('\n') || t('Nenhum aviso.', 'No warnings.') })] });
  },

  clearwarn: i => {
    if (!i.member.permissions.has(PermissionFlagsBits.ModerateMembers)) return notAllowed(i);
    const target = i.options.getUser('user');
    delete data.warnings[keyOf(i.guild, target)];
    saveData();
    return i.reply(t(`Avisos de **${target.username}** apagados.`, `Cleared all warnings for **${target.username}**.`));
  },

  purge: async i => {
    if (!i.member.permissions.has(PermissionFlagsBits.ManageMessages)) return notAllowed(i);
    const deleted = await i.channel.bulkDelete(i.options.getInteger('amount'), true).catch(() => null);
    if (!deleted) return i.reply(privately(t('Não consegui apagar. Confira se o bot pode gerenciar mensagens.', 'Could not delete. Check that the bot can manage messages.')));
    return i.reply(privately(t(`${deleted.size} mensagens apagadas. O Discord não deixa apagar as que têm mais de 14 dias.`, `${deleted.size} messages deleted. Discord does not allow deleting ones older than 14 days.`)));
  },

  rank: async i => {
    const target = i.options.getUser('user') || i.user;
    if (artist && bannerSystems.includes('levels')) {
      await i.deferReply();
      const member = target.id === i.user.id ? i.member : i.guild.members.cache?.get(target.id);
      const file = await rankBanner(i.guild, target, member?.displayName || target.globalName);
      if (file) return i.editReply({ files: [file] });
    }
    const { level, xp, need } = progress(data.levels[keyOf(i.guild, target)] || 0);
    const place = ranking(data.levels, i.guild).findIndex(x => x.id === target.id) + 1;
    const filled = Math.floor(xp / need * 12);
    const card = { embeds: [embed({ title: target.username, thumbnail: target.displayAvatarURL({ size: 256 }), desc: `**${t('Nível', 'Level')} ${level}**${place ? `, ${t(`${place}º lugar`, `#${place}`)}` : ''}\n${'\u25b0'.repeat(filled)}${'\u25b1'.repeat(12 - filled)}\n${num(xp)} / ${num(need)} XP` })] };
    return i.deferred ? i.editReply(card) : i.reply(card);
  },
  banner: async i => {
    const background = i.options.getString('background');
    const color = i.options.getString('color');
    const key = keyOf(i.guild, i.user);
    if (background === 'reset') delete data.banners[key];
    else if (background || color) data.banners[key] = { ...data.banners[key], ...(background ? { background } : {}), ...(color ? { color } : {}) };
    if (background || color) saveData();
    await i.deferReply({ flags: EPHEMERAL });
    const file = await rankBanner(i.guild, i.user, i.member.displayName);
    return i.editReply({ content: background || color ? t('Banner salvo. É assim que ele aparece no /rank.', 'Banner saved. This is how it looks in /rank.') : t('Este é o seu banner. Para mudar, use as opções background e color do comando.', 'This is your banner. To change it, use the background and color options of this command.'), files: file ? [file] : [] });
  },
  leaderboard: i => showTop(i, t('Ranking de níveis', 'Level leaderboard'), ranking(data.levels, i.guild), x => `${t('nível', 'level')} ${progress(x).level}, ${num(x)} XP`, t('Ninguém ganhou XP ainda.', 'Nobody has earned XP yet.')),
  setlevel: async i => {
    if (!i.member.permissions.has(PermissionFlagsBits.ManageGuild)) return notAllowed(i);
    const target = i.options.getUser('user');
    if (target.bot) return i.reply(privately(t('Bots não ganham níveis.', 'Bots do not have levels.')));
    const level = i.options.getInteger('level');
    await i.deferReply({ flags: EPHEMERAL });
    const total = xpUntil(level);
    if (total) data.levels[keyOf(i.guild, target)] = total;
    else delete data.levels[keyOf(i.guild, target)];
    saveData();
    const member = await i.guild.members.fetch(target.id).catch(() => null);
    if (member) await updateLevelRoles(member, level, true);
    return i.editReply(t(`**${target.username}** agora está no nível ${level}.`, `**${target.username}** is now level ${level}.`));
  },

  balance: i => {
    const target = i.options.getUser('user') || i.user;
    return i.reply({ embeds: [embed({ title: target.username, thumbnail: target.displayAvatarURL({ size: 256 }), desc: money(walletOf(i.guild, target).coins) })] });
  },
  daily: i => {
    const cfg = sys.economy;
    const wallet = walletOf(i.guild, i.user);
    const now = Date.now();
    const next = (wallet.daily || 0) + DAY;
    if (next > now) return i.reply(privately(t(`Você já pegou o prêmio de hoje. Volte ${inTime(next)}.`, `You already claimed today's reward. Come back ${inTime(next)}.`)));
    // Passou de 48 horas sem pegar, a sequência recomeça
    const streak = now - (wallet.daily || 0) < 2 * DAY ? (wallet.streak || 0) + 1 : 1;
    const bonus = Math.min(streak - 1, 6) * cfg.economy_streak;
    const coins = setCoins(i.guild, i.user, wallet.coins + cfg.economy_daily + bonus, { daily: now, streak });
    const days = streak > 1 ? t(`\nSequência de ${streak} dias${bonus ? `, com bônus de ${num(bonus)}` : ''}.`, `\n${streak}-day streak${bonus ? `, with a bonus of ${num(bonus)}` : ''}.`) : '';
    return i.reply({ embeds: [embed({ title: t('Prêmio do dia', 'Daily reward'), desc: `+ ${money(cfg.economy_daily + bonus)}${days}\n${t('Saldo', 'Balance')}: ${num(coins)}` })] });
  },
  work: i => {
    const cfg = sys.economy;
    const wallet = walletOf(i.guild, i.user);
    const next = (wallet.work || 0) + cfg.economy_work_cooldown * MINUTE;
    if (next > Date.now()) return i.reply(privately(t(`Você precisa descansar. Volte a trabalhar ${inTime(next)}.`, `You need some rest. Work again ${inTime(next)}.`)));
    const earned = Math.round(cfg.economy_work * (.5 + Math.random()));
    const jobs = t(['Você entregou pizzas pela cidade.', 'Você consertou um computador.', 'Você cuidou do jardim da vizinha.', 'Você fez um show na praça.', 'Você arrumou a biblioteca.'], ['You delivered pizzas around town.', 'You fixed a computer.', 'You looked after a garden.', 'You played a show in the park.', 'You tidied up the library.']);
    const coins = setCoins(i.guild, i.user, wallet.coins + earned, { work: Date.now() });
    return i.reply({ embeds: [embed({ desc: `${jobs[Math.floor(Math.random() * jobs.length)]}\n+ ${money(earned)}\n${t('Saldo', 'Balance')}: ${num(coins)}` })] });
  },
  pay: i => {
    const target = i.options.getUser('user');
    const amount = i.options.getInteger('amount');
    if (target.bot || target.id === i.user.id) return i.reply(privately(t('Escolha outra pessoa para receber.', 'Pick someone else to receive it.')));
    const { coins } = walletOf(i.guild, i.user);
    if (amount < 1 || amount > coins) return i.reply(privately(lacking(coins)));
    setCoins(i.guild, i.user, coins - amount);
    setCoins(i.guild, target, walletOf(i.guild, target).coins + amount);
    return i.reply({ content: t(`<@${i.user.id}> enviou ${money(amount)} para <@${target.id}>.`, `<@${i.user.id}> sent ${money(amount)} to <@${target.id}>.`), allowedMentions: { users: [target.id] } });
  },
  bet: i => {
    const cfg = sys.economy;
    if (!cfg.economy_bet) return i.reply(privately(t('As apostas estão desligadas.', 'Bets are turned off.')));
    const amount = i.options.getInteger('amount');
    const { coins } = walletOf(i.guild, i.user);
    if (cfg.economy_bet_max > 0 && amount > cfg.economy_bet_max) return i.reply(privately(t(`A aposta máxima é ${money(cfg.economy_bet_max)}.`, `The highest bet is ${money(cfg.economy_bet_max)}.`)));
    if (amount < 1 || amount > coins) return i.reply(privately(lacking(coins)));
    const won = Math.random() < .5;
    const left = setCoins(i.guild, i.user, coins + (won ? amount : -amount));
    return i.reply({ embeds: [embed({ title: won ? t('Você ganhou!', 'You won!') : t('Não foi dessa vez.', 'Not this time.'), desc: `${won ? '+' : '-'} ${money(amount)}\n${t('Saldo', 'Balance')}: ${num(left)}` })] });
  },
  richest: i => showTop(i, t('Mais ricos do servidor', 'Richest members'), ranking(data.wallets, i.guild, w => w.coins), money, t('Ninguém tem moedas ainda.', 'Nobody has coins yet.')),
  coins: i => {
    if (!i.member.permissions.has(PermissionFlagsBits.ManageGuild)) return notAllowed(i);
    const target = i.options.getUser('user');
    if (target.bot) return i.reply(privately(t('Bots não têm saldo.', 'Bots do not have a balance.')));
    const coins = setCoins(i.guild, target, walletOf(i.guild, target).coins + i.options.getInteger('amount'));
    return i.reply(privately(t(`Saldo de **${target.username}**: ${money(coins)}`, `**${target.username}** balance: ${money(coins)}`)));
  },
  shop: i => {
    const skipped = [];
    const items = [];
    for (const item of sys.economy.economy_shop) {
      const role = findRole(i.guild, item.role);
      const problem = roleProblem(i.guild, role);
      if (problem) skipped.push(`${item.role}: ${problem}`);
      else if (!items.some(x => x.role.id === role.id)) items.push({ ...item, role });
    }
    if (skipped.length) console.warn(t('Fora da loja:', 'Left out of the shop:'), skipped.join(' | '));
    if (!items.length) return i.reply(privately(t('A loja está vazia.', 'The shop is empty.')));
    const buttons = items.slice(0, 25).map(x => {
      const button = new ButtonBuilder().setCustomId(`buy:${x.role.id}`).setLabel(cut(x.role.name, 80)).setStyle(ButtonStyle.Secondary);
      if (x.emoji) button.setEmoji(x.emoji);
      return button;
    });
    return i.reply({ embeds: [embed({ title: t('Loja', 'Shop'), image: sys.economy.economy_image, desc: `${items.slice(0, 25).map(x => `${x.emoji ? `${x.emoji} ` : ''}**${x.role.name}**: ${num(x.price)} ${sys.economy.economy_name}`).join('\n')}\n\n${t('Clique para comprar.', 'Click to buy.')}` })], components: inRows(buttons) });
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
    await i.reply({ embeds: [embed({ title: t('Sorteio', 'Giveaway'), image: cfg.giveaway_image, desc: [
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
    if (cfg.tickets_btn_emoji) button.setEmoji(cfg.tickets_btn_emoji.trim());
    await channel.send({ embeds: [embed({ title: cfg.tickets_embed_title, desc: cfg.tickets_embed_desc, image: cfg.tickets_image })], components: [new ActionRowBuilder().addComponents(button)] });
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
    await channel.send({ embeds: [embed({ title: cfg.roles_title, desc: cfg.roles_desc, image: cfg.roles_image })], components: inRows(buttons.slice(0, 25).map(b => b.button)) });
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
    await channel.send({ embeds: [embed({ title: cfg.verify_title, desc: cfg.verify_desc, image: cfg.verify_image })], components: [new ActionRowBuilder().addComponents(button)] });
    return i.reply(privately(t(`Painel publicado em ${channel}. Para esconder o resto do servidor, deixe os outros canais visíveis só para o cargo ${role.name}.`, `Panel posted in ${channel}. To hide the rest of the server, make the other channels visible only to the ${role.name} role.`)));
  },
};

// ── Avisos e punição automática ──
const mute = (minutes, name) => ({ can: 'moderatable', name, run: (member, reason) => member.timeout(minutes * MINUTE, reason) });
const PUNISHMENTS = {
  mute10: mute(10, t('silenciar por 10 minutos', 'mute for 10 minutes')),
  mute60: mute(60, t('silenciar por 1 hora', 'mute for 1 hour')),
  mute1440: mute(1440, t('silenciar por 1 dia', 'mute for 1 day')),
  mute10080: mute(10080, t('silenciar por 7 dias', 'mute for 7 days')),
  kick: { can: 'kickable', leaves: true, name: t('expulsar', 'kick'), run: (member, reason) => member.kick(reason) },
  ban: { can: 'bannable', leaves: true, name: t('banir', 'ban'), run: (member, reason) => member.ban({ reason }) },
};
// Avisos sem data são de antes do prazo existir e não vencem
function activeWarnings(key) {
  const days = sys.moderation.mod_warn_days;
  return (data.warnings[key] || []).filter(w => !days || !w.at || Date.now() - w.at < days * DAY);
}
async function addWarning(guild, user, reason, by) {
  const key = keyOf(guild, user);
  const list = [...activeWarnings(key), { reason, by, at: Date.now() }];
  data.warnings[key] = list;
  saveData();
  const count = list.length;
  if (sys.moderation.mod_dm_on_punish) await user.send(t(`Você recebeu um aviso em **${guild.name}**. Motivo: ${reason}. Total: ${count}`, `You received a warning in **${guild.name}**. Reason: ${reason}. Total: ${count}`)).catch(() => {});
  const steps = sys.moderation.mod_steps;
  // Quem já passou do último degrau continua recebendo a punição dele
  const step = steps.find(s => s.count === count) || (steps.length && count > steps.at(-1).count ? steps.at(-1) : null);
  if (!step) {
    const next = steps.find(s => s.count > count);
    return { count, note: next ? t(`Com ${next.count} avisos: ${PUNISHMENTS[next.action].name}.`, `At ${next.count} warnings: ${PUNISHMENTS[next.action].name}.`) : '' };
  }
  const punishment = PUNISHMENTS[step.action];
  const member = await guild.members.fetch(user.id).catch(() => null);
  const done = Boolean(member && member[punishment.can]) && await punishment.run(member, t(`${count} avisos`, `${count} warnings`)).then(() => true, err => { console.warn(`${user.username}: ${err.message}`); return false; });
  if (done && punishment.leaves) { delete data.warnings[key]; saveData(); }
  return { count, note: done ? t(`Punição automática: ${punishment.name}.`, `Automatic punishment: ${punishment.name}.`) : user.id === guild.ownerId ? t('O Discord não deixa punir o dono do servidor.', 'Discord does not allow punishing the server owner.') : t(`Deveria ${punishment.name}, mas não consegui. Confira o cargo do bot.`, `Should ${punishment.name}, but I could not. Check the bot role.`) };
}

// ── Níveis ──
const xpFor = level => 5 * level * level + 50 * level + 100; // quanto falta de um nível para o próximo
function progress(total) {
  let level = 0;
  let xp = total;
  while (xp >= xpFor(level)) xp -= xpFor(level++);
  return { level, xp, need: xpFor(level) };
}
function xpUntil(level) {
  let total = 0;
  for (let n = 0; n < level; n++) total += xpFor(n);
  return total;
}
function ranking(store, guild, value = v => v) {
  const start = `${guild.id}:`;
  return Object.entries(store).filter(([key]) => key.startsWith(start)).map(([key, v]) => ({ id: key.slice(start.length), value: value(v) })).filter(x => x.value > 0).sort((a, b) => b.value - a.value);
}
function showTop(i, title, list, describe, empty) {
  const lines = list.slice(0, 10).map((x, n) => `**${n + 1}.** <@${x.id}>: ${describe(x.value)}`);
  const mine = list.findIndex(x => x.id === i.user.id);
  if (mine >= 10) lines.push('', `**${mine + 1}.** <@${i.user.id}>: ${describe(list[mine].value)}`);
  return i.reply({ embeds: [embed({ title, desc: lines.join('\n') || empty })] });
}

const lastXp = new Map();
const quietChannels = (sys.levels ? sys.levels.levels_ignore : '').split(',').map(cleanName).filter(Boolean);
async function giveXp(msg) {
  const cfg = sys.levels;
  if (!cfg.levels_xp || [msg.channel, msg.channel.parent].some(c => c && (quietChannels.includes(c.id) || quietChannels.includes(String(c.name).toLowerCase())))) return;
  const key = keyOf(msg.guild, msg.author);
  const now = Date.now();
  if (now - (lastXp.get(key) || 0) < cfg.levels_cooldown * 1000) return;
  lastXp.set(key, now);
  const before = data.levels[key] || 0;
  data.levels[key] = Math.min(before + Math.max(1, Math.round(cfg.levels_xp * (.75 + Math.random() * .5))), 1e9);
  saveSoon();
  const { level } = progress(data.levels[key]);
  if (level === progress(before).level) return;
  await updateLevelRoles(msg.member, level, false);
  const text = { content: cut(fill(cfg.levels_msg, msg.member).replaceAll('{level}', () => level), 2000), allowedMentions: { users: [msg.author.id] } };
  const file = cfg.levels_where === 'off' ? null : await drawBanner('levels', msg.guild, msg.author, msg.member.displayName, { look: lookOf(msg.guild, msg.author), top: t('Subiu de nível', 'Level up'), bottom: `${t('Nível', 'Level')} ${level}` });
  if (file) text.files = [file];
  if (cfg.levels_where === 'here' && (text.content || file)) await msg.channel.send(text);
  if (cfg.levels_where === 'channel' && (text.content || file)) await sendTo(msg.guild, cfg.levels_channel, text);
}
if (sys.levels) setInterval(() => { for (const [key, time] of lastXp) if (Date.now() - time > sys.levels.levels_cooldown * 1000) lastXp.delete(key); }, 5 * MINUTE).unref();

// exact: a equipe mudou o nível na mão, então também tira os cargos de níveis que a pessoa perdeu
async function updateLevelRoles(member, level, exact) {
  const cfg = sys.levels;
  const rewards = cfg.levels_rewards.map(x => ({ ...x, role: findRole(member.guild, x.role), name: x.role }));
  const earned = rewards.filter(x => x.level <= level);
  const deserved = cfg.levels_stack ? earned : earned.filter(x => x.level === earned.at(-1).level);
  const keep = new Set();
  for (const { role, name } of deserved) {
    const problem = roleProblem(member.guild, role);
    if (problem) { console.warn(`${name}: ${problem}`); continue; }
    keep.add(role.id);
    if (!member.roles.cache.has(role.id)) await member.roles.add(role.id).catch(err => console.warn(`${name}: ${err.message}`));
  }
  for (const { role, name, level: needed } of rewards) {
    if (role && !keep.has(role.id) && member.roles.cache.has(role.id) && (exact || needed <= level) && !roleProblem(member.guild, role)) await member.roles.remove(role.id).catch(err => console.warn(`${name}: ${err.message}`));
  }
}

// ── Economia ──
const MAX_COINS = 1e9;
const money = n => `${sys.economy.economy_emoji} **${num(n)}** ${sys.economy.economy_name}`.trim();
const lacking = coins => t(`Você não tem moedas suficientes. Seu saldo: ${money(coins)}`, `You do not have enough. Your balance: ${money(coins)}`);
const walletOf = (guild, user) => data.wallets[keyOf(guild, user)] || { coins: sys.economy.economy_start };
function setCoins(guild, user, coins, more = {}) {
  const wallet = { ...walletOf(guild, user), ...more, coins: Math.min(Math.max(Math.round(coins), 0), MAX_COINS) };
  data.wallets[keyOf(guild, user)] = wallet;
  saveData();
  return wallet.coins;
}
// A loja pode ter mudado depois que o painel foi enviado, então confere tudo de novo a cada clique
function forSale(i, roleId) {
  const item = sys.economy ? sys.economy.economy_shop.map(x => ({ ...x, role: findRole(i.guild, x.role) })).find(x => x.role && x.role.id === roleId) : null;
  if (!item) return { problem: t('Este item não está mais à venda.', 'This item is no longer for sale.') };
  if (roleProblem(i.guild, item.role)) return { problem: t('Não consigo entregar esse cargo agora. Avise a equipe do servidor.', 'I cannot hand out this role right now. Please tell the server team.') };
  if (i.member.roles.cache.has(roleId)) return { problem: t('Você já tem esse cargo.', 'You already have this role.') };
  const { coins } = walletOf(i.guild, i.user);
  if (coins < item.price) return { problem: lacking(coins) };
  return item;
}
const buying = new Set();
async function onShopButton(i) {
  const [step, roleId, price] = i.customId.split(':');
  const item = forSale(i, roleId);
  if (step === 'buy') {
    if (item.problem) return i.reply(privately(item.problem));
    const yes = new ButtonBuilder().setCustomId(`buyok:${roleId}:${item.price}`).setLabel(t('Comprar', 'Buy')).setStyle(ButtonStyle.Success);
    return i.reply({ content: t(`Comprar **${item.role.name}** por ${money(item.price)}?`, `Buy **${item.role.name}** for ${money(item.price)}?`), components: [new ActionRowBuilder().addComponents(yes)], flags: EPHEMERAL });
  }
  const answer = content => i.update({ content, components: [] });
  if (item.problem) return answer(item.problem);
  if (item.price !== Number(price)) return answer(t('O preço mudou. Abra a loja de novo.', 'The price changed. Open the shop again.'));
  // Dois cliques seguidos não podem cobrar duas vezes
  const key = `${keyOf(i.guild, i.user)}:${roleId}`;
  if (buying.has(key)) return i.deferUpdate();
  buying.add(key);
  try {
    setCoins(i.guild, i.user, walletOf(i.guild, i.user).coins - item.price);
    try {
      await i.member.roles.add(roleId);
    } catch (err) {
      setCoins(i.guild, i.user, walletOf(i.guild, i.user).coins + item.price);
      console.warn(`${item.role.name}: ${err.message}`);
      return await answer(t('O Discord não deixou entregar o cargo. As moedas voltaram para você.', 'Discord did not let me hand out the role. You got your coins back.'));
    }
    return await answer(t(`Pronto, **${item.role.name}** é seu! Saldo: ${num(walletOf(i.guild, i.user).coins)}`, `Done, **${item.role.name}** is yours! Balance: ${num(walletOf(i.guild, i.user).coins)}`));
  } finally { buying.delete(key); }
}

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
  const result = !yes && !no ? t('Ninguém votou.', 'Nobody voted.') : yes === no ? t('Empate', 'Tie') : yes > no ? t('O sim venceu', 'Yes wins') : t('O não venceu', 'No wins');
  return message.reply({ embeds: [embed({ title: t('Resultado da enquete', 'Poll results'), desc: `${item.question}\n${item.yes} **${yes}**  ${item.no} **${no}**\n${result}` })] });
}

// ── Cargos por botão e verificação ──
// Botão, nível e loja estão ao alcance de qualquer pessoa, então nunca entregam um cargo com poder no servidor
function roleProblem(guild, role) {
  if (!role) return t('não encontrei esse cargo no servidor.', 'I could not find this role in the server.');
  if (role.id === guild.id || role.managed) return t('esse cargo é controlado pelo Discord.', 'this role is controlled by Discord.');
  const P = PermissionFlagsBits;
  if ([P.Administrator, P.ManageGuild, P.ManageRoles, P.ManageChannels, P.ManageMessages, P.ManageWebhooks, P.BanMembers, P.KickMembers, P.ModerateMembers, P.MentionEveryone].some(p => role.permissions.has(p))) return t('esse cargo tem permissões de equipe, então o bot não entrega ele sozinho.', 'this role has staff permissions, so the bot does not hand it out.');
  if (!role.editable) return t('suba o cargo do bot acima dele e confira se o bot pode gerenciar cargos.', 'move the bot role above it and check that the bot can manage roles.');
  return '';
}

async function onRoleButton(i) {
  const cfg = sys.roles;
  const listed = cfg ? cfg.roles_list.map(item => findRole(i.guild, item.role)).filter(Boolean) : [];
  const fromCommands = commands.flatMap(c => c.buttons.filter(b => b.kind === 'role').map(b => findRole(i.guild, b.value))).filter(Boolean);
  const role = [...listed, ...fromCommands].find(r => r.id === i.customId.slice('role:'.length));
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
  if (cfg && cfg.roles_single && listed.some(r => r.id === role.id)) {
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
  if (target.id === i.guild.ownerId) return i.reply(privately(t('O Discord não deixa punir o dono do servidor.', 'Discord does not allow punishing the server owner.')));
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
  if (/^buy(ok)?:/.test(i.customId)) return onShopButton(i);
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
    if (custom) return await runSlash(custom, i);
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

// Devolve as mensagens para apagar, ou null. Lista vazia: resto de um spam já punido, some sem outro aviso
function breaksRules(msg) {
  const cfg = sys.automod;
  if (cfg.automod_ignore_staff && msg.member.permissions.has(PermissionFlagsBits.ManageMessages)) return null;
  const text = msg.content.normalize('NFC').toLowerCase();
  if (bannedWords.some(word => word.test(text))) return [msg];
  if (cfg.automod_anti_invite && /discord(?:app)?\.com\/invite\/|discord\.gg\//.test(text)) return [msg];
  if (cfg.automod_anti_spam) {
    const key = `${msg.guild.id}:${msg.author.id}`;
    const now = Date.now();
    if (now - caughtSpam.get(key) < 5000) return [];
    const sent = [...(recentMessages.get(key) || []).filter(x => now - x.time < 5000), { time: now, msg }];
    recentMessages.set(key, sent);
    if (sent.length >= 5) { recentMessages.delete(key); caughtSpam.set(key, now); return sent.map(x => x.msg); }
  }
  return null;
}
if (sys.automod && sys.automod.automod_anti_spam) {
  setInterval(() => {
    for (const [key, sent] of recentMessages) if (Date.now() - sent.at(-1).time > 5000) recentMessages.delete(key);
    for (const [key, time] of caughtSpam) if (Date.now() - time > 5000) caughtSpam.delete(key);
  }, MINUTE).unref();
}

client.on(Events.MessageCreate, async msg => {
  if (msg.author.bot || !msg.guild || !msg.member) return;
  try {
    const broken = sys.automod && breaksRules(msg);
    if (broken && !broken.length) { await msg.delete().catch(() => {}); return; }
    if (broken) {
      const cfg = sys.automod;
      await Promise.all(broken.map(m => m.delete().catch(() => {})));
      const notice = await msg.channel.send(fill(cfg.automod_warn_msg, msg.member)).catch(() => null);
      if (notice) setTimeout(() => notice.delete().catch(() => {}), 5000);
      const punishments = {
        timeout: () => msg.member.timeout(5 * MINUTE, 'AutoMod'),
        kick: () => msg.member.kick('AutoMod'),
        ban: () => msg.member.ban({ reason: 'AutoMod' }),
      };
      if (punishments[cfg.automod_action]) await punishments[cfg.automod_action]().catch(err => console.warn(`AutoMod: ${err.message}`));
      const strike = cfg.automod_action === 'strike' && sys.moderation ? await addWarning(msg.guild, msg.author, t('Auto-moderação', 'Auto-moderation'), 'AutoMod') : null;
      const result = strike ? `${t('Avisos', 'Warnings')}: ${strike.count}. ${strike.note}` : cfg.automod_action;
      await sendTo(msg.guild, cfg.automod_log_channel || (strike && sys.moderation.mod_log_channel), { embeds: [embed({ title: 'AutoMod', desc: `${msg.author.username} (${result.trim()})\n${cut(msg.content, 300)}` })] });
      return;
    }
    if (sys.levels) await giveXp(msg).catch(err => console.warn(`XP: ${err.message}`));
    const first = msg.content.trim().split(/\s+/)[0].toLowerCase();
    const command = prefixCommands.find(c => first === (c.prefix + c.name).toLowerCase());
    if (command) await runPrefix(command, msg);
  } catch (err) { console.error(t('Erro ao ler mensagem:', 'Message error:'), err); }
});

// ── Entrada e saída de membros ──
async function memberCard(kind, member) {
  const cfg = sys[kind];
  const text = fill(cfg[`${kind}_msg`], member);
  const file = await drawBanner(kind, member.guild, member.user, member.displayName);
  const image = file ? 'attachment://banner.png' : cfg[`${kind}_image`];
  const files = file ? { files: [file] } : {};
  if (!cfg[`${kind}_embed`]) return { content: cut(text, 2000), ...(image && !file ? { embeds: [embed({ image })] } : {}), ...files };
  return { embeds: [embed({ title: fill(cfg[`${kind}_embed_title`], member), desc: text, color: cfg[`${kind}_embed_color`], image, thumbnail: file ? '' : member.user.displayAvatarURL() })], ...files };
}

client.on(Events.GuildMemberAdd, async member => {
  if (sys.welcome) {
    const card = await memberCard('welcome', member);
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
  if (sys.goodbye) await sendTo(member.guild, sys.goodbye.goodbye_channel, await memberCard('goodbye', member));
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
