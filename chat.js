// Chat de teste da página inicial e do editor. Segue as mesmas regras de bot-runtime.js, sem ligar o bot.
const Chat = (() => {
  const { t, esc, message, systemDemo, levelUpArt, rankArt, shopMessage, num, coins } = Site;
  const C = OrbbisCore;
  const WHO = 'rafa'; // membro de mentira que recebe as punições
  const name = system => C.pick(C.SYSTEMS[system].name, Site.lang);
  const tip = html => `<p class="tip">${html}</p>`;

  function replyOf(c) {
    if (!c.embed_title && !c.embed_footer && !c.image_url) return { text: c.content || '…' };
    return { embed: { title: c.embed_title, desc: c.content, color: c.embed_color, footer: c.embed_footer, [c.img_pos === 'thumbnail' ? 'thumb' : 'image']: c.image_url } };
  }
  function breaksRules(cfg, typed) {
    const letter = '[\\p{L}\\p{N}]';
    const words = cfg.automod_words.normalize('NFC').split(',').map(w => w.trim()).filter(w => /[^*\s]/.test(w)).map(w => {
      const core = w.replace(/^\*+|\*+$/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`${w.startsWith('*') ? '' : `(?<!${letter})`}${core}${w.endsWith('*') ? '' : `(?!${letter})`}`, 'iu');
    });
    return words.some(w => w.test(typed.normalize('NFC'))) || (cfg.automod_anti_invite && /discord(?:app)?\.com\/invite\/|discord\.gg\//.test(typed));
  }
  const LEAVES = ['kick', 'ban'];
  // Diz o que acontece com este número de avisos. Quem é expulso ou banido recomeça do zero
  function afterWarning({ mod_steps }, state, who) {
    const steps = mod_steps.map(x => ({ count: Number(x.count), action: x.action })).filter(x => x.count).sort((a, b) => a.count - b.count);
    const count = state[who];
    const name = action => C.pick(C.SYSTEMS.moderation.fields.find(f => f.id === 'mod_steps').cols[1][2][action], Site.lang).toLowerCase();
    const step = steps.find(s => s.count === count) || (steps.length && count > steps.at(-1).count ? steps.at(-1) : null);
    if (step && LEAVES.includes(step.action)) state[who] = 0;
    if (step) return t(`Punição automática: ${name(step.action)}.`, `Automatic punishment: ${name(step.action)}.`);
    const next = steps.find(s => s.count > count);
    return next ? t(`Com ${next.count} avisos: ${name(next.action)}.`, `At ${next.count} warnings: ${name(next.action)}.`) : '';
  }
  // Mesma conta de bot-runtime.js
  const xpFor = level => 5 * level * level + 50 * level + 100;
  function progress(total) {
    let level = 0, xp = total;
    while (xp >= xpFor(level)) xp -= xpFor(level++);
    return { level, xp, need: xpFor(level) };
  }
  function gainXp(cfg, state) {
    if (!cfg.levels_xp) return '';
    const before = progress(state.xp).level;
    state.xp += cfg.levels_xp;
    const now = progress(state.xp);
    const won = cfg.levels_rewards.filter(x => x.role.trim() && Number(x.level) > before && Number(x.level) <= now.level).map(x => `<b>${esc(x.role)}</b>`);
    return { up: now.level > before && cfg.levels_where !== 'off' ? { text: cfg.levels_msg.replaceAll('{level}', now.level), art: levelUpArt(cfg, now.level, state.look) } : null, tip: t(`+${num(cfg.levels_xp)} XP: ${num(now.xp)} de ${num(now.need)} para o nível ${now.level + 1}.`, `+${num(cfg.levels_xp)} XP: ${num(now.xp)} of ${num(now.need)} to level ${now.level + 1}.`) + (won.length ? t(` Lia ganhou o cargo ${won.join(', ')}.`, ` Lia got the ${won.join(', ')} role.`) : '') };
  }
  // Resposta de cada comando dos sistemas
  function systemReply(command, project, state) {
    const { bot, systemsConfig: cfg } = project;
    const used = `/${command}`;
    const card = embed => message(bot, { used, embed });
    const reason = `${t('Motivo', 'Reason')}: spam`;
    const punished = verb => card({ desc: `**${WHO}** ${t('foi', 'was')} ${verb}.\n${reason}` });
    switch (command) {
      case 'ping': return message(bot, { used, text: 'Pong! 42ms' });
      case 'serverinfo': return systemDemo('info', cfg.info, bot);
      case 'userinfo': return card({ title: 'Lia', desc: `**ID:** 123456789012345678\n**${t('Conta criada em', 'Account created')}:** ${t('3 de março de 2021', 'March 3, 2021')}` });
      case 'avatar': return card({ title: 'Lia', desc: t('(a foto da pessoa aparece aqui)', '(the member’s picture shows here)') });
      case 'rank': {
        const { level, xp, need } = progress(state.xp);
        if (cfg.levels.levels_banner) return message(bot, { used, art: rankArt(cfg.levels, { level, xp, need }, t('3º lugar', '#3'), state.look) });
        const filled = Math.floor(xp / need * 12);
        return card({ title: 'Lia', desc: `**${t('Nível', 'Level')} ${level}**\n${'▰'.repeat(filled)}${'▱'.repeat(12 - filled)}\n${num(xp)} / ${num(need)} XP` });
      }
      // No Discord a pessoa escolhe em uma lista. Aqui cada /banner mostra o próximo fundo
      case 'banner': {
        const looks = [['waves', '#0b8fc7'], ['dots', '#1f9d55'], ['orbits', '#e0408f'], ['plain', '#f0b232'], ...cfg.levels.levels_banner_list.filter(x => x.name.trim() && C.isUrl(x.image)).map(x => ['', cfg.levels.levels_banner_color, x.image])];
        const [style, color, image = ''] = looks[state.pick = ((state.pick ?? -1) + 1) % looks.length];
        state.look = { style, color, image };
        return message(bot, { used, text: t('Banner salvo. É assim que ele aparece no /rank.', 'Banner saved. This is how it looks in /rank.'), art: rankArt(cfg.levels, progress(state.xp), t('3º lugar', '#3'), state.look) }) + tip(t('No Discord, cada pessoa escolhe o fundo e a cor em uma lista. Use <b>/banner</b> de novo para ver outro.', 'On Discord, each person picks the background and color from a list. Use <b>/banner</b> again to see another one.'));
      }
      case 'leaderboard': return card({ title: t('Ranking de níveis', 'Level leaderboard'), desc: [[WHO, 1240], ['bia', 610], ['Lia', state.xp]].filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(([who, xp], n) => `**${n + 1}.** ${who}: ${t('nível', 'level')} ${progress(xp).level}, ${num(xp)} XP`).join('\n') });
      case 'setlevel': state.xp = [0, 1, 2, 3, 4].reduce((sum, n) => sum + xpFor(n), 0); return message(bot, { used, text: t('**Lia** agora está no nível 5.', '**Lia** is now level 5.') });
      case 'balance': return card({ title: 'Lia', desc: coins(cfg.economy, state.coins ?? cfg.economy.economy_start) });
      case 'daily': {
        if (state.daily) return message(bot, { used, text: t('Você já pegou o prêmio de hoje. Volte em 24 horas.', 'You already claimed today’s reward. Come back in 24 hours.') });
        state.daily = true;
        return card({ title: t('Prêmio do dia', 'Daily reward'), desc: `+ ${coins(cfg.economy, cfg.economy.economy_daily)}\n${earn(cfg.economy, state, cfg.economy.economy_daily)}` });
      }
      case 'work': return card({ desc: `${t('Você entregou pizzas pela cidade.', 'You delivered pizzas around town.')}\n+ ${coins(cfg.economy, cfg.economy.economy_work)}\n${earn(cfg.economy, state, cfg.economy.economy_work)}` });
      case 'pay': case 'bet': {
        const have = state.coins ?? cfg.economy.economy_start;
        const amount = Math.min(50, command === 'bet' && cfg.economy.economy_bet_max ? cfg.economy.economy_bet_max : 50);
        if (have < amount) return message(bot, { used, text: t(`Você não tem moedas suficientes. Seu saldo: ${coins(cfg.economy, have)}`, `You do not have enough. Your balance: ${coins(cfg.economy, have)}`) });
        if (command === 'pay') { earn(cfg.economy, state, -amount); return message(bot, { used, text: t(`{user} enviou ${coins(cfg.economy, amount)} para **${WHO}**.`, `{user} sent ${coins(cfg.economy, amount)} to **${WHO}**.`) }); }
        const won = Math.random() < .5;
        return card({ title: won ? t('Você ganhou!', 'You won!') : t('Não foi dessa vez.', 'Not this time.'), desc: `${won ? '+' : '-'} ${coins(cfg.economy, amount)}\n${earn(cfg.economy, state, won ? amount : -amount)}` });
      }
      case 'shop': return message(bot, shopMessage(cfg.economy));
      case 'richest': return card({ title: t('Mais ricos do servidor', 'Richest members'), desc: [[WHO, 4200], ['bia', 900], ['Lia', state.coins ?? cfg.economy.economy_start]].sort((a, b) => b[1] - a[1]).map(([who, n], i) => `**${i + 1}.** ${who}: ${coins(cfg.economy, n)}`).join('\n') });
      case 'coins': earn(cfg.economy, state, 1000); return message(bot, { used, text: t(`Saldo de **Lia**: ${coins(cfg.economy, state.coins)}`, `**Lia** balance: ${coins(cfg.economy, state.coins)}`) });
      case 'poll': return systemDemo('polls', cfg.polls, bot);
      case 'giveaway': return systemDemo('giveaway', cfg.giveaway, bot);
      case 'tickets': case 'roles': case 'verify': return systemDemo(command, cfg[command], bot);
      case 'ban': return punished(t('banido', 'banned'));
      case 'kick': return punished(t('expulso', 'kicked'));
      case 'mute': return punished(t('silenciado por 10 min', 'muted for 10 min'));
      case 'warn': {
        const count = ++state.warns;
        return card({ title: t('Aviso registrado', 'Warning issued'), desc: `**${WHO}** (${t(count === 1 ? '1 aviso' : `${count} avisos`, count === 1 ? '1 warning' : `${count} warnings`)})\n${reason}\n${afterWarning(cfg.moderation, state, 'warns')}` });
      }
      case 'warnings': return card({ title: t(`Avisos de ${WHO}`, `Warnings for ${WHO}`), desc: Array.from({ length: state.warns }, (_, i) => `${i + 1}. spam (Lia)`).join('\n') || t('Nenhum aviso.', 'No warnings.') });
      case 'clearwarn': state.warns = 0; return message(bot, { used, text: t(`Avisos de **${WHO}** apagados.`, `Cleared all warnings for **${WHO}**.`) });
      case 'purge': return message(bot, { used, text: t('10 mensagens apagadas. O Discord não deixa apagar as que têm mais de 14 dias.', '10 messages deleted. Discord does not allow deleting ones older than 14 days.') });
      default: return '';
    }
  }
  function countWarning(state) {
    const n = ++state.mine;
    return t(`Lia tem ${n} ${n === 1 ? 'aviso' : 'avisos'}.`, `Lia has ${n} ${n === 1 ? 'warning' : 'warnings'}.`);
  }
  function earn(cfg, state, n) {
    state.coins = Math.max((state.coins ?? cfg.economy_start) + n, 0);
    return `${t('Saldo', 'Balance')}: ${num(state.coins)}`;
  }
  function answer(project, raw, state) {
    const { bot, systems, systemsConfig: cfg } = project;
    const text = raw.trim();
    const typed = text.toLowerCase();
    const first = typed.split(/\s+/)[0];
    const person = message(bot, { person: true, text });
    const own = project.commands.find(c => c.name && first === (c.prefix + c.name).toLowerCase());
    if (own?.prefix === '/') return message(bot, { used: first, ...replyOf(own) });
    const available = C.systemCommands(project);
    const slash = first.startsWith('/') ? first.slice(1) : '';
    if (available.includes(slash)) return systemReply(slash, project, state);
    if (systems.automod && breaksRules(cfg.automod, typed)) {
      const after = { timeout: t('Lia ficaria 5 minutos sem poder escrever.', 'Lia would be timed out for 5 minutes.'), kick: t('Lia seria expulsa do servidor.', 'Lia would be kicked.'), ban: t('Lia seria banida do servidor.', 'Lia would be banned.') }[cfg.automod.automod_action];
      const strike = cfg.automod.automod_action === 'strike' && systems.moderation ? countWarning(state) + ' ' + afterWarning(cfg.moderation, state, 'mine') : '';
      return message(bot, { person: true, gone: true, text }) + (cfg.automod.automod_warn_msg ? message(bot, { text: cfg.automod.automod_warn_msg }) : '') + (after || strike ? tip(after || strike) : '');
    }
    const xp = systems.levels && !slash ? gainXp(cfg.levels, state) : '';
    const level = xp ? (xp.up && (xp.up.text || xp.up.art) ? message(bot, xp.up) : '') + tip(xp.tip) : '';
    if (own) return person + level + message(bot, replyOf(own));
    const off = Object.keys(C.SYSTEMS).find(id => C.SYSTEMS[id].commands.includes(slash));
    if (off) return person + tip(systems[off] ? t(`<b>/${slash}</b> está desligado nas opções de ${name(off)}.`, `<b>/${slash}</b> is turned off in the ${name(off)} options.`) : t(`<b>/${slash}</b> é do sistema ${name(off)}, que está desligado.`, `<b>/${slash}</b> belongs to ${name(off)}, which is off.`));
    if (level) return person + level;
    const [idea] = suggestions(project);
    return person + tip(idea ? t(`O bot só responde a comandos. Tente <b>${esc(idea)}</b>.`, `The bot only answers commands. Try <b>${esc(idea)}</b>.`) : t('Este bot ainda não tem comandos.', 'This bot has no commands yet.'));
  }
  function suggestions(project) {
    const available = C.systemCommands(project);
    return [
      ...project.commands.filter(c => c.name).slice(-3).map(c => c.prefix + c.name),
      ...['tickets', 'roles', 'verify', 'rank', 'banner', 'daily', 'shop', 'giveaway', 'poll', 'warn', 'ping', 'serverinfo'].filter(c => available.includes(c)).map(c => `/${c}`),
      ...(project.systems.automod && project.systemsConfig.automod.automod_anti_invite ? [`discord.gg/${t('outro-servidor', 'another-server')}`] : []),
    ].slice(0, 7);
  }

  // box precisa ter .log, .tryit e .say. project() devolve o bot do momento; base() é a conversa que já começa na tela
  function create({ box, project, base = () => '', chips = suggestions, onDraw = () => {} }) {
    const [log, tries, form] = ['.log', '.tryit', '.say'].map(s => box.querySelector(s));
    const input = form.querySelector('input');
    let talk = [];
    const fresh = () => ({ warns: 0, mine: 0, xp: 0, coins: null, daily: false, ticket: false, roles: new Set(), verified: false });
    let state = fresh();
    function refresh() {
      tries.innerHTML = chips(project()).map(x => `<button type="button" data-say="${esc(x)}">${esc(x)}</button>`).join('');
      input.setAttribute('aria-label', t('Mensagem para testar o bot', 'Message to test the bot'));
      form.querySelector('button').setAttribute('aria-label', t('Enviar', 'Send'));
    }
    function draw() {
      refresh();
      const html = base() + talk.join('');
      log.innerHTML = html.replace(/<span class="(dbtn|react)"([^>]*)>(.*?)<\/span>/g, '<button type="button" class="$1"$2>$3</button>') || tip(t('Escreva um comando e veja o que o bot responde.', 'Type a command and see what the bot replies.'));
      log.scrollTop = log.scrollHeight;
      onDraw(state);
    }
    function add(html) { talk = [...talk, html].slice(-12); draw(); }
    const send = raw => { if (raw.trim()) add(answer(project(), raw, state)); };
    form.onsubmit = e => { e.preventDefault(); send(input.value); input.value = ''; };
    tries.onclick = e => { const b = e.target.closest('[data-say]'); if (b) send(b.dataset.say); };
    // Só quem clicou vê estas respostas, como no Discord
    const only = text => add(message(project().bot, { text }) + tip(t('Só quem clicou vê esta resposta.', 'Only the person who clicked sees this.')));
    function pressRole(n) {
      const { roles_list: list, roles_single: single } = project().systemsConfig.roles;
      const role = list[n]?.role.trim();
      if (!role) return only(t('Este cargo não está mais disponível.', 'This role is no longer available.'));
      if (state.roles.delete(role)) return only(t(`Cargo **${role}** retirado.`, `Role **${role}** removed.`));
      if (single) state.roles.clear();
      state.roles.add(role);
      only(t(`Cargo **${role}** adicionado.`, `Role **${role}** added.`));
    }
    function pressShop(press) {
      const cfg = project().systemsConfig.economy;
      const [step, n] = press.split(':');
      const role = cfg.economy_shop[n]?.role.trim();
      const price = Number(cfg.economy_shop[n]?.price);
      const have = state.coins ?? cfg.economy_start;
      if (!role || !price) return only(t('Este item não está mais à venda.', 'This item is no longer for sale.'));
      if (state.roles.has(role)) return only(t('Você já tem esse cargo.', 'You already have this role.'));
      if (have < price) return only(t(`Você não tem moedas suficientes. Seu saldo: ${coins(cfg, have)}`, `You do not have enough. Your balance: ${coins(cfg, have)}`));
      if (step === 'buy') return add(message(project().bot, { text: t(`Comprar **${role}** por ${coins(cfg, price)}?`, `Buy **${role}** for ${coins(cfg, price)}?`), buttons: [{ id: `buyok:${n}`, text: t('Comprar', 'Buy') }] }));
      earn(cfg, state, -price);
      state.roles.add(role);
      only(t(`Pronto, **${role}** é seu! Saldo: ${num(state.coins)}`, `Done, **${role}** is yours! Balance: ${num(state.coins)}`));
    }
    function pressVerify(answer) {
      const cfg = project().systemsConfig.verify;
      if (state.verified) return only(t('Você já está verificado.', 'You are already verified.'));
      if (cfg.verify_question && !answer) return add(tip(t('No Discord abre uma janelinha: <b>Quanto é 4 + 7?</b>', 'Discord opens a small window: <b>What is 4 + 7?</b>')) + `<div class="topics">${[9, 11, 12].map(n => `<button type="button" data-answer="${n}">${n}</button>`).join('')}</div>`);
      if (answer && answer !== '11') return only(t('A conta não bateu. Clique no botão e tente de novo.', 'That is not the right answer. Click the button and try again.'));
      state.verified = true;
      only(t('Pronto, você foi verificado!', 'All set, you are verified!'));
    }
    log.onclick = e => {
      const { bot, systemsConfig: { tickets } } = project();
      const press = e.target.closest('[data-press]')?.dataset.press || '';
      const answer = e.target.closest('[data-answer]')?.dataset.answer;
      if (press.startsWith('role:')) return pressRole(press.slice(5));
      if (press.startsWith('buy')) return pressShop(press);
      if (press === 'verify' || answer) return pressVerify(answer);
      const topic = e.target.closest('[data-topic]');
      const vote = e.target.closest('.react');
      if (topic) {
        state.ticket = true;
        add(message(bot, { text: t(`Ticket criado: **#ticket-0001**\nAssunto: ${topic.textContent}`, `Ticket created: **#ticket-0001**\nTopic: ${topic.textContent}`) }));
      } else if (vote) {
        const on = vote.classList.toggle('mine');
        vote.textContent = vote.textContent.replace(/\d+$/, n => Number(n) + (on ? 1 : -1));
      } else if (e.target.closest('.dbtn')) {
        add(state.ticket ? message(bot, { text: t('Você já tem um ticket aberto: **#ticket-0001**', 'You already have an open ticket: **#ticket-0001**') })
          : message(bot, { text: t('Sobre o que é o seu pedido?', 'What is your request about?') }) + `<div class="topics">${tickets.tickets_categories.filter(c => c.name.trim()).map(c => `<button type="button" data-topic>${esc(`${c.emoji} ${c.name}`)}</button>`).join('')}</div>`);
      }
    };
    return { draw, refresh, reset() { talk = []; state = fresh(); } };
  }
  return { create, answer, suggestions };
})();
if (typeof module === 'object') module.exports = Chat;
