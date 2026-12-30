// Chat de teste da página inicial e do editor. Segue as mesmas regras de bot-runtime.js, sem ligar o bot.
const Chat = (() => {
  const { t, esc, message, systemDemo } = Site;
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
      case 'poll': return systemDemo('polls', cfg.polls, bot);
      case 'giveaway': return systemDemo('giveaway', cfg.giveaway, bot);
      case 'tickets': case 'roles': case 'verify': return systemDemo(command, cfg[command], bot);
      case 'ban': return punished(t('banido', 'banned'));
      case 'kick': return punished(t('expulso', 'kicked'));
      case 'mute': return punished(t('silenciado por 10 min', 'muted for 10 min'));
      case 'warn': {
        const limit = cfg.moderation.mod_warn_threshold;
        const count = ++state.warns;
        const out = limit > 0 && count >= limit;
        if (out) state.warns = 0;
        return card({ title: t('Aviso registrado', 'Warning issued'), desc: `**${WHO}** (${count}${limit > 0 ? `/${limit}` : ''})\n${reason}${out ? t('\nLimite atingido: membro expulso.', '\nLimit reached: member kicked.') : ''}` });
      }
      case 'warnings': return card({ title: t(`Avisos de ${WHO}`, `Warnings for ${WHO}`), desc: Array.from({ length: state.warns }, (_, i) => `${i + 1}. spam (Lia)`).join('\n') || t('Nenhum aviso.', 'No warnings.') });
      case 'clearwarn': state.warns = 0; return message(bot, { used, text: t(`Avisos de **${WHO}** apagados.`, `Cleared all warnings for **${WHO}**.`) });
      case 'purge': return message(bot, { used, text: t('10 mensagens apagadas. O Discord não deixa apagar as que têm mais de 14 dias.', '10 messages deleted. Discord does not allow deleting ones older than 14 days.') });
      default: return '';
    }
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
      return message(bot, { person: true, gone: true, text }) + (cfg.automod.automod_warn_msg ? message(bot, { text: cfg.automod.automod_warn_msg }) : '') + (after ? tip(after) : '');
    }
    if (own) return person + message(bot, replyOf(own));
    const off = Object.keys(C.SYSTEMS).find(id => C.SYSTEMS[id].commands.includes(slash));
    if (off) return person + tip(systems[off] ? t(`<b>/${slash}</b> está desligado nas opções de ${name(off)}.`, `<b>/${slash}</b> is turned off in the ${name(off)} options.`) : t(`<b>/${slash}</b> é do sistema ${name(off)}, que está desligado.`, `<b>/${slash}</b> belongs to ${name(off)}, which is off.`));
    const [idea] = suggestions(project);
    return person + tip(idea ? t(`O bot só responde a comandos. Tente <b>${esc(idea)}</b>.`, `The bot only answers commands. Try <b>${esc(idea)}</b>.`) : t('Este bot ainda não tem comandos.', 'This bot has no commands yet.'));
  }
  function suggestions(project) {
    const available = C.systemCommands(project);
    return [
      ...project.commands.filter(c => c.name).slice(-3).map(c => c.prefix + c.name),
      ...['tickets', 'roles', 'verify', 'giveaway', 'poll', 'warn', 'ping', 'serverinfo'].filter(c => available.includes(c)).map(c => `/${c}`),
      ...(project.systems.automod && project.systemsConfig.automod.automod_anti_invite ? [`discord.gg/${t('outro-servidor', 'another-server')}`] : []),
    ].slice(0, 7);
  }

  // box precisa ter .log, .tryit e .say. project() devolve o bot do momento; base() é a conversa que já começa na tela
  function create({ box, project, base = () => '', chips = suggestions, onDraw = () => {} }) {
    const [log, tries, form] = ['.log', '.tryit', '.say'].map(s => box.querySelector(s));
    const input = form.querySelector('input');
    let talk = [];
    const fresh = () => ({ warns: 0, ticket: false, roles: new Set(), verified: false });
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
