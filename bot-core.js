// Regras do Orbbis que não dependem da tela: sistemas, validação, permissões e arquivos do bot.
// Usado pelo editor, pela página inicial e pelos testes.
const OrbbisCore = (() => {
  // Textos em par: [português, inglês]
  const text = (id, label, def = '', placeholder = '') => ({ id, type: 'text', label, def, placeholder });
  const area = (id, label, def = '', vars = false) => ({ id, type: 'area', label, def, vars });
  const toggle = (id, label, def) => ({ id, type: 'toggle', label, def });
  const number = (id, label, def, max) => ({ id, type: 'number', label, def, max });
  const image = (id, label) => ({ id, type: 'image', label, def: '' });
  // Lista de linhas com colunas: [chave, nome da coluna]. A primeira é sempre o emoji
  const rows = (id, label, item, cols, def) => ({ id, type: 'rows', label, item, cols: [['emoji', 'Emoji'], ...cols], def });

  // O mesmo, sem o emoji. O terceiro item diz o que cabe na coluna: 'number' ou uma lista de opções
  const table = (id, label, item, cols, def, hint) => ({ id, type: 'rows', label, item, cols, def: [def, def], hint });
  // O banner com a foto e o nome da pessoa. Os outros campos só aparecem com ele ligado
  const BANNER_STYLES = { plain: ['Liso', 'Plain'], waves: ['Ondas', 'Waves'], dots: ['Pontos', 'Dots'], orbits: ['Órbitas', 'Orbits'] };
  const banner = (id, name, top, bottom) => [
    { ...toggle(`${id}_banner`, name, false), hint: ['O bot desenha uma imagem para cada pessoa. Ele passa a usar mais memória.', 'The bot draws an image for each person. It will use more memory.'] },
    { id: `${id}_banner_style`, type: 'select', label: ['Fundo do banner', 'Banner background'], def: 'plain', options: BANNER_STYLES },
    { id: `${id}_banner_color`, type: 'color', label: ['Cor do banner', 'Banner color'], def: '#7c3aed' },
    { ...image(`${id}_banner_image`, ['Imagem no fundo do banner (opcional)', 'Banner background image (optional)']), hint: ['PNG, JPG ou GIF parado, de preferência com 1000 x 320. Entra no lugar do fundo escolhido.', 'PNG, JPG or still GIF, ideally 1000 x 320. It replaces the background above.'] },
    ...(top ? [text(`${id}_banner_top`, ['Texto acima do nome', 'Text above the name'], top)] : []),
    ...(bottom ? [text(`${id}_banner_bottom`, ['Texto abaixo do nome', 'Text below the name'], bottom)] : []),
  ].map((f, n) => (n ? { ...f, when: `${id}_banner` } : f));
  const PUNISHMENTS = { mute10: ['Silenciar por 10 minutos', 'Mute for 10 minutes'], mute60: ['Silenciar por 1 hora', 'Mute for 1 hour'], mute1440: ['Silenciar por 1 dia', 'Mute for 1 day'], mute10080: ['Silenciar por 7 dias', 'Mute for 7 days'], kick: ['Expulsar', 'Kick'], ban: ['Banir', 'Ban'] };

  const CHANNEL = ['Canal (nome ou ID)', 'Channel (name or ID)'];
  const LOG = ['Canal de registros (nome ou ID)', 'Log channel (name or ID)'];

  const SYSTEMS = {
    welcome: {
      name: ['Boas-vindas', 'Welcome'], desc: ['Recebe cada pessoa que entra no servidor.', 'Greets everyone who joins the server.'],
      commands: [],
      fields: [
        text('welcome_channel', CHANNEL, ['geral', 'general'], 'geral'),
        area('welcome_msg', ['Mensagem', 'Message'], ['Bem-vindo(a), {user}! Você é o membro nº {membercount} de **{server}**.', 'Welcome {user} to **{server}**! You are member #{membercount}.'], true),
        toggle('welcome_dm', ['Enviar no privado em vez do canal', 'Send as a DM instead'], false),
        toggle('welcome_embed', ['Mostrar em um cartão (embed)', 'Show in an embed'], true),
        text('welcome_embed_title', ['Título do cartão', 'Embed title'], ['Chegou gente nova', 'Someone new is here']),
        { id: 'welcome_embed_color', type: 'color', label: ['Cor do cartão', 'Embed color'], def: '#7c3aed' },
        image('welcome_image', ['Imagem ou GIF', 'Image or GIF']),
        ...banner('welcome', ['Banner com a foto e o nome de quem entrou', 'Banner with the new member’s picture and name'], ['Boas-vindas ao {server}', 'Welcome to {server}'], ['Você é o membro nº {membercount}', 'You are member #{membercount}']),
      ],
    },
    goodbye: {
      name: ['Despedida', 'Goodbye'], desc: ['Avisa quando alguém sai.', 'Posts a message when someone leaves.'],
      commands: [],
      fields: [
        text('goodbye_channel', CHANNEL, ['geral', 'general'], 'geral'),
        area('goodbye_msg', ['Mensagem', 'Message'], ['{username} saiu do servidor. Até a próxima!', '{username} left the server. See you around!'], true),
        toggle('goodbye_embed', ['Mostrar em um cartão (embed)', 'Show in an embed'], false),
        image('goodbye_image', ['Imagem ou GIF', 'Image or GIF']),
        ...banner('goodbye', ['Banner com a foto e o nome de quem saiu', 'Banner with the picture and name of who left'], ['Até a próxima', 'See you around'], ['Agora somos {membercount} no {server}', 'We are now {membercount} in {server}']),
      ],
    },
    automod: {
      name: ['Auto-moderação', 'Auto-moderation'], desc: ['Apaga palavras proibidas, convites e spam.', 'Removes banned words, invites and spam.'],
      commands: [],
      fields: [
        { ...area('automod_words', ['Palavras proibidas, separadas por vírgula', 'Banned words, separated by commas']), hint: ['Bloqueia a palavra inteira. Com * no fim, pega também as variações: chat* bloqueia chato e chatice.', 'Blocks the whole word. Add * at the end to catch variations: spam* blocks spammer and spamming.'] },
        { id: 'automod_action', type: 'select', label: ['O que fazer com quem escreveu', 'What to do with the author'], def: 'warn', options: { warn: ['Só avisar', 'Just warn'], strike: ['Dar um aviso que conta na punição automática', 'Give a warning that counts for automatic punishment'], timeout: ['Silenciar por 5 minutos', 'Timeout for 5 minutes'], kick: ['Expulsar', 'Kick'], ban: ['Banir', 'Ban'] } },
        text('automod_warn_msg', ['Aviso no canal', 'Warning in the channel'], ['{user}, essa mensagem não é permitida aqui.', '{user}, that message is not allowed here.']),
        toggle('automod_anti_invite', ['Bloquear convites de outros servidores', 'Block invites to other servers'], true),
        toggle('automod_anti_spam', ['Bloquear 5 mensagens em 5 segundos', 'Block 5 messages in 5 seconds'], true),
        toggle('automod_ignore_staff', ['Deixar de fora quem pode gerenciar mensagens', 'Skip members who can manage messages'], true),
        text('automod_log_channel', LOG, '', 'mod-logs'),
      ],
    },
    moderation: {
      name: ['Moderação', 'Moderation'], desc: ['Banir, silenciar e avisar, com punição automática.', 'Ban, mute and warn, with automatic punishment.'],
      commands: ['ban', 'kick', 'mute', 'warn', 'warnings', 'clearwarn', 'purge'],
      fields: [
        text('mod_log_channel', LOG, 'mod-logs', 'mod-logs'),
        table('mod_steps', ['Punição automática por avisos', 'Automatic punishment for warnings'], ['punição', 'punishment'], [['count', ['Avisos', 'Warnings'], 'number'], ['action', ['Punição', 'Punishment'], PUNISHMENTS]], [{ count: '3', action: 'mute60' }, { count: '5', action: 'kick' }], ['Em cada linha: quantos avisos e o que acontece. Sem linhas, o bot só conta os avisos.', 'In each row: how many warnings and what happens. With no rows, the bot only counts warnings.']),
        number('mod_warn_days', ['Avisos vencem depois de quantos dias (0 nunca)', 'Warnings expire after how many days (0 never)'], 30, 3650),
        toggle('mod_dm_on_punish', ['Avisar a pessoa punida no privado', 'DM the punished member'], true),
      ],
    },
    logs: {
      name: ['Registros', 'Server logs'], desc: ['Guarda entradas, saídas, banimentos e mensagens alteradas.', 'Records joins, leaves, bans and changed messages.'],
      commands: [],
      fields: [
        text('logs_channel', LOG, 'logs', 'logs'),
        toggle('logs_joins', ['Entradas', 'Joins'], true),
        toggle('logs_leaves', ['Saídas', 'Leaves'], true),
        toggle('logs_bans', ['Banimentos', 'Bans'], true),
        toggle('logs_msg_edit', ['Mensagens editadas', 'Edited messages'], true),
        toggle('logs_msg_delete', ['Mensagens apagadas', 'Deleted messages'], true),
      ],
    },
    autorole: {
      name: ['Cargo automático', 'Auto role'], desc: ['Dá um cargo a quem acabou de entrar.', 'Gives a role to new members.'],
      commands: [],
      fields: [
        text('autorole_role', ['Nome do cargo, igual ao do servidor', 'Role name, exactly as in the server'], ['Membro', 'Member']),
        toggle('autorole_bots', ['Dar também a bots', 'Also give it to bots'], false),
      ],
    },
    tickets: {
      name: ['Tickets de suporte', 'Support tickets'], desc: ['Abre um canal privado para cada pedido de ajuda.', 'Opens a private channel for each help request.'],
      commands: ['tickets'],
      fields: [
        text('tickets_channel', ['Canal do painel (vazio usa o canal do comando)', 'Panel channel (empty uses the command channel)'], '', 'suporte'),
        text('tickets_embed_title', ['Título do painel', 'Panel title'], ['Central de ajuda', 'Help center']),
        area('tickets_embed_desc', ['Texto do painel', 'Panel text'], ['Precisa de ajuda? Abra um ticket e a equipe responde em um canal só seu.', 'Need help? Open a ticket and the team will answer in a private channel.']),
        image('tickets_image', ['Banner do painel, imagem ou GIF (opcional)', 'Panel banner, image or GIF (optional)']),
        text('tickets_btn_label', ['Texto do botão', 'Button text'], ['Abrir ticket', 'Open ticket']),
        text('tickets_btn_emoji', ['Emoji do botão (opcional)', 'Button emoji (optional)'], '🎫'),
        rows('tickets_categories', ['Categorias', 'Categories'], ['categoria', 'category'], [['name', ['Nome', 'Name']], ['desc', ['Descrição', 'Description']]], [
          [{ emoji: '🔧', name: 'Suporte técnico', desc: 'Erros e problemas' }, { emoji: '💳', name: 'Pagamentos', desc: 'Cobranças e reembolsos' }, { emoji: '💬', name: 'Outro assunto', desc: '' }],
          [{ emoji: '🔧', name: 'Technical support', desc: 'Bugs and errors' }, { emoji: '💳', name: 'Payments', desc: 'Billing and refunds' }, { emoji: '💬', name: 'Something else', desc: '' }],
        ]),
        area('tickets_welcome_msg', ['Mensagem dentro do ticket', 'Message inside the ticket'], ['Obrigado pelo contato! A equipe já vai te responder.', 'Thanks for reaching out! The team will be with you shortly.']),
        text('tickets_close_label', ['Texto do botão de fechar', 'Close button text'], ['Fechar ticket', 'Close ticket']),
        text('tickets_category', ['Pasta onde os tickets são criados', 'Folder where tickets are created'], 'Tickets'),
        text('tickets_ping_role', ['Cargo da equipe (nome ou ID)', 'Team role (name or ID)'], '', 'Suporte'),
        text('tickets_log_channel', LOG, '', 'ticket-logs'),
        toggle('tickets_allow_image', ['Pedir link de imagem ao abrir', 'Ask for an image link when opening'], false),
      ],
    },
    roles: {
      name: ['Cargos por botão', 'Button roles'], desc: ['Cada pessoa escolhe os próprios cargos clicando.', 'Members pick their own roles with a click.'],
      commands: ['roles'],
      note: ['Crie os cargos no servidor primeiro. Depois use /roles para publicar o painel. Cargos com permissões de equipe não podem ser dados por botão.', 'Create the roles in the server first. Then use /roles to post the panel. Roles with staff permissions cannot be given by a button.'],
      fields: [
        text('roles_channel', ['Canal do painel (vazio usa o canal do comando)', 'Panel channel (empty uses the command channel)'], '', 'cargos'),
        text('roles_title', ['Título do painel', 'Panel title'], ['Escolha os seus cargos', 'Pick your roles']),
        area('roles_desc', ['Texto do painel', 'Panel text'], ['Clique para receber um cargo. Clique de novo para tirar.', 'Click to get a role. Click again to remove it.']),
        image('roles_image', ['Banner do painel, imagem ou GIF (opcional)', 'Panel banner, image or GIF (optional)']),
        { ...rows('roles_list', ['Botões', 'Buttons'], ['botão', 'button'], [['name', ['Texto do botão', 'Button text']], ['role', ['Cargo no servidor', 'Role in the server']]], [
          [{ emoji: '🎮', name: 'Jogos', role: 'Jogos' }, { emoji: '📢', name: 'Avisos', role: 'Avisos' }, { emoji: '🎁', name: 'Sorteios', role: 'Sorteios' }],
          [{ emoji: '🎮', name: 'Games', role: 'Games' }, { emoji: '📢', name: 'News', role: 'News' }, { emoji: '🎁', name: 'Giveaways', role: 'Giveaways' }],
        ]), hint: ['Em cada linha: emoji, texto do botão e cargo, com o nome igual ao do servidor.', 'In each row: emoji, button text and role, with the same name as in the server.'] },
        toggle('roles_single', ['Só um cargo por pessoa (bom para cores)', 'Only one role per person (good for colors)'], false),
      ],
    },
    verify: {
      name: ['Verificação', 'Verification'], desc: ['Libera o servidor para quem clicar no botão.', 'Opens the server to whoever clicks the button.'],
      commands: ['verify'],
      note: ['No servidor, deixe os canais visíveis só para o cargo de verificado e o canal da verificação aberto para todos. Depois use /verify para publicar o painel.', 'In your server, make the channels visible only to the verified role and keep the verification channel open to everyone. Then use /verify to post the panel.'],
      fields: [
        text('verify_channel', ['Canal do painel (vazio usa o canal do comando)', 'Panel channel (empty uses the command channel)'], '', 'verificacao'),
        text('verify_role', ['Cargo de quem foi verificado', 'Role for verified members'], ['Verificado', 'Verified']),
        text('verify_remove_role', ['Cargo para tirar ao verificar (opcional)', 'Role to remove when verified (optional)']),
        text('verify_title', ['Título do painel', 'Panel title'], ['Verificação', 'Verification']),
        area('verify_desc', ['Texto do painel', 'Panel text'], ['Clique no botão para liberar o servidor.', 'Click the button to open the server.']),
        image('verify_image', ['Banner do painel, imagem ou GIF (opcional)', 'Panel banner, image or GIF (optional)']),
        text('verify_btn_label', ['Texto do botão', 'Button text'], ['Quero entrar', 'Let me in']),
        text('verify_btn_emoji', ['Emoji do botão (opcional)', 'Button emoji (optional)'], '✅'),
        toggle('verify_question', ['Pedir uma conta simples, para segurar robôs', 'Ask a simple sum, to hold back bots'], true),
        number('verify_min_age', ['Idade mínima da conta em dias (0 desliga)', 'Minimum account age in days (0 turns it off)'], 1, 3650),
        text('verify_log_channel', LOG, '', 'logs'),
      ],
    },
    levels: {
      name: ['Níveis', 'Levels'], desc: ['Dá XP a quem conversa e cargos a quem sobe de nível.', 'Gives XP for chatting and roles for leveling up.'],
      commands: ['rank', 'banner', 'leaderboard', 'setlevel'],
      fields: [
        number('levels_xp', ['XP por mensagem, em média', 'XP per message, on average'], 20, 1000),
        { ...number('levels_cooldown', ['Segundos entre uma mensagem que conta e outra', 'Seconds between messages that count'], 60, 3600), hint: ['Evita que alguém suba de nível fazendo spam. O nível 1 pede 100 XP, e cada nível pede um pouco mais.', 'Keeps people from leveling up with spam. Level 1 takes 100 XP, and each level takes a bit more.'] },
        { id: 'levels_where', type: 'select', label: ['Onde avisar que alguém subiu', 'Where to announce a level up'], def: 'here', options: { here: ['No canal da conversa', 'In the same channel'], channel: ['Em um canal só para isso', 'In a specific channel'], off: ['Não avisar', 'Do not announce'] } },
        text('levels_channel', ['Canal dos avisos (se escolheu um só para isso)', 'Announcement channel (if you picked a specific one)'], '', 'niveis'),
        { ...area('levels_msg', ['Mensagem ao subir de nível', 'Level up message'], ['{user} chegou ao **nível {level}**!', '{user} reached **level {level}**!'], true), hint: ['Use {level} para mostrar o nível.', 'Use {level} to show the level.'] },
        table('levels_rewards', ['Cargos por nível', 'Level roles'], ['cargo', 'role'], [['level', ['Nível', 'Level'], 'number'], ['role', ['Cargo no servidor', 'Role in the server']]], [], ['Crie os cargos no servidor primeiro e escreva o nome igual. Cargos com permissões de equipe não são entregues.', 'Create the roles in the server first and write the same name. Roles with staff permissions are not given.']),
        toggle('levels_stack', ['Manter os cargos dos níveis anteriores', 'Keep the roles from earlier levels'], true),
        text('levels_ignore', ['Canais que não dão XP, separados por vírgula', 'Channels that give no XP, separated by commas'], '', 'comandos, spam'),
        ...banner('levels', ['Banner com foto no aviso de nível e no /rank', 'Picture banner on level ups and in /rank']),
        { ...toggle('levels_banner_members', ['Cada pessoa escolhe o próprio banner com /banner', 'Members pick their own banner with /banner'], true), when: 'levels_banner' },
        { ...table('levels_banner_list', ['Suas imagens para as pessoas escolherem', 'Your images for members to pick'], ['imagem', 'image'], [['name', ['Nome', 'Name']], ['image', ['Link da imagem', 'Image link'], 'url']], [], ['Entram na lista do /banner junto com os quatro fundos prontos. As pessoas não enviam imagens próprias, só escolhem as suas.', 'They join the four ready-made backgrounds in /banner. Members cannot upload images, they only pick from yours.']), when: ['levels_banner', 'levels_banner_members'] },
      ],
    },
    economy: {
      name: ['Economia', 'Economy'], desc: ['Moeda do servidor, prêmio diário e loja de cargos.', 'Server currency, daily reward and role shop.'],
      commands: ['balance', 'daily', 'work', 'pay', 'bet', 'shop', 'richest', 'coins'],
      note: ['É tudo de brincadeira: as moedas só valem dentro do servidor. A equipe usa /coins para dar ou tirar moedas.', 'It is all for fun: coins are only worth something inside the server. The team uses /coins to give or take coins.'],
      fields: [
        text('economy_name', ['Nome da moeda, no plural', 'Currency name, plural'], ['moedas', 'coins']),
        text('economy_emoji', ['Emoji da moeda', 'Currency emoji'], '🪙'),
        number('economy_start', ['Saldo de quem começa', 'Starting balance'], 100, 1000000),
        number('economy_daily', ['Prêmio diário', 'Daily reward'], 200, 1000000),
        { ...number('economy_streak', ['Bônus por dia seguido', 'Bonus per day in a row'], 25, 100000), hint: ['Cresce por até 6 dias seguidos e recomeça se a pessoa faltar.', 'Grows for up to 6 days in a row and restarts if the person misses a day.'] },
        number('economy_work', ['Ganho por trabalho, em média', 'Earnings per job, on average'], 80, 1000000),
        number('economy_work_cooldown', ['Minutos entre um trabalho e outro', 'Minutes between jobs'], 60, 10080),
        toggle('economy_bet', ['Permitir /bet: dobra ou perde o valor', 'Allow /bet: double or nothing'], true),
        number('economy_bet_max', ['Aposta máxima (0 sem limite)', 'Highest bet (0 for no limit)'], 1000, 1000000000),
        image('economy_image', ['Banner da loja, imagem ou GIF (opcional)', 'Shop banner, image or GIF (optional)']),
        { ...rows('economy_shop', ['Loja de cargos', 'Role shop'], ['item', 'item'], [['role', ['Cargo no servidor', 'Role in the server']], ['price', ['Preço', 'Price'], 'number']], [
          [{ emoji: '🌟', role: 'VIP', price: '5000' }, { emoji: '🎨', role: 'Colorido', price: '2000' }],
          [{ emoji: '🌟', role: 'VIP', price: '5000' }, { emoji: '🎨', role: 'Colorful', price: '2000' }],
        ]), hint: ['Em cada linha: emoji, cargo e preço. Crie os cargos no servidor com o mesmo nome.', 'In each row: emoji, role and price. Create the roles in the server with the same name.'] },
      ],
    },
    giveaway: {
      name: ['Sorteios', 'Giveaways'], desc: ['Sorteia um prêmio entre quem reagir.', 'Picks a winner among people who react.'],
      commands: ['giveaway'],
      fields: [
        number('giveaway_duration', ['Duração padrão em minutos', 'Default duration in minutes'], 60, 35000),
        text('giveaway_emoji', ['Emoji para participar', 'Emoji to enter'], '🎉'),
        text('giveaway_winner_msg', ['Mensagem do resultado', 'Winner message'], ['{winner} ganhou **{prize}**!', '{winner} won **{prize}**!']),
        image('giveaway_image', ['Banner do sorteio, imagem ou GIF (opcional)', 'Giveaway banner, image or GIF (optional)']),
        { ...text('giveaway_role', ['Cargo que pode criar sorteios (opcional)', 'Role that can start giveaways (optional)'], '', ''), hint: ['Quem pode gerenciar o servidor sempre consegue. Vazio, só essas pessoas.', 'People who can manage the server always can. If empty, only they can.'] },
        number('giveaway_min_account_age', ['Idade mínima da conta em dias', 'Minimum account age in days'], 0, 3650),
      ],
    },
    polls: {
      name: ['Enquetes', 'Polls'], desc: ['Pergunta algo e conta os votos.', 'Asks a question and counts the votes.'],
      commands: ['poll'],
      fields: [
        text('polls_yes', ['Emoji do sim', 'Yes emoji'], '👍'),
        text('polls_no', ['Emoji do não', 'No emoji'], '👎'),
        toggle('polls_show_results', ['Publicar o resultado no fim', 'Post the result at the end'], true),
        number('polls_duration', ['Duração em minutos', 'Duration in minutes'], 30, 35000),
      ],
    },
    info: {
      name: ['Informações', 'Server info'], desc: ['Comandos simples sobre o servidor e os membros.', 'Simple commands about the server and its members.'],
      commands: ['ping', 'serverinfo', 'userinfo', 'avatar'],
      fields: [
        toggle('info_ping', ['/ping, latência do bot', '/ping, bot latency'], true),
        toggle('info_serverinfo', ['/serverinfo, dados do servidor', '/serverinfo, server details'], true),
        toggle('info_userinfo', ['/userinfo, dados de um membro', '/userinfo, member details'], true),
        toggle('info_avatar', ['/avatar, foto de um membro', '/avatar, member picture'], true),
      ],
    },
  };

  const PREFIXES = ['/', '!', '?', '.', '+', '-'];
  const STATUS_TYPES = { Playing: ['Jogando', 'Playing'], Watching: ['Assistindo', 'Watching'], Listening: ['Ouvindo', 'Listening to'], Competing: ['Competindo em', 'Competing in'] };
  const pick = (pair, lang) => (Array.isArray(pair) ? pair[lang === 'pt' ? 0 : 1] : pair);
  const clone = value => JSON.parse(JSON.stringify(value));
  const fieldDefault = (field, lang) => clone(pick(field.def, lang));

  const isColor = v => /^#[0-9a-f]{6}$/i.test(v);
  const isUrl = v => /^https?:\/\/[^\s"'<>]+$/i.test(v);
  // O Discord recusa a mensagem inteira se o link de um botão não for um endereço completo
  const isLink = v => { try { return isUrl(v) && /[^.]\.[^.]/.test(new URL(v).hostname); } catch { return false; } };
  const str = (v, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');
  // Emoji comum ou do servidor, no formato <:nome:id>. O Discord recusa o painel inteiro se um botão tiver outra coisa
  // Um só: 👨‍👩‍👧 é um emoji feito de vários pedaços, ✅✅ são dois
  const letters = v => (typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(v)].length : 1);
  const isEmoji = v => /^<a?:\w{2,32}:\d{15,25}>$/.test(v) || (letters(v) === 1 && /[\p{Extended_Pictographic}\p{RI}\u20e3]/u.test(v) && !/[\p{L}\s]/u.test(v));
  const digits = v => String(v ?? '').replace(/\D/g, '').slice(0, 9).replace(/^0+(?=\d)/, '');
  const cleanCommandName = v => str(v, 100).trim().toLowerCase().replace(/^[/!?.+-]+/, '').replace(/\s+/g, '-').slice(0, 32);

  function newProject(lang) {
    const project = { version: '2.0', bot: { name: '', clientId: '', avatar: '', prefix: '/', statusType: 'Playing', statusText: '' }, commands: [], systems: {}, systemsConfig: {} };
    for (const [id, system] of Object.entries(SYSTEMS)) {
      project.systems[id] = id === 'info';
      project.systemsConfig[id] = Object.fromEntries(system.fields.map(f => [f.id, fieldDefault(f, lang)]));
    }
    return project;
  }

  function cleanField(field, value, fallback) {
    if (value === undefined || value === null) return fallback;
    const cell = (kind, key, v) => {
      if (kind === 'number') return digits(v);
      if (kind === 'url') return str(v, 500).trim();
      if (kind) return Object.hasOwn(kind, v) ? v : Object.keys(kind)[0];
      return str(v, key === 'emoji' ? 60 : 100);
    };
    switch (field.type) {
      case 'toggle': return Boolean(value);
      case 'number': { const n = Math.round(Number(value)); return Number.isFinite(n) ? Math.min(Math.max(n, 0), field.max) : fallback; }
      case 'color': return isColor(value) ? value : fallback;
      case 'image': return isUrl(value) ? value : '';
      case 'select': return Object.hasOwn(field.options, value) ? value : fallback;
      case 'rows': return Array.isArray(value) ? value.slice(0, 25).map(c => Object.fromEntries(field.cols.map(([key, , kind]) => [key, cell(kind, key, c?.[key])]))) : fallback;
      default: return str(value);
    }
  }

  // ── Comandos criados pela pessoa ──
  const OPTION_KINDS = { user: ['Pessoa', 'Member'], text: ['Texto', 'Text'], number: ['Número', 'Number'] };
  const BUTTON_KINDS = { link: ['Abre um link', 'Opens a link'], role: ['Dá um cargo', 'Gives a role'] };
  const OWN_WORDS = ['user', 'username', 'server', 'membercount'];
  const MAX = { options: 5, buttons: 5, replies: 20, cooldown: 86400 };
  const listOf = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
  function cleanCommand(c) {
    return {
      prefix: PREFIXES.includes(c.prefix) ? c.prefix : '/',
      name: cleanCommandName(c.name),
      description: str(c.description, 100),
      content: str(c.content, 2000),
      replies: (Array.isArray(c.replies) ? c.replies : []).filter(x => typeof x === 'string').slice(0, MAX.replies).map(x => x.slice(0, 2000)),
      options: listOf(c.options).slice(0, MAX.options).map(o => ({ name: cleanCommandName(o.name), kind: Object.hasOwn(OPTION_KINDS, o.kind) ? o.kind : 'user', required: o.required !== false })),
      buttons: listOf(c.buttons).slice(0, MAX.buttons).map(b => ({ emoji: str(b.emoji, 60), label: str(b.label, 80), kind: Object.hasOwn(BUTTON_KINDS, b.kind) ? b.kind : 'link', value: str(b.value, 500).trim() })),
      role: str(c.role, 100),
      cooldown: Math.min(Math.max(Math.round(Number(c.cooldown)) || 0, 0), MAX.cooldown),
      hidden: Boolean(c.hidden),
      image_url: isUrl(c.image_url) ? c.image_url : '',
      img_pos: c.img_pos === 'thumbnail' ? 'thumbnail' : 'below',
      embed_title: str(c.embed_title, 256),
      embed_color: isColor(c.embed_color) ? c.embed_color : '#7c3aed',
      embed_footer: str(c.embed_footer, 2000),
    };
  }
  // Atalhos escritos na resposta que não existem, quase sempre um campo com o nome errado
  function unknownWords(c) {
    const known = [...OWN_WORDS, ...c.options.map(o => o.name)];
    const found = [c.content, ...c.replies, c.embed_title, c.embed_footer].join(' ').match(/\{[\p{L}\p{N}_-]{1,32}\}/gu) || [];
    return [...new Set(found)].filter(x => !known.includes(x.slice(1, -1).toLowerCase()));
  }
  // Exemplos para começar: cada um mostra uma das novidades
  const EXAMPLES = {
    hug: { name: ['abracar', 'hug'], label: ['Abraçar alguém', 'Hug someone'], description: ['Dá um abraço em alguém', 'Hug someone'], options: [[{ name: 'pessoa', kind: 'user' }], [{ name: 'member', kind: 'user' }]], content: ['{user} deu um abraço bem apertado em {pessoa}! 🤗', '{user} gave {member} a big hug! 🤗'], replies: [['{user} abraçou {pessoa} e não quer mais soltar.', '{pessoa} ganhou um abraço surpresa de {user}!'], ['{user} hugged {member} and will not let go.', '{member} got a surprise hug from {user}!']], cooldown: 5 },
    ball: { name: ['bola8', '8ball'], label: ['Bola mágica', 'Magic 8 ball'], description: ['Faça uma pergunta de sim ou não', 'Ask a yes or no question'], options: [[{ name: 'pergunta', kind: 'text' }], [{ name: 'question', kind: 'text' }]], content: ['> {pergunta}\n🎱 Com certeza.', '> {question}\n🎱 Definitely.'], replies: [['> {pergunta}\n🎱 Melhor não contar com isso.', '> {pergunta}\n🎱 Pergunte de novo mais tarde.', '> {pergunta}\n🎱 Tudo indica que sim.', '> {pergunta}\n🎱 Nem pensar.'], ['> {question}\n🎱 Do not count on it.', '> {question}\n🎱 Ask again later.', '> {question}\n🎱 All signs point to yes.', '> {question}\n🎱 No way.']] },
    links: { name: ['redes', 'links'], label: ['Links com botões', 'Links with buttons'], description: ['Onde nos encontrar', 'Where to find us'], embed_title: ['Onde nos encontrar', 'Find us here'], content: ['Clique para abrir. Tem novidade toda semana!', 'Click to open. There is something new every week!'], buttons: [[{ emoji: '📺', label: 'YouTube', kind: 'link', value: 'https://youtube.com' }, { emoji: '📷', label: 'Instagram', kind: 'link', value: 'https://instagram.com' }], [{ emoji: '📺', label: 'YouTube', kind: 'link', value: 'https://youtube.com' }, { emoji: '📷', label: 'Instagram', kind: 'link', value: 'https://instagram.com' }]] },
    dice: { name: ['moeda', 'coinflip'], label: ['Cara ou coroa', 'Heads or tails'], description: ['Joga uma moeda', 'Flip a coin'], content: ['🪙 Deu **cara**!', '🪙 It is **heads**!'], replies: [['🪙 Deu **coroa**!'], ['🪙 It is **tails**!']] },
  };
  const exampleCommand = (id, lang) => cleanCommand(Object.fromEntries(Object.entries(EXAMPLES[id]).map(([k, v]) => [k, clone(pick(v, lang))])));

  // Aceita projetos novos e também os orbbis.json da versão antiga
  function readProject(raw, lang) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('invalid project');
    if (!raw.bot && !raw.commands && !raw.systems) throw new Error('invalid project');
    const project = newProject(lang);
    const bot = raw.bot || {};
    project.bot.name = str(bot.name, 100);
    project.bot.clientId = /^\d{15,25}$/.test(bot.clientId) ? bot.clientId : '';
    project.bot.avatar = /^https:\/\/cdn\.discordapp\.com\/[\w./?=-]+$/.test(bot.avatar) ? bot.avatar : '';
    project.bot.prefix = PREFIXES.includes(bot.prefix) ? bot.prefix : '/';
    project.bot.statusType = Object.hasOwn(STATUS_TYPES, bot.statusType) ? bot.statusType : 'Playing';
    project.bot.statusText = str(bot.statusText, 128);
    project.commands = listOf(raw.commands).map(cleanCommand);
    for (const [id, system] of Object.entries(SYSTEMS)) {
      if (raw.systems && id in raw.systems) project.systems[id] = Boolean(raw.systems[id]);
      const saved = { ...(raw.systemsConfig?.[id] || {}) };
      // Antes havia só um limite, que expulsava
      if (id === 'moderation' && saved.mod_warn_threshold !== undefined && !saved.mod_steps) saved.mod_steps = Number(saved.mod_warn_threshold) > 0 ? [{ count: saved.mod_warn_threshold, action: 'kick' }] : [];
      if (!saved[`${id}_image`] && saved[`${id}_image_upload`]) saved[`${id}_image`] = saved[`${id}_image_upload`];
      for (const f of system.fields) project.systemsConfig[id][f.id] = cleanField(f, saved[f.id], project.systemsConfig[id][f.id]);
    }
    return project;
  }

  // Modelos: bots já montados para a pessoa só trocar os textos. Comandos: [nome, título do cartão, resposta]
  const TEMPLATES = {
    games: {
      name: ['Servidor de jogos', 'Gaming server'], desc: ['Recebe a galera, faz sorteio e decide o jogo da noite.', 'Welcomes players, runs giveaways and picks tonight’s game.'], color: '#a321c9',
      systems: ['welcome', 'autorole', 'roles', 'levels', 'economy', 'giveaway', 'polls', 'info'], status: ['Playing', ['com a galera', 'with the squad']],
      config: { welcome: { welcome_embed_title: ['Novo player no servidor', 'New player joined'], welcome_msg: ['{user} entrou no **{server}**! Já somos {membercount}.\nUse /regras antes de jogar.', '{user} joined **{server}**! We are {membercount} now.\nUse /rules before playing.'] } },
      commands: [
        [['regras', 'rules'], ['Regras do servidor', 'Server rules'], ['1. Respeite todo mundo\n2. Sem trapaça\n3. Sem spam', '1. Respect everyone\n2. No cheating\n3. No spam']],
        [['time', 'squad'], ['Procurando time?', 'Looking for a squad?'], ['Diga o **jogo**, o seu **nível** e o **horário** e espere alguém chamar.', 'Post the **game**, your **rank** and the **time**, and wait for a ping.']],
        [['horarios', 'schedule'], ['Quando a gente joga', 'When we play'], ['**Sexta:** 21h\n**Sábado:** 20h', '**Friday:** 9 pm\n**Saturday:** 8 pm']],
      ],
    },
    store: {
      name: ['Loja', 'Store'], desc: ['Atende por ticket e responde as dúvidas que sempre voltam.', 'Handles tickets and answers the questions that keep coming.'], color: '#b07400',
      systems: ['welcome', 'tickets', 'moderation', 'logs'], status: ['Watching', ['os pedidos', 'the orders']],
      config: {
        welcome: { welcome_embed_title: ['Bem-vindo à loja', 'Welcome to the store'], welcome_msg: ['Oi, {user}! Veja /pagamento e /entrega, ou abra um ticket para comprar.', 'Hi {user}! Check /payment and /delivery, or open a ticket to buy.'] },
        tickets: { tickets_embed_title: ['Atendimento', 'Customer service'], tickets_embed_desc: ['Quer comprar ou precisa de ajuda com um pedido? Abra um ticket.', 'Want to buy, or need help with an order? Open a ticket.'], tickets_categories: [
          [{ emoji: '🛒', name: 'Quero comprar', desc: 'Pedidos novos' }, { emoji: '📦', name: 'Meu pedido', desc: 'Entrega e troca' }, { emoji: '💬', name: 'Outro assunto', desc: '' }],
          [{ emoji: '🛒', name: 'I want to buy', desc: 'New orders' }, { emoji: '📦', name: 'My order', desc: 'Delivery and returns' }, { emoji: '💬', name: 'Something else', desc: '' }],
        ] },
      },
      commands: [
        [['pagamento', 'payment'], ['Formas de pagamento', 'Payment methods'], ['Aceitamos **Pix** e **cartão**.\nAbra um ticket para receber os dados.', 'We accept **card** and **bank transfer**.\nOpen a ticket to get the details.']],
        [['entrega', 'delivery'], ['Prazo de entrega', 'Delivery time'], ['A entrega sai depois da confirmação do pagamento.', 'Orders ship after the payment is confirmed.']],
        [['horario', 'hours'], ['Horário de atendimento', 'Opening hours'], ['**Segunda a sexta:** 9h às 18h', '**Monday to Friday:** 9 am to 6 pm']],
      ],
    },
    study: {
      name: ['Grupo de estudos', 'Study group'], desc: ['Organiza o material, o cronograma e as votações.', 'Keeps materials, schedule and votes in one place.'], color: '#1f72d6',
      systems: ['welcome', 'autorole', 'polls', 'info'], status: ['Listening', ['lo-fi para estudar', 'lo-fi beats']],
      config: { welcome: { welcome_embed_title: ['Mais alguém para estudar', 'A new study buddy'], welcome_msg: ['Oi, {user}! Veja /material e /cronograma para começar.', 'Hi {user}! Check /materials and /schedule to get started.'] }, autorole: { autorole_role: ['Estudante', 'Student'] } },
      commands: [
        [['material', 'materials'], ['Material de estudo', 'Study materials'], ['**Matemática:** cole o link aqui\n**Redação:** cole o link aqui', '**Math:** paste the link here\n**Writing:** paste the link here']],
        [['cronograma', 'schedule'], ['Cronograma da semana', 'This week'], ['**Segunda:** matemática\n**Quarta:** redação\n**Sexta:** revisão', '**Monday:** math\n**Wednesday:** writing\n**Friday:** review']],
        [['regras', 'rules'], ['Combinados', 'House rules'], ['1. Dúvida nenhuma é boba\n2. Silêncio nas salas de foco\n3. Cite a fonte', '1. No question is silly\n2. Quiet in focus rooms\n3. Cite your sources']],
      ],
    },
    creator: {
      name: ['Comunidade de criador', 'Creator community'], desc: ['Protege o chat de convites e spam e divulga as suas redes.', 'Keeps invites and spam out and shares your channels.'], color: '#cf2f83',
      systems: ['welcome', 'automod', 'levels', 'giveaway', 'info'], status: ['Watching', ['a próxima live', 'the next stream']],
      config: { welcome: { welcome_embed_title: ['Mais um inscrito', 'New subscriber'], welcome_msg: ['Que bom ter você aqui, {user}! Use /redes para não perder nada.', 'Great to have you, {user}! Use /links so you never miss a thing.'] } },
      commands: [
        [['redes', 'links'], ['Onde me achar', 'Find me here'], ['**YouTube:** cole o link aqui\n**Twitch:** cole o link aqui\n**Instagram:** cole o link aqui', '**YouTube:** paste the link here\n**Twitch:** paste the link here\n**Instagram:** paste the link here']],
        [['live', 'stream'], ['Horário das lives', 'Stream schedule'], ['**Terça e quinta:** 20h', '**Tuesday and Thursday:** 8 pm']],
        [['parceria', 'business'], ['Contato comercial', 'Business contact'], ['Mande a proposta para: escreva o e-mail aqui', 'Send proposals to: write the email here']],
      ],
    },
  };
  // Troca comandos e sistemas pelos do modelo, mas mantém o bot (nome, foto e identificação do token)
  function fromTemplate(project, id, lang) {
    const model = TEMPLATES[id];
    const deep = v => (Array.isArray(v) ? clone(pick(v, lang)) : v);
    return readProject({
      bot: { ...project.bot, statusType: model.status[0], statusText: pick(model.status[1], lang) },
      systems: Object.fromEntries(Object.keys(SYSTEMS).map(s => [s, model.systems.includes(s)])),
      systemsConfig: Object.fromEntries(Object.entries(model.config).map(([s, fields]) => [s, Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, deep(v)]))])),
      commands: model.commands.map(([name, title, content]) => ({ prefix: '/', name: pick(name, lang), description: pick(title, lang), embed_title: pick(title, lang), content: pick(content, lang), embed_color: model.color })),
    }, lang);
  }
  // Comandos de modelo que ainda têm um texto do tipo "cole o link aqui"
  const unfinishedCommands = project => project.commands.filter(c => /(link|e-?mail) (aqui|here)/i.test(c.content));
  // Projeto resumido para caber em um link: só o que é diferente do padrão, sem token nem identificação do bot
  function packProject(project, lang) {
    const blank = newProject(lang);
    const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
    const config = {};
    for (const [id, system] of Object.entries(SYSTEMS)) for (const f of system.fields) if (differs(project.systemsConfig[id][f.id], blank.systemsConfig[id][f.id])) (config[id] ??= {})[f.id] = project.systemsConfig[id][f.id];
    const { name, prefix, statusType, statusText } = project.bot;
    return { lang, bot: { name, prefix, statusType, statusText }, systems: activeSystems(project), config, commands: project.commands.map(c => Object.fromEntries(Object.entries(c).filter(([k, v]) => v && !(Array.isArray(v) && !v.length) && !(k === 'img_pos' && v === 'below')))) };
  }
  function unpackProject(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.systems) || !Array.isArray(data.commands)) throw new Error('invalid link');
    const { name, prefix, statusType, statusText } = data.bot || {};
    return readProject({ bot: { name, prefix, statusType, statusText }, commands: data.commands.slice(0, 100), systems: Object.fromEntries(Object.keys(SYSTEMS).map(id => [id, data.systems.includes(id)])), systemsConfig: data.config }, data.lang === 'en' ? 'en' : 'pt');
  }
  // Diz se a pessoa já mexeu em algo que um modelo apagaria
  function hasWork(project, lang) {
    const blank = newProject(lang);
    return project.commands.length > 0 || JSON.stringify([project.systems, project.systemsConfig]) !== JSON.stringify([blank.systems, blank.systemsConfig]);
  }

  const BANNER_SYSTEMS = ['welcome', 'goodbye', 'levels'];
  const usesBanner = (project, id) => (id ? [id] : BANNER_SYSTEMS).some(x => project.systems[x] && project.systemsConfig[x][`${x}_banner`]);
  const activeSystems = project => Object.keys(SYSTEMS).filter(id => project.systems[id]);

  function systemCommands(project) {
    return activeSystems(project).flatMap(id => SYSTEMS[id].commands.filter(name => (id === 'info' ? project.systemsConfig.info[`info_${name}`] : name !== 'banner' || (project.systemsConfig.levels.levels_banner && project.systemsConfig.levels.levels_banner_members))));
  }

  // Devolve null quando está tudo certo, ou a frase que explica o que corrigir
  function commandProblem(project, command, index, lang) {
    const say = (p, e) => pick([p, e], lang);
    const label = command.prefix + command.name;
    if (!command.name) return say('Dê um nome ao comando.', 'Give the command a name.');
    if (!/^[\p{L}\p{N}_-]+$/u.test(command.name)) return say(`"${command.name}": use só letras, números, - e _ no nome.`, `"${command.name}": use only letters, numbers, - and _ in the name.`);
    if (project.commands.some((c, i) => i !== index && c.prefix === command.prefix && c.name === command.name)) return say(`Já existe um comando ${label}.`, `There is already a ${label} command.`);
    if (command.prefix === '/' && systemCommands(project).includes(command.name)) return say(`${label} já é usado por um sistema ligado. Escolha outro nome.`, `${label} is already used by a system that is on. Pick another name.`);
    if (!command.content.trim() && !command.embed_title.trim() && !command.image_url) return say(`Escreva o que ${label} deve responder.`, `Write what ${label} should reply.`);
    const names = new Set();
    for (const o of command.options) {
      if (!o.name) return say(`Dê um nome a cada campo de ${label}.`, `Name every field of ${label}.`);
      if (!/^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(o.name)) return say(`"${o.name}": use só letras, números, - e _ no nome do campo, começando com letra ou número.`, `"${o.name}": use only letters, numbers, - and _ in the field name, starting with a letter or number.`);
      if (OWN_WORDS.includes(o.name)) return say(`O campo não pode se chamar "${o.name}", porque {${o.name}} já existe.`, `A field cannot be called "${o.name}", because {${o.name}} already exists.`);
      if (names.has(o.name)) return say(`${label} tem dois campos chamados "${o.name}".`, `${label} has two fields called "${o.name}".`);
      names.add(o.name);
    }
    for (const b of command.buttons.filter(isFilled)) {
      const name = b.label.trim() || b.emoji.trim();
      if (!name) return say(`Escreva o texto de cada botão de ${label}.`, `Write the text of every button of ${label}.`);
      if (b.emoji.trim() && !isEmoji(b.emoji.trim())) return say(`Botão "${name}": "${b.emoji}" não é um emoji.`, `Button "${name}": "${b.emoji}" is not an emoji.`);
      if (b.kind === 'link' && !isLink(b.value)) return say(`Botão "${name}": escreva o link completo, como https://site.com`, `Button "${name}": write the full link, like https://site.com`);
      if (b.kind === 'role' && !b.value) return say(`Botão "${name}": diga qual cargo ele dá.`, `Button "${name}": choose the role it gives.`);
      if (b.kind === 'role' && command.buttons.some(x => x !== b && x.kind === 'role' && x.value.trim().toLowerCase() === b.value.trim().toLowerCase())) return say(`Dois botões de ${label} dão o cargo "${b.value}". Deixe só um.`, `Two buttons of ${label} give the "${b.value}" role. Keep only one.`);
    }
    return null;
  }
  const isFilled = b => Boolean(b.label.trim() || b.emoji.trim() || b.value.trim());

  function findProblems(project, token, lang) {
    const say = (p, e) => pick([p, e], lang);
    const problems = [];
    if (!token) problems.push({ step: 1, text: say('Cole o token do bot.', 'Paste the bot token.') });
    project.commands.forEach((c, i) => { const text = commandProblem(project, c, i, lang); if (text) problems.push({ step: 2, text }); });
    const slash = systemCommands(project).length + project.commands.filter(c => c.prefix === '/').length;
    if (slash > 100) problems.push({ step: 2, text: say(`O Discord aceita até 100 comandos com /, e este bot tem ${slash}. Apague alguns, troque o prefixo deles ou desligue um sistema.`, `Discord accepts up to 100 / commands, and this bot has ${slash}. Delete some, change their prefix or turn off a system.`) });
    const cfg = project.systemsConfig;
    const need = (id, field, ptText, enText) => { if (project.systems[id] && !String(cfg[id][field]).trim()) problems.push({ step: 3, text: say(ptText, enText) }); };
    if (!cfg.welcome.welcome_dm) need('welcome', 'welcome_channel', 'Boas-vindas: diga em qual canal enviar.', 'Welcome: choose a channel.');
    need('goodbye', 'goodbye_channel', 'Despedida: diga em qual canal enviar.', 'Goodbye: choose a channel.');
    need('logs', 'logs_channel', 'Registros: diga em qual canal enviar.', 'Server logs: choose a channel.');
    need('autorole', 'autorole_role', 'Cargo automático: diga qual cargo dar.', 'Auto role: choose a role.');
    need('tickets', 'tickets_btn_label', 'Tickets: escreva o texto do botão.', 'Tickets: write the button text.');
    need('tickets', 'tickets_close_label', 'Tickets: escreva o texto do botão de fechar.', 'Tickets: write the close button text.');
    need('giveaway', 'giveaway_emoji', 'Sorteios: escolha um emoji.', 'Giveaways: choose an emoji.');
    need('polls', 'polls_yes', 'Enquetes: escolha o emoji do sim.', 'Polls: choose the yes emoji.');
    need('polls', 'polls_no', 'Enquetes: escolha o emoji do não.', 'Polls: choose the no emoji.');
    const emoji = (id, value, ptWhere, enWhere) => { const v = String(value).trim(); if (project.systems[id] && v && !isEmoji(v)) problems.push({ step: 3, text: `${pick(SYSTEMS[id].name, lang)}: ${say(`"${v}" não é um emoji. Use um só, ${ptWhere}.`, `"${v}" is not an emoji. Use a single one, ${enWhere}.`)}` }); };
    emoji('tickets', cfg.tickets.tickets_btn_emoji, 'no botão', 'on the button');
    for (const x of cfg.tickets.tickets_categories) if (x.name.trim()) emoji('tickets', x.emoji, `na categoria "${x.name.trim()}"`, `in the "${x.name.trim()}" category`);
    emoji('giveaway', cfg.giveaway.giveaway_emoji, 'para participar', 'to enter');
    emoji('polls', cfg.polls.polls_yes, 'para o sim', 'for yes');
    emoji('polls', cfg.polls.polls_no, 'para o não', 'for no');
    const wrong = (id, bad, ptText, enText) => { if (project.systems[id] && bad) problems.push({ step: 3, text: say(ptText, enText) }); };
    wrong('polls', cfg.polls.polls_yes.trim() && cfg.polls.polls_yes.trim() === cfg.polls.polls_no.trim(), 'Enquetes: o sim e o não precisam de emojis diferentes.', 'Polls: yes and no need different emojis.');
    wrong('tickets', !cfg.tickets.tickets_embed_title.trim() && !cfg.tickets.tickets_embed_desc.trim() && !cfg.tickets.tickets_image, 'Tickets: escreva o título ou o texto do painel.', 'Tickets: write the panel title or text.');
    for (const [id, pt, en] of [['welcome', 'Boas-vindas', 'Welcome'], ['goodbye', 'Despedida', 'Goodbye']]) {
      const get = key => cfg[id][`${id}_${key}`];
      wrong(id, !get('msg').trim() && !(get('embed') && String(get('embed_title') || '').trim()) && !get('image') && !get('banner'), `${pt}: escreva a mensagem.`, `${en}: write the message.`);
    }
    need('roles', 'roles_title', 'Cargos por botão: escreva o título do painel.', 'Button roles: write the panel title.');
    need('verify', 'verify_role', 'Verificação: diga qual cargo dar.', 'Verification: choose a role.');
    need('verify', 'verify_title', 'Verificação: escreva o título do painel.', 'Verification: write the panel title.');
    need('verify', 'verify_btn_label', 'Verificação: escreva o texto do botão.', 'Verification: write the button text.');
    const same = (a, b) => a.trim().replace(/^@/, '').toLowerCase() === b.trim().replace(/^@/, '').toLowerCase();
    if (project.systems.roles) {
      const list = cfg.roles.roles_list;
      if (!list.some(x => x.role.trim())) problems.push({ step: 3, text: say('Cargos por botão: diga o cargo de pelo menos um botão.', 'Button roles: choose the role of at least one button.') });
      for (const x of list) if (x.name.trim() && !x.role.trim()) problems.push({ step: 3, text: say(`Cargos por botão: diga qual cargo o botão "${x.name}" dá.`, `Button roles: choose the role for the "${x.name}" button.`) });
      for (const x of list) if (x.role.trim() && x.emoji.trim() && !isEmoji(x.emoji.trim())) problems.push({ step: 3, text: say(`Cargos por botão: "${x.emoji}" não é um emoji.`, `Button roles: "${x.emoji}" is not an emoji.`) });
    }
    if (project.systems.verify) {
      const emoji = cfg.verify.verify_btn_emoji.trim();
      if (emoji && !isEmoji(emoji)) problems.push({ step: 3, text: say(`Verificação: "${emoji}" não é um emoji.`, `Verification: "${emoji}" is not an emoji.`) });
      if (project.systems.autorole && cfg.verify.verify_role.trim() && same(cfg.autorole.autorole_role, cfg.verify.verify_role)) problems.push({ step: 3, text: say('O cargo automático dá o mesmo cargo da verificação, então ninguém precisaria se verificar. Troque um dos dois.', 'Auto role gives the same role as verification, so nobody would need to verify. Change one of them.') });
    }
    if (project.systems.automod && cfg.automod.automod_action === 'strike' && !project.systems.moderation) problems.push({ step: 3, text: say('Auto-moderação: para dar avisos que contam, ligue também a Moderação.', 'Auto-moderation: to give warnings that count, turn on Moderation too.') });
    if (project.systems.moderation && cfg.moderation.mod_steps.some(x => !Number(x.count))) problems.push({ step: 3, text: say('Moderação: diga com quantos avisos cada punição acontece.', 'Moderation: set how many warnings trigger each punishment.') });
    if (project.systems.levels) {
      if (cfg.levels.levels_where === 'channel') need('levels', 'levels_channel', 'Níveis: diga em qual canal avisar.', 'Levels: choose the announcement channel.');
      for (const x of cfg.levels.levels_rewards) {
        if (x.role.trim() && !Number(x.level)) problems.push({ step: 3, text: say(`Níveis: diga em qual nível o cargo "${x.role}" é dado.`, `Levels: set the level for the "${x.role}" role.`) });
        if (!x.role.trim() && Number(x.level)) problems.push({ step: 3, text: say(`Níveis: diga qual cargo o nível ${x.level} dá.`, `Levels: choose the role for level ${x.level}.`) });
      }
    }
    if (project.systems.levels && cfg.levels.levels_banner) for (const x of cfg.levels.levels_banner_list) {
      if (!x.name.trim() !== !x.image) problems.push({ step: 3, text: say('Níveis: cada imagem do /banner precisa de nome e link.', 'Levels: each /banner image needs a name and a link.') });
      else if (x.image && !isUrl(x.image)) problems.push({ step: 3, text: say(`Níveis: o link da imagem "${x.name}" não começa com https://.`, `Levels: the link for the image "${x.name}" does not start with https://.`) });
    }
    for (const id of BANNER_SYSTEMS) {
      const links = usesBanner(project, id) ? [cfg[id][`${id}_banner_image`], ...(id === 'levels' ? cfg.levels.levels_banner_list.map(x => x.image) : [])] : [];
      if (links.some(x => /\.(webp|avif|svg)([?#]|$)/i.test(x))) problems.push({ step: 3, text: `${pick(SYSTEMS[id].name, lang)}: ${say('a imagem do banner precisa ser PNG, JPG ou GIF.', 'the banner image must be PNG, JPG or GIF.')}` });
    }
    need('economy', 'economy_name', 'Economia: dê um nome à moeda.', 'Economy: name the currency.');
    if (project.systems.economy) for (const x of cfg.economy.economy_shop) {
      if (x.role.trim() && !Number(x.price)) problems.push({ step: 3, text: say(`Economia: diga o preço do cargo "${x.role}".`, `Economy: set the price of the "${x.role}" role.`) });
      if (!x.role.trim() && Number(x.price)) problems.push({ step: 3, text: say('Economia: diga qual cargo a loja vende em cada linha.', 'Economy: choose the role sold in each shop row.') });
      if (x.role.trim() && x.emoji.trim() && !isEmoji(x.emoji.trim())) problems.push({ step: 3, text: say(`Economia: "${x.emoji}" não é um emoji.`, `Economy: "${x.emoji}" is not an emoji.`) });
    }
    if (project.systems.tickets && !cfg.tickets.tickets_categories.some(c => c.name.trim())) problems.push({ step: 3, text: say('Tickets: crie pelo menos uma categoria.', 'Tickets: add at least one category.') });
    return problems;
  }

  // Bits oficiais do Discord. O de silenciar é o 40, por isso BigInt: conta normal estoura em 32 bits.
  const PERMISSIONS = {
    view: [10n, ['Ver canais', 'View channels']], send: [11n, ['Enviar mensagens', 'Send messages']], embed: [14n, ['Enviar cartões', 'Embed links']],
    attach: [15n, ['Anexar arquivos', 'Attach files']], history: [16n, ['Ler histórico', 'Read message history']], react: [6n, ['Reagir', 'Add reactions']],
    messages: [13n, ['Gerenciar mensagens', 'Manage messages']], channels: [4n, ['Gerenciar canais', 'Manage channels']], roles: [28n, ['Gerenciar cargos', 'Manage roles']],
    kick: [1n, ['Expulsar membros', 'Kick members']], ban: [2n, ['Banir membros', 'Ban members']], timeout: [40n, ['Silenciar membros', 'Timeout members']],
  };
  function invitePermissions(project) {
    const on = project.systems;
    const needed = new Set(['view', 'send', 'embed', 'attach', 'history']);
    const add = (...keys) => keys.forEach(k => needed.add(k));
    if (on.polls || on.giveaway) add('react');
    if (on.moderation) add('messages', 'kick', 'ban', 'timeout');
    if (on.automod) { add('messages'); const a = project.systemsConfig.automod.automod_action; if (Object.hasOwn(PERMISSIONS, a)) add(a); }
    const listsRoles = (id, field) => on[id] && project.systemsConfig[id][field].some(x => x.role.trim());
    if (project.commands.some(c => c.buttons.some(b => b.kind === 'role' && b.value)) || on.autorole || on.roles || on.verify || listsRoles('levels', 'levels_rewards') || listsRoles('economy', 'economy_shop')) add('roles');
    if (on.tickets) add('channels');
    const keys = Object.keys(PERMISSIONS).filter(k => needed.has(k));
    return { keys, value: keys.reduce((sum, k) => sum | (1n << PERMISSIONS[k][0]), 0n).toString() };
  }
  const inviteUrl = project => `https://discord.com/oauth2/authorize?client_id=${project.bot.clientId}&permissions=${invitePermissions(project).value}&scope=bot+applications.commands`;

  // Quais chaves a pessoa precisa ligar no Developer Portal
  function neededIntents(project) {
    const on = project.systems;
    const logs = project.systemsConfig.logs;
    return {
      members: Boolean(on.welcome || on.goodbye || on.autorole || (on.logs && (logs.logs_joins || logs.logs_leaves))),
      content: Boolean(on.automod || project.commands.some(c => c.prefix !== '/') || (on.logs && (logs.logs_msg_edit || logs.logs_msg_delete))),
    };
  }

  // Sistemas que guardam algo no data.json do bot
  const keepsData = project => ['moderation', 'levels', 'economy', 'giveaway', 'polls'].some(id => project.systems[id]);

  const slug = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'bot-discord';

  function botConfig(project, lang) {
    const systems = {};
    for (const id of activeSystems(project)) systems[id] = clone(project.systemsConfig[id]);
    if (systems.tickets) systems.tickets.tickets_categories = systems.tickets.tickets_categories.filter(c => c.name.trim()).map(c => ({ ...c, emoji: c.emoji.trim() }));
    if (systems.giveaway) systems.giveaway.giveaway_emoji = systems.giveaway.giveaway_emoji.trim();
    if (systems.polls) Object.assign(systems.polls, { polls_yes: systems.polls.polls_yes.trim(), polls_no: systems.polls.polls_no.trim() });
    if (systems.roles) systems.roles.roles_list = systems.roles.roles_list.map(x => ({ emoji: x.emoji.trim(), name: x.name.trim(), role: x.role.trim() })).filter(x => x.role);
    if (systems.moderation) systems.moderation.mod_steps = systems.moderation.mod_steps.map(x => ({ count: Number(x.count), action: x.action })).filter(x => x.count).sort((a, b) => a.count - b.count);
    if (systems.levels) systems.levels.levels_banner_list = systems.levels.levels_banner_list.map(x => ({ name: x.name.trim(), image: x.image })).filter(x => x.name && isUrl(x.image));
    if (systems.levels) systems.levels.levels_rewards = systems.levels.levels_rewards.map(x => ({ level: Number(x.level), role: x.role.trim() })).filter(x => x.level && x.role).sort((a, b) => a.level - b.level);
    if (systems.economy) Object.assign(systems.economy, { economy_name: systems.economy.economy_name.trim(), economy_emoji: systems.economy.economy_emoji.trim(), economy_shop: systems.economy.economy_shop.map(x => ({ emoji: x.emoji.trim(), role: x.role.trim(), price: Number(x.price) })).filter(x => x.role && x.price) });
    if (systems.verify) systems.verify.verify_btn_emoji = systems.verify.verify_btn_emoji.trim();
    return { name: project.bot.name || 'Bot', lang: lang === 'pt' ? 'pt' : 'en', accent: '#7c3aed', statusType: project.bot.statusType, statusText: project.bot.statusText.trim(), systems,
      // O Discord exige os campos obrigatórios antes dos outros
      commands: clone(project.commands).map(c => ({ ...c, replies: c.replies.filter(x => x.trim()), options: [...c.options].sort((a, b) => b.required - a.required), buttons: c.buttons.filter(isFilled).map(b => ({ ...b, emoji: b.emoji.trim(), label: b.label.trim() })), role: c.role.trim() })) };
  }

  function botReadme(project, lang) {
    const say = (p, e) => pick([p, e], lang);
    const intents = neededIntents(project);
    const switches = [intents.members && 'Server Members Intent', intents.content && 'Message Content Intent'].filter(Boolean);
    const list = [...systemCommands(project).map(n => `- \`/${n}\``), ...project.commands.map(c => `- \`${c.prefix}${c.name}\`${c.description ? `: ${c.description}` : ''}`)];
    return [
      `# ${project.bot.name || 'Bot'}`, '',
      say('Bot criado com o Orbbis.', 'Bot created with Orbbis.'), '',
      `## ${say('Como ligar no computador', 'How to run it on your computer')}`, '',
      say('1. Instale o Node.js 20 ou mais novo: https://nodejs.org', '1. Install Node.js 20 or newer: https://nodejs.org'),
      say('2. No Windows, abra `start.bat`. No Linux ou Mac, rode `sh start.sh`.', '2. On Windows, open `start.bat`. On Linux or Mac, run `sh start.sh`.'), '',
      ...(switches.length ? [say('No Discord Developer Portal, em Bot, ligue antes:', 'In the Discord Developer Portal, under Bot, turn on first:'), '', ...switches.map(s => `- ${s}`), ''] : []),
      `## ${say('Token', 'Token')}`, '',
      say('O token fica só no arquivo `.env`. Não envie esse arquivo a ninguém nem ao GitHub. O `.gitignore` já impede isso.', 'The token lives only in the `.env` file. Do not send it to anyone or push it to GitHub. The `.gitignore` already prevents that.'), '',
      ...(keepsData(project) ? [`## ${say('Dados do bot', 'Bot data')}`, '', say('Avisos, níveis, moedas, sorteios e enquetes em andamento ficam no arquivo `data.json`, criado pelo bot. Ao trocar o bot por uma versão nova, extraia por cima da mesma pasta ou leve esse arquivo junto.', 'Warnings, levels, coins and running giveaways and polls are kept in `data.json`, created by the bot. When you replace the bot with a new version, extract it over the same folder or bring that file along.'), ''] : []),
      ...(list.length ? [`## ${say('Comandos', 'Commands')}`, '', ...list, ''] : []),
    ].join('\n');
  }

  const HOSTS = {
    pc: { name: ['Meu computador', 'My computer'] },
    discloud: { name: 'Discloud', url: 'https://discloud.com' },
    railway: { name: 'Railway', url: 'https://railway.app' },
    render: { name: 'Render', url: 'https://render.com' },
    digitalocean: { name: 'DigitalOcean', url: 'https://www.digitalocean.com' },
  };

  // art: { source, fonts }, o desenho do banner e a fonte dele. Só entra no ZIP de quem ligou o banner
  function botFiles(project, token, host, lang, runtime, art) {
    const draws = Boolean(art) && usesBanner(project);
    const say = (p, e) => pick([p, e], lang);
    const id = slug(project.bot.name);
    const oneLine = v => String(v).replace(/[\r\n]+/g, ' ').trim();
    const files = [
      ['index.js', runtime],
      ['config.json', JSON.stringify(botConfig(project, lang), null, 2)],
      ['package.json', JSON.stringify({ name: id, version: '1.0.0', private: true, main: 'index.js', scripts: { start: 'node index.js' }, engines: { node: '>=20' }, dependencies: { ...(draws ? { '@resvg/resvg-js': '^2.6.2' } : {}), 'discord.js': '^14.17.0', dotenv: '^16.4.5' } }, null, 2)],
      ['.env', `TOKEN=${oneLine(token)}\n`],
      ['.env.example', 'TOKEN=\n'],
      ['.gitignore', 'node_modules/\n.env\ndata.json*\n'],
      ['README.md', botReadme(project, lang)],
      ...(draws ? [['banner.js', art.source], ...art.fonts] : []),
    ];
    const keep = (p, e) => (keepsData(project) ? [say(p, e)] : []);
    const guide = (name, steps) => files.push([`${say('COMO-HOSPEDAR', 'HOSTING')}.md`, `# ${name}\n\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n`]);
    const secret = say('Crie a variável `TOKEN` no painel, com o valor que está no arquivo `.env`.', 'Create the `TOKEN` variable in the dashboard, using the value from the `.env` file.');
    const push = say('Envie esta pasta para um repositório do GitHub. O `.env` fica de fora de propósito.', 'Push this folder to a GitHub repository. `.env` stays out on purpose.');
    if (host === 'pc') {
      files.push(
        // "call" é obrigatório: sem ele o Windows encerra o .bat logo depois do npm
        ['start.bat', '@echo off\r\ncd /d "%~dp0"\r\ncall npm install\r\nif errorlevel 1 goto end\r\nnode index.js\r\n:end\r\npause\r\n'],
        ['start.sh', '#!/bin/sh\ncd "$(dirname "$0")" && npm install && node index.js\n'],
      );
    } else if (host === 'discloud') {
      files.push(['discloud.config', `NAME=${oneLine(project.bot.name) || 'Bot'}\nTYPE=bot\nMAIN=index.js\nRAM=${draws ? 200 : 100}\nVERSION=recommended\nAUTORESTART=true\n`]);
      guide('Discloud', [say('Entre em https://discloud.com e envie este ZIP sem extrair.', 'Open https://discloud.com and upload this ZIP without extracting it.'), ...keep('Para atualizar o bot, use a opção de commit. Ela mantém os arquivos que não estão no ZIP, como o `data.json`, onde ficam avisos, níveis, moedas e sorteios.', 'To update the bot, use the commit option. It keeps files that are not in the ZIP, such as `data.json`, which stores warnings, levels, coins and giveaways.')]);
    } else if (host === 'railway') {
      files.push(['railway.json', JSON.stringify({ deploy: { startCommand: 'node index.js', restartPolicyType: 'ON_FAILURE' } }, null, 2)]);
      guide('Railway', [push, say('Crie um projeto em https://railway.app a partir desse repositório.', 'Create a project at https://railway.app from that repository.'), secret, ...keep('Adicione um Volume ao serviço, em `/data`. O bot passa a guardar ali avisos, níveis, moedas e sorteios. Sem ele, esses dados podem se perder quando você atualizar o bot.', 'Add a Volume to the service, at `/data`. The bot will keep warnings, levels, coins and giveaways there. Without it, that data can be lost when you update the bot.')]);
    } else if (host === 'render') {
      files.push(['render.yaml', `services:\n  - type: worker\n    name: ${id}\n    runtime: node\n    buildCommand: npm install\n    startCommand: node index.js\n    envVars:\n      - key: TOKEN\n        sync: false\n`]);
      guide('Render', [push, say('Crie um Background Worker em https://render.com com esse repositório.', 'Create a Background Worker at https://render.com with that repository.'), secret, ...keep('O Render apaga os arquivos a cada reinício. Para não perder avisos, níveis, moedas e sorteios, adicione um Disk em `/var/data` (é pago) e crie a variável `DATA_DIR` com o valor `/var/data`.', 'Render erases files on every restart. To keep warnings, levels, coins and giveaways, add a Disk at `/var/data` (paid) and create the `DATA_DIR` variable with the value `/var/data`.')]);
    } else {
      guide('DigitalOcean', [say('Crie um Droplet com Ubuntu e instale o Node.js 20.', 'Create an Ubuntu Droplet and install Node.js 20.'), say('Copie esta pasta para o servidor, com o arquivo `.env`.', 'Copy this folder to the server, including `.env`.'), say('Dentro da pasta, rode `npm install` e depois `node index.js`.', 'Inside the folder, run `npm install` and then `node index.js`.')]);
    }
    return files;
  }

  // ZIP sem compressão, feito no próprio navegador
  const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc32 = bytes => { let c = 0xFFFFFFFF; for (const b of bytes) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function makeZip(files, now = new Date()) {
    const enc = new TextEncoder();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const pack = parts => { const out = new Uint8Array(parts.reduce((n, [size]) => n + size, 0)); const view = new DataView(out.buffer); let at = 0; for (const [size, value] of parts) { if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true); at += size; } return out; };
    const body = [], central = [];
    let offset = 0;
    for (const [name, content] of files) {
      const n = enc.encode(name), data = typeof content === 'string' ? enc.encode(content) : content, crc = crc32(data);
      const common = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, crc], [4, data.length], [4, data.length], [2, n.length], [2, 0]];
      const head = pack([[4, 0x04034b50], ...common]);
      body.push(head, n, data);
      central.push(pack([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), n);
      offset += head.length + n.length + data.length;
    }
    const size = central.reduce((sum, p) => sum + p.length, 0);
    const parts = [...body, ...central, pack([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]])];
    const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }

  return { cleanCommand, unknownWords, EXAMPLES, exampleCommand, OPTION_KINDS, BUTTON_KINDS, MAX, TEMPLATES, fromTemplate, hasWork, unfinishedCommands, packProject, unpackProject, SYSTEMS, PREFIXES, STATUS_TYPES, PERMISSIONS, HOSTS, pick, newProject, readProject, cleanCommandName, isUrl, isEmoji, usesBanner, keepsData, activeSystems, systemCommands, commandProblem, findProblems, invitePermissions, inviteUrl, neededIntents, slug, botConfig, botFiles, makeZip };
})();
if (typeof module !== 'undefined') module.exports = OrbbisCore;
