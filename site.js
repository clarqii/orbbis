// Idioma, tema, logo e a prévia do Discord. Carregado no <head> para a página já abrir no idioma e tema certos.
const Site = (() => {
  const root = document.documentElement;
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* navegação privada */ } } };
  const listeners = [];
  let lang = store.get('orbbis-lang') || ((navigator.language || 'pt').toLowerCase().startsWith('pt') ? 'pt' : 'en');
  if (lang !== 'en') lang = 'pt';
  root.lang = lang === 'pt' ? 'pt-BR' : 'en';
  const savedTheme = store.get('orbbis-theme');
  if (savedTheme === 'dark' || savedTheme === 'light') root.dataset.theme = savedTheme;

  const t = (pt, en) => (lang === 'pt' ? pt : en);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Desenho de icons.js. A cor vem do texto em volta
  const icon = (id, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 ${ICONS[id][0]} ${ICONS[id][0]}" aria-hidden="true">${ICONS[id][1]}</svg>`;

  // A marca original do Orbbis: um núcleo e duas órbitas
  const LOGO = '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="14" cy="14" r="3" fill="currentColor" stroke="none"/><ellipse cx="14" cy="14" rx="12" ry="5" stroke-width="1.300" stroke-dasharray="3 2"/><ellipse cx="14" cy="14" rx="6" ry="12" stroke-width="1" stroke-dasharray="2 3" opacity=".7"/><circle cx="26" cy="14" r="1.800" fill="currentColor" stroke="none"/><circle cx="14" cy="2" r="1.500" fill="currentColor" stroke="none"/></svg>';

  function applyLang() {
    root.lang = lang === 'pt' ? 'pt-BR' : 'en';
    for (const el of document.querySelectorAll('[data-en]')) {
      el.dataset.pt ??= el.innerHTML;
      el.innerHTML = lang === 'pt' ? el.dataset.pt : el.dataset.en;
    }
    for (const el of document.querySelectorAll('[data-en-label]')) {
      el.dataset.ptLabel ??= el.getAttribute('aria-label');
      el.setAttribute('aria-label', lang === 'pt' ? el.dataset.ptLabel : el.dataset.enLabel);
    }
    const title = document.querySelector('title');
    title.dataset.pt ??= title.textContent;
    if (title.dataset.titleEn) document.title = lang === 'pt' ? title.dataset.pt : title.dataset.titleEn;
    const button = document.getElementById('lang');
    if (button) { button.textContent = lang === 'pt' ? 'EN' : 'PT'; button.setAttribute('aria-label', t('Switch to English', 'Mudar para português')); }
  }
  function setLang(next) {
    const before = lang;
    lang = next;
    store.set('orbbis-lang', lang);
    applyLang();
    listeners.forEach(fn => fn(lang, before));
  }
  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);

  // O tema novo se abre em círculo a partir do botão, onde o navegador permite
  function switchTheme(e) {
    const change = () => { root.dataset.theme = isDark() ? 'light' : 'dark'; store.set('orbbis-theme', root.dataset.theme); };
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
    const r = e.currentTarget.getBoundingClientRect();
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    root.classList.add('wipe');
    const move = document.startViewTransition(change);
    move.ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px at ${x}px ${y}px)`] }, { duration: 750, easing: 'cubic-bezier(.7, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
    move.finished.finally(() => root.classList.remove('wipe'));
  }

  document.addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('[data-i]')) el.outerHTML = icon(el.dataset.i, el.className);
    for (const el of document.querySelectorAll('.logo')) el.innerHTML = `${LOGO}<span${el.classList.contains('short') ? ' class="hide-s"' : ''}>Orbb<i>i</i>s</span>`;
    for (const el of document.querySelectorAll('.switches')) {
      el.innerHTML = '<button id="lang" type="button"></button><button id="theme" type="button" data-en-label="Switch light or dark theme" aria-label="Trocar entre tema claro e escuro">' + icon('moon', 'is-light') + icon('sun', 'is-dark') + '</button>';
      el.querySelector('#lang').onclick = () => setLang(lang === 'pt' ? 'en' : 'pt');
      el.querySelector('#theme').onclick = switchTheme;
    }
    applyLang();
  });

  // ── Prévia do Discord ──
  const sample = () => ({ user: 'Lia', server: t('Clube do Jogo', 'Game Club'), count: '128' });
  function format(raw) {
    const s = sample();
    return esc(raw)
      .replace(/```(?:\w*\n)?([\s\S]+?)```/g, '<code>$1</code>').replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>').replace(/__([\s\S]+?)__/g, '<u>$1</u>').replace(/\*([^*\n]+)\*/g, '<i>$1</i>')
      .replace(/~~([\s\S]+?)~~/g, '<s>$1</s>').replace(/\|\|([\s\S]+?)\|\|/g, '<span class="mention">$1</span>')
      .replace(/^&gt; (.*)$/gm, '<blockquote>$1</blockquote>')
      .replace(/\{@([\p{L}\p{N}_.-]+)\}/gu, '<span class="mention">@$1</span>').replace(/\{user\}/g, `<span class="mention">@${s.user}</span>`).replace(/\{username\}/g, s.user)
      .replace(/\{server\}/g, s.server).replace(/\{membercount\}/g, s.count);
  }
  // O mesmo desenho que o bot faz (banner.js), com uma pessoa de exemplo
  let artist, drawn = 0;
  function bannerArt(id, cfg, extra = {}) {
    if (!cfg[`${id}_banner`]) return '';
    artist ??= orbbisBanner();
    const s = sample();
    const option = key => cfg[`${id}_banner_${key}`];
    const write = text => String(text || '').replace(/\{user(name)?\}/g, s.user).replace(/\{server\}/g, s.server).replace(/\{membercount\}/g, s.count);
    const look = { style: option('style'), color: option('color'), image: option('image'), ...extra.look };
    return artist.svg({ id: `-${++drawn}`, style: look.style, color: look.color, background: OrbbisCore.isUrl(look.image) ? look.image : '', name: s.user, top: write(extra.top ?? option('top')), bottom: write(extra.bottom ?? option('bottom')), bar: extra.bar });
  }
  function embedHtml({ title, desc, color, image, thumb, footer, art }) {
    const url = u => (OrbbisCore.isUrl(u) ? esc(u) : '');
    return `<div class="emb" style="--c:${/^#[0-9a-f]{6}$/i.test(color) ? color : '#7c3aed'}">${url(thumb) ? `<div><img class="thumb" src="${url(thumb)}" alt="">` : '<div>'}${title ? `<b class="t">${format(title)}</b>` : ''}${desc ? `<div class="txt">${format(desc)}</div>` : ''}</div>${art ? `<div class="art">${art}</div>` : url(image) ? `<img class="full" src="${url(image)}" alt="">` : ''}${footer ? `<small>${esc(footer)}</small>` : ''}</div>`;
  }
  // bot: { name, avatar } | m: { person, text, gone, used, embed, buttons, reacts, only }
  function message(bot, m) {
    const s = sample();
    const avatar = m.person ? `<span class="av person">${s.user[0]}</span>` : `<span class="av">${bot.avatar ? `<img src="${esc(bot.avatar)}" alt="">` : icon('robot')}</span>`;
    return `<div class="msg">${avatar}<div>${m.used ? `<div class="used">${s.user} ${t('usou', 'used')} <b>${esc(m.used)}</b></div>` : ''}<div class="who">${m.person ? s.user : `${esc(bot.name || t('Meu bot', 'My bot'))} <i>APP</i>`} <time>21:04</time></div>${m.text ? `<div class="txt${m.gone ? ' gone' : ''}">${format(m.text)}</div>` : ''}${m.embed ? embedHtml(m.embed) : ''}${m.art ? `<div class="art">${m.art}</div>` : ''}${(m.buttons || []).map(b => `<span class="dbtn" data-press="${esc(b.id)}">${esc(b.text)}</span>`).join('')}${(m.reacts || []).map(r => `<span class="react">${esc(r)}</span>`).join('')}${m.only ? `<div class="only">${t('Só você pode ver esta mensagem', 'Only you can see this message')}</div>` : ''}</div></div>`;
  }

  // Resposta de um comando criado no editor. values traz o que a pessoa preencheu; o resto usa um exemplo
  const SAMPLES = { user: () => 'rafa', text: () => t('texto de exemplo', 'sample text'), number: () => '7' };
  function commandReply(c, values = {}, n = 0) {
    const all = [c.content, ...c.replies].filter(x => x.trim());
    const put = (text, plain) => String(text || '').replace(/\{([\p{L}\p{N}_-]{1,32})\}/gu, (all, key) => {
      const low = key.toLowerCase();
      const o = c.options.find(x => x.name === low);
      if (!o) return plain && low === 'user' ? '{username}' : ['user', 'username', 'server', 'membercount'].includes(low) ? `{${low}}` : all;
      const v = values[low] ?? SAMPLES[o.kind]();
      return o.kind === 'user' && !plain ? `{@${v}}` : v;
    });
    const text = put(all[n % all.length]);
    const buttons = c.buttons.filter(b => b.label.trim() || b.emoji.trim()).map(b => ({ id: b.kind === 'link' ? `open:${b.value}` : `give:${b.value}`, text: `${b.emoji} ${b.label}${b.kind === 'link' ? ' ↗' : ''}`.trim() }));
    const reply = { buttons, only: c.hidden && c.prefix === '/' };
    if (!c.embed_title && !c.embed_footer && !c.image_url) return { ...reply, text: text || '…' };
    return { ...reply, embed: { title: put(c.embed_title, true), desc: text, color: c.embed_color, footer: put(c.embed_footer, true), [c.img_pos === 'thumbnail' ? 'thumb' : 'image']: c.image_url } };
  }

  const num = n => n.toLocaleString(t('pt-BR', 'en-US'));
  const coins = (cfg, n) => `${cfg.economy_emoji} **${num(n)}** ${cfg.economy_name}`.trim();
  function shopMessage(cfg) {
    const items = cfg.economy_shop.map((x, i) => ({ ...x, i })).filter(x => x.role.trim() && Number(x.price));
    if (!items.length) return { used: '/shop', text: t('A loja está vazia.', 'The shop is empty.') };
    return { used: '/shop', embed: { title: t('Loja', 'Shop'), image: cfg.economy_image, desc: `${items.map(x => `${x.emoji} **${x.role}**: ${num(Number(x.price))} ${cfg.economy_name}`.trim()).join('\n')}\n\n${t('Clique para comprar.', 'Click to buy.')}` }, buttons: items.map(x => ({ id: `buy:${x.i}`, text: `${x.emoji} ${x.role}`.trim() })) };
  }

  const levelUpArt = (cfg, level, look) => bannerArt('levels', cfg, { look, top: t('Subiu de nível', 'Level up'), bottom: `${t('Nível', 'Level')} ${level}` });
  const rankArt = (cfg, { level, xp, need }, place, look) => bannerArt('levels', cfg, { look, top: place, bottom: `${t('Nível', 'Level')} ${level}, ${num(xp)} / ${num(need)} XP`, bar: xp / need });

  function systemDemo(id, cfg, bot) {
    const s = sample();
    const show = (...list) => list.map(m => message(bot, m)).join('');
    switch (id) {
      case 'welcome': case 'goodbye': {
        const get = k => cfg[`${id}_${k}`];
        const art = bannerArt(id, cfg);
        if (get('embed')) return show({ embed: { title: get('embed_title'), desc: get('msg'), color: get('embed_color'), image: get('image'), art } });
        return show({ text: get('msg'), art, embed: !art && OrbbisCore.isUrl(get('image')) ? { image: get('image') } : null });
      }
      case 'automod': return show({ person: true, gone: true, text: t('entra aí: discord.gg/outro-servidor', 'join us: discord.gg/another-server') }, { text: cfg.automod_warn_msg });
      case 'moderation': return show({ used: '/mute', embed: { desc: t('**rafa** foi silenciado por 10 min.\nMotivo: spam', '**rafa** was muted for 10 min.\nReason: spam') } });
      case 'logs': return show({ embed: { title: t('Mensagem editada', 'Message edited'), desc: t(`${s.user}, #geral\n**Antes:** jogo hoje às 8\n**Depois:** jogo hoje às 9`, `${s.user}, #general\n**Before:** game tonight at 8\n**After:** game tonight at 9`) } });
      case 'autorole': return show({ embed: { title: t('Cargo automático', 'Auto role'), desc: t(`{user} entrou e já recebeu o cargo **${cfg.autorole_role}**.`, `{user} joined and got the **${cfg.autorole_role}** role.`) } });
      case 'tickets': return show({ embed: { title: cfg.tickets_embed_title, desc: cfg.tickets_embed_desc, image: cfg.tickets_image }, buttons: [{ id: 'ticket', text: `${cfg.tickets_btn_emoji} ${cfg.tickets_btn_label}`.trim() }] });
      case 'roles': return show({ embed: { title: cfg.roles_title, desc: cfg.roles_desc, image: cfg.roles_image }, buttons: cfg.roles_list.map((x, i) => ({ id: `role:${i}`, text: `${x.emoji} ${x.name || x.role}`.trim(), on: x.role.trim() })).filter(b => b.on) });
      case 'verify': return show({ embed: { title: cfg.verify_title, desc: cfg.verify_desc, image: cfg.verify_image }, buttons: [{ id: 'verify', text: `${cfg.verify_btn_emoji} ${cfg.verify_btn_label}`.trim() }] });
      case 'levels': {
        const up = String(cfg.levels_msg).replaceAll('{level}', '5');
        if (cfg.levels_banner) return show({ text: up, art: levelUpArt(cfg, 5) }, { used: '/rank', art: rankArt(cfg, { level: 5, xp: 290, need: 475 }, t('3º lugar', '#3')) });
        return show({ text: up }, { used: '/rank', embed: { title: s.user, desc: t('**Nível 5**, 3º lugar\n▰▰▰▰▰▰▰▱▱▱▱▱\n290 / 475 XP', '**Level 5**, #3\n▰▰▰▰▰▰▰▱▱▱▱▱\n290 / 475 XP') } });
      }
      case 'economy': return show({ used: '/daily', embed: { title: t('Prêmio do dia', 'Daily reward'), desc: `+ ${coins(cfg, cfg.economy_daily + 2 * cfg.economy_streak)}\n${t(`Sequência de 3 dias${cfg.economy_streak ? `, com bônus de ${num(2 * cfg.economy_streak)}` : ''}.`, `3-day streak${cfg.economy_streak ? `, with a bonus of ${num(2 * cfg.economy_streak)}` : ''}.`)}` } }, shopMessage(cfg));
      case 'giveaway': return show({ used: '/giveaway start', embed: { title: t('Sorteio', 'Giveaway'), image: cfg.giveaway_image, desc: t(`**Prêmio:** Nitro de um mês\nReaja com ${cfg.giveaway_emoji} para participar\n**Termina:** em ${cfg.giveaway_duration} minutos`, `**Prize:** One month of Nitro\nReact with ${cfg.giveaway_emoji} to enter\n**Ends:** in ${cfg.giveaway_duration} minutes`) }, reacts: [`${cfg.giveaway_emoji} 24`] });
      case 'polls': return show({ used: '/poll', embed: { title: t('Noite de filme na sexta?', 'Movie night on Friday?') }, reacts: [`${cfg.polls_yes} 17`, `${cfg.polls_no} 4`] });
      default: return show({ used: '/serverinfo', embed: { title: s.server, desc: t(`**Membros:** ${s.count}\n**Canais:** 14\n**Cargos:** 6`, `**Members:** ${s.count}\n**Channels:** 14\n**Roles:** 6`) } });
    }
  }

  return { t, esc, icon, store, message, commandReply, systemDemo, levelUpArt, rankArt, shopMessage, num, coins, setLang, onLang: fn => listeners.push(fn), get lang() { return lang; } };
})();
