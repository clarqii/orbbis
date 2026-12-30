// Tela do editor. As regras do bot ficam em bot-core.js
{
  const C = OrbbisCore;
  const { t, esc, icon, store } = Site;
  const el = id => document.getElementById(id);
  const label = pair => C.pick(pair, Site.lang);
  const SAVE_KEY = 'orbbis-autosave';
  const STEPS = [['Token', 'Token'], ['Comandos', 'Commands'], ['Sistemas', 'Systems'], ['Baixar', 'Download'], ['Convidar', 'Invite']];
  const STEP_ICONS = ['token', 'command', 'systems', 'download', 'invite'];
  // Chave pública do ImgBB, usada só para enviar imagens. Fica visível no navegador por natureza.
  const IMGBB_KEY = 'd4eee98984784cbbadf32dd4faf1cd1d';

  let project = C.newProject(Site.lang);
  let token = ''; // só na memória: nunca vai para o salvamento automático nem para o arquivo de projeto
  let tokenState = null;
  let step = 1;
  let draft = null; // comando em edição: { index, data }
  let openSystem = null;
  let shownSystem = 'welcome';
  let justOn = null; // sistema que acabou de ser ligado: o ícone dele se mexe
  let host = 'pc';
  let downloaded = false;

  // ── Salvamento ──
  let saveTimer;
  function changed() {
    preview();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 400);
  }
  function save() {
    clearTimeout(saveTimer);
    store.set(SAVE_KEY, JSON.stringify({ ...project, savedAt: new Date().toISOString() }));
    el('save-state').textContent = t('Salvo neste navegador', 'Saved in this browser');
  }
  addEventListener('pagehide', () => { if (saveTimer) save(); });

  function notice(html) {
    el('notice').innerHTML = html ? `<span>${html}</span><button class="btn small quiet" type="button" data-act="notice-ok">${t('Entendi', 'Got it')}</button>` : '';
    el('notice').hidden = !html;
  }

  // ── Passos ──
  function drawSteps() {
    el('steps').innerHTML = STEPS.map((name, i) => `<li><button type="button" data-step="${i + 1}" class="${i + 1 < step ? 'done' : ''}" ${i + 1 === step ? 'aria-current="step"' : ''}>${icon(STEP_ICONS[i])}${label(name)}</button></li>`).join('');
    el('back').hidden = step === 1;
    el('next').hidden = step === STEPS.length;
    el('next').innerHTML = `<span>${[t('Ir para comandos', 'Go to commands'), t('Ir para sistemas', 'Go to systems'), t('Ir para o download', 'Go to download'), t('Ir para o convite', 'Go to the invite')][step - 1] || ''}</span>${icon('arrow')}`;
  }
  function go(n, focus = true) {
    if (step === 2 && n !== 2 && draft && !saveCommand()) return;
    step = n;
    for (let i = 1; i <= STEPS.length; i++) el(`s${i}`).hidden = i !== step;
    draw();
    if (focus) { scrollTo(0, 0); el(`s${step}`).querySelector('h1').focus({ preventScroll: true }); }
  }
  function draw() {
    drawSteps();
    tester.draw();
    [drawConnect, drawCommands, drawSystems, drawDownload, drawInvite][step - 1]();
    preview();
  }

  // ── 1. Conectar ──
  function drawConnect() {
    el('token').placeholder = t('Cole o token aqui', 'Paste the token here');
    el('show-token').innerHTML = icon('eye') + (el('token').type === 'password' ? t('Mostrar', 'Show') : t('Ocultar', 'Hide'));
    el('bot-name').value = project.bot.name;
    el('bot-name').placeholder = t('Meu bot', 'My bot');
    el('status-text').value = project.bot.statusText;
    el('status-text').placeholder = t('o servidor crescer', 'the server grow');
    el('status-type').innerHTML = Object.entries(C.STATUS_TYPES).map(([id, name]) => `<option value="${id}" ${id === project.bot.statusType ? 'selected' : ''}>${label(name)}</option>`).join('');
    el('prefix').innerHTML = C.PREFIXES.map(p => `<button type="button" data-prefix="${p}" aria-pressed="${p === project.bot.prefix}">${p}</button>`).join('');
    el('models').innerHTML = Object.entries(C.TEMPLATES).map(([id, m]) => `<button class="t-${id}" type="button" data-act="model" data-id="${id}">${icon(id)}<b>${label(m.name)}</b><span class="what">${label(m.desc)}</span></button>`).join('');
    drawTokenState();
  }
  // Devolve false se a pessoa preferiu manter o que já tinha
  function useTemplate(id) {
    const name = label(C.TEMPLATES[id].name);
    if (C.hasWork(project, Site.lang) && !confirm(t(`Usar o modelo "${name}"? Ele substitui os comandos e sistemas que você já configurou.`, `Use the "${name}" template? It replaces the commands and systems you already set up.`))) return false;
    project = C.fromTemplate(project, id, Site.lang);
    tester.reset();
    draft = null;
    openSystem = null;
    downloaded = false;
    notice(t(`Modelo "${name}" pronto. Agora troque os textos pelos do seu servidor.`, `"${name}" is ready. Now change the texts to match your server.`));
    save();
    return true;
  }
  function drawTokenState() {
    const messages = {
      loading: ['', t('Conferindo com o Discord...', 'Checking with Discord...')],
      ok: ['ok', t(`Conectado: ${project.bot.name}`, `Connected: ${project.bot.name}`)],
      invalid: ['err', t('O Discord não reconheceu esse token. Gere outro em Bot > Reset Token e cole de novo.', 'Discord did not recognize this token. Create another in Bot > Reset Token and paste it again.')],
      offline: ['err', t('Não consegui falar com o Discord. Confira sua internet e cole o token de novo.', 'Could not reach Discord. Check your connection and paste the token again.')],
    };
    const [cls, text] = messages[tokenState] || ['', ''];
    el('token-state').className = `state ${cls}`;
    el('token-state').innerHTML = (cls === 'ok' ? icon('check') : '') + esc(text);
  }
  let tokenTimer;
  el('token').addEventListener('input', () => {
    token = el('token').value.trim();
    downloaded = false;
    clearTimeout(tokenTimer);
    tokenState = token ? 'loading' : null;
    drawTokenState();
    if (token) tokenTimer = setTimeout(() => checkToken(token), 700);
  });
  async function checkToken(value) {
    let state = 'offline';
    try {
      const res = await fetch('https://discord.com/api/v10/users/@me', { headers: { Authorization: `Bot ${value}` } });
      if (value !== token) return; // a pessoa já colou outro
      if (res.ok) {
        const user = await res.json();
        project.bot.name = String(user.username);
        project.bot.clientId = String(user.id);
        project.bot.avatar = user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128` : '';
        state = 'ok';
      } else if (res.status === 401) state = 'invalid';
    } catch { if (value !== token) return; }
    tokenState = state;
    if (state === 'ok') { if (step === 1) drawConnect(); else draw(); changed(); } else drawTokenState();
  }
  el('show-token').onclick = () => {
    const show = el('token').type === 'password';
    el('token').type = show ? 'text' : 'password';
    el('show-token').setAttribute('aria-pressed', show);
    drawConnect();
  };
  el('bot-name').oninput = e => { project.bot.name = e.target.value; changed(); };
  el('status-text').oninput = e => { project.bot.statusText = e.target.value; changed(); };
  el('status-type').onchange = e => { project.bot.statusType = e.target.value; changed(); };
  el('prefix').onclick = e => { const p = e.target.dataset.prefix; if (p) { project.bot.prefix = p; drawConnect(); changed(); } };

  // ── Campos usados nos passos 2 e 3 ──
  const tools = (target, vars) => `<div class="tools" role="group" aria-label="${t('Formatação', 'Formatting')}">${[['**', '**', '<b>B</b>', t('Negrito', 'Bold')], ['*', '*', '<i>I</i>', t('Itálico', 'Italic')], ['__', '__', '<u>U</u>', t('Sublinhado', 'Underline')], ['~~', '~~', '<s>S</s>', t('Riscado', 'Strikethrough')], ['`', '`', '&lt;/&gt;', t('Código', 'Code')], ['||', '||', 'Spoiler', 'Spoiler']].map(([a, b, html, name]) => `<button type="button" data-wrap="${esc(a)}" data-end="${esc(b)}" data-target="${target}" title="${name}" aria-label="${name}">${html}</button>`).join('')}${vars ? [['{user}', t('Menção', 'Mention')], ['{username}', t('Nome', 'Name')], ['{server}', t('Servidor', 'Server')], ['{membercount}', t('Nº de membros', 'Member count')]].map(([v, name]) => `<button type="button" data-insert="${v}" data-target="${target}">${name}</button>`).join('') : ''}</div>`;
  const imageField = (id, value) => `<div class="row"><div class="grow"><input id="${id}" value="${esc(value)}" placeholder="https://" inputmode="url"></div><button class="btn small quiet" type="button" data-upload="${id}">${icon('upload')}${t('Enviar arquivo', 'Upload file')}</button></div>${C.isUrl(value) ? `<img class="thumb-prev" src="${esc(value)}" alt="">` : ''}<p class="hint">${t('O arquivo enviado fica público no ImgBB.', 'Uploaded files become public on ImgBB.')}</p>`;

  const COLORS = ['#7c3aed', '#5865f2', '#00a8fc', '#23a55a', '#f0b232', '#f47b30', '#ed4245', '#eb459e'];
  const colorField = (attrs, id, value) => `<div class="colors"><input type="color" ${attrs} value="${esc(value)}">${COLORS.map(c => `<button type="button" data-color="${c}" data-target="${id}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>`;

  function insertText(input, before, after) {
    const [a, b] = [input.selectionStart, input.selectionEnd];
    const middle = input.value.slice(a, b) || (after ? t('texto', 'text') : '');
    input.setRangeText(before + middle + after, a, b, 'end');
    if (after) input.setSelectionRange(a + before.length, a + before.length + middle.length);
    input.focus();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  // O banner é sempre 1000 x 320. Corta e diminui antes de enviar, e de quebra aceita WebP
  async function cropToBanner(file) {
    const image = await createImageBitmap(file);
    const canvas = Object.assign(document.createElement('canvas'), { width: 1000, height: 320 });
    const scale = Math.max(1000 / image.width, 320 / image.height);
    canvas.getContext('2d').drawImage(image, (1000 - image.width * scale) / 2, (320 - image.height * scale) / 2, image.width * scale, image.height * scale);
    return new Promise((done, fail) => canvas.toBlob(b => (b ? done(b) : fail(new Error('image'))), 'image/jpeg', .9));
  }
  function upload(inputId, button) {
    const picker = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp' });
    picker.onchange = async () => {
      const file = picker.files[0];
      if (!file) return;
      if (file.size > 32 * 1024 * 1024) return notice(t('A imagem passa de 32 MB. Escolha uma menor.', 'The image is over 32 MB. Choose a smaller one.'));
      const before = button.innerHTML;
      button.disabled = true;
      button.textContent = button.className === 'x' ? '...' : t('Enviando...', 'Uploading...');
      try {
        const form = new FormData();
        form.append('key', IMGBB_KEY);
        form.append('image', /_banner_(image|list)/.test(inputId) ? await cropToBanner(file) : file, 'banner');
        const res = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: form });
        const url = (await res.json())?.data?.url;
        if (!res.ok || !C.isUrl(url)) throw new Error('upload');
        const input = el(inputId);
        if (input) { input.value = url; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); }
      } catch { notice(t('A imagem não foi enviada. Tente de novo ou cole o link dela.', 'The image was not uploaded. Try again or paste its link.')); }
      button.disabled = false;
      button.innerHTML = before;
    };
    picker.click();
  }

  // ── 2. Comandos ──
  const blankCommand = () => C.cleanCommand({ prefix: project.bot.prefix });
  function drawCommands() {
    if (draft) return drawCommandForm();
    const list = project.commands.map((c, i) => {
      const problem = C.commandProblem(project, c, i, Site.lang);
      return `<li class="k k-command">${icon('command')}<div class="grow"><code>${esc(c.prefix + c.name)}</code><p>${problem ? `<span class="err-text">${esc(problem)}</span>` : esc(c.description || c.content || c.embed_title).slice(0, 160)}</p></div><button class="btn small quiet" type="button" data-act="edit-cmd" data-i="${i}" aria-label="${t('Editar', 'Edit')} ${esc(c.prefix + c.name)}">${icon('edit')}<span class="hide-s">${t('Editar', 'Edit')}</span></button><button class="x" type="button" data-act="del-cmd" data-i="${i}" aria-label="${t('Apagar', 'Delete')} ${esc(c.prefix + c.name)}">${icon('trash')}</button></li>`;
    }).join('');
    el('commands').innerHTML = `${list ? `<ul class="cmds">${list}</ul>` : `<div class="empty k k-command">${icon('command')}<b>${t('Nenhum comando ainda', 'No commands yet')}</b>${t('Um bom começo é /regras, com as regras do servidor.', 'A good first one is /rules, with your server rules.')}</div>`}<button class="btn" type="button" data-act="new-cmd">${icon('plus')}${t('Criar comando', 'Create command')}</button>
      <h2>${t('Ou comece de um exemplo', 'Or start from an example')}</h2><div class="examples">${Object.entries(C.EXAMPLES).map(([id, x]) => `<button type="button" data-act="example-cmd" data-id="${id}"><b>${label(x.label)}</b><code>/${label(x.name)}</code></button>`).join('')}</div>`;
  }
  const unknownHtml = c => { const list = C.unknownWords(c); return list.length ? t(`${list.map(x => `<code>${esc(x)}</code>`).join(', ')} vai aparecer escrito assim mesmo: não é um atalho nem um campo deste comando.`, `${list.map(x => `<code>${esc(x)}</code>`).join(', ')} will show exactly like that: it is not a shortcut or a field of this command.`) : ''; };
  // Partes que o comando pode ter ou não. Ficam fechadas para o comando simples continuar simples
  const openParts = new Set();
  const PART = {
    options: { blank: () => ({ name: '', kind: 'user', required: true }), add: () => t('Adicionar campo', 'Add field') },
    replies: { blank: () => '', add: () => t('Adicionar resposta', 'Add reply') },
    buttons: { blank: () => ({ emoji: '', label: '', kind: 'link', value: '' }), add: () => t('Adicionar botão', 'Add button') },
  };
  function partRow(id, row, i) {
    const at = (key, name) => `data-part="${id}" data-i="${i}" ${key ? `data-k="${key}"` : ''} aria-label="${name} ${i + 1}"`;
    const pickOne = (key, name, list, value) => `<select ${at(key, name)}>${Object.entries(list).map(([k, v]) => `<option value="${k}" ${k === value ? 'selected' : ''}>${label(v)}</option>`).join('')}</select>`;
    const remove = `<button class="x" type="button" data-act="del-part" data-part="${id}" data-i="${i}" aria-label="${t('Apagar', 'Delete')} ${i + 1}">${icon('trash')}</button>`;
    if (id === 'replies') return `<div class="cat reply"><textarea ${at('', t('Resposta', 'Reply'))} maxlength="2000" rows="2">${esc(row)}</textarea>${remove}</div>`;
    if (id === 'options') return `<div class="cat opt"><input ${at('name', t('Nome do campo', 'Field name'))} value="${esc(row.name)}" maxlength="32" placeholder="${t('pessoa', 'member')}" autocapitalize="none" autocomplete="off">${pickOne('kind', t('Tipo do campo', 'Field type'), C.OPTION_KINDS, row.kind)}<label class="check"><input type="checkbox" ${at('required', t('Obrigatório', 'Required'))} ${row.required ? 'checked' : ''}><span>${t('Obrigatório', 'Required')}</span></label>${remove}</div>`;
    return `<div class="cat btns"><input ${at('emoji', 'Emoji')} value="${esc(row.emoji)}" maxlength="60" placeholder="🔗"><input ${at('label', t('Texto do botão', 'Button text'))} value="${esc(row.label)}" maxlength="80" placeholder="${t('Texto do botão', 'Button text')}">${pickOne('kind', t('O que o botão faz', 'What the button does'), C.BUTTON_KINDS, row.kind)}<input ${at('value', row.kind === 'link' ? 'Link' : t('Cargo', 'Role'))} value="${esc(row.value)}" maxlength="500" placeholder="${row.kind === 'link' ? 'https://' : t('Cargo no servidor', 'Role in the server')}" ${row.kind === 'link' ? 'inputmode="url"' : ''}>${remove}</div>`;
  }
  function partHtml(id, title, hint, body, count) {
    return `<details class="part-box" data-box="${id}" ${openParts.has(id) ? 'open' : ''}><summary><span>${title}</span>${count ? `<i>${count}</i>` : ''}</summary><p class="hint">${hint}</p>${body}</details>`;
  }
  const listHtml = (id, c) => `<div class="field">${c[id].map((row, i) => partRow(id, row, i)).join('')}${c[id].length < C.MAX[id] ? `<button class="btn small quiet" type="button" data-act="add-part" data-part="${id}">${icon('plus')}${PART[id].add()}</button>` : ''}</div>`;
  // Ao abrir um comando pronto, mostra as partes que ele usa
  function openFilled() {
    openParts.clear();
    for (const id of ['options', 'replies', 'buttons']) if (draft.data[id].length) openParts.add(id);
    if (draft.data.role || draft.data.cooldown || draft.data.hidden) openParts.add('rules');
  }
  function extrasHtml(c) {
    const slash = c.prefix === '/';
    const rules = [c.cooldown, c.role.trim(), slash && c.hidden].filter(Boolean).length;
    const first = esc(c.options[0]?.name || t('pessoa', 'member'));
    return partHtml('options', t('Campos para a pessoa preencher', 'Fields to fill in'), slash ? t(`Como em <b>/${esc(c.name) || 'abracar'} @alguém</b>. Escreva <code>{${first}}</code> na resposta para mostrar o que foi preenchido.`, `As in <b>/${esc(c.name) || 'hug'} @someone</b>. Write <code>{${first}}</code> in the reply to show what was filled in.`) : t(`A pessoa escreve depois do comando, na ordem. Use <code>{${first}}</code> na resposta para mostrar.`, `People type them after the command, in order. Use <code>{${first}}</code> in the reply to show it.`), listHtml('options', c), c.options.length)
      + partHtml('replies', t('Outras respostas para sortear', 'Other replies to pick from'), t('O bot escolhe uma por vez, entre estas e a resposta principal.', 'The bot picks one each time, from these and the main reply.'), listHtml('replies', c), c.replies.length)
      + partHtml('buttons', t('Botões', 'Buttons'), t('Ficam embaixo da resposta. Para dar cargo, crie ele no servidor com o mesmo nome. Cargos com permissões de equipe não são entregues.', 'They show under the reply. To give a role, create it in the server with the same name. Roles with staff permissions are not given.'), listHtml('buttons', c), c.buttons.length)
      + partHtml('rules', t('Quem pode usar e de quanto em quanto tempo', 'Who can use it and how often'), t('Deixe em branco para todos usarem à vontade.', 'Leave blank so everyone can use it freely.'), `
        <div class="field"><label for="c-cooldown">${t('Segundos de espera para a mesma pessoa usar de novo', 'Seconds before the same person can use it again')}</label><input id="c-cooldown" data-c="cooldown" type="number" inputmode="numeric" min="0" max="${C.MAX.cooldown}" value="${c.cooldown}"></div>
        <div class="field"><label for="c-role">${t('Só quem tem este cargo (opcional)', 'Only members with this role (optional)')}</label><input id="c-role" data-c="role" value="${esc(c.role)}" maxlength="100" placeholder="VIP"></div>
        ${slash ? `<div class="field"><label class="switch"><span>${t('Só quem usou vê a resposta', 'Only the person who used it sees the reply')}</span><input type="checkbox" role="switch" id="c-hidden" data-c="hidden" ${c.hidden ? 'checked' : ''}></label></div>` : ''}`, rules);
  }
  function drawCommandForm() {
    const c = draft.data;
    el('commands').innerHTML = `<form id="cmd-form" class="box" novalidate>
      <h2 style="margin-top:0">${draft.index < 0 ? t('Comando novo', 'New command') : t('Editar comando', 'Edit command')}</h2>
      <div class="field"><label for="c-name">${t('Nome', 'Name')}</label><div class="row"><select class="input" id="c-prefix" data-c="prefix" style="width:auto" aria-label="${t('Prefixo', 'Prefix')}">${C.PREFIXES.map(p => `<option ${p === c.prefix ? 'selected' : ''}>${p}</option>`).join('')}</select><div class="grow"><input id="c-name" data-c="name" value="${esc(c.name)}" maxlength="32" placeholder="${t('regras', 'rules')}" autocapitalize="none" autocomplete="off"></div></div></div>
      ${c.prefix === '/' ? `<div class="field"><label for="c-desc">${t('Descrição no menu do Discord (opcional)', 'Description in the Discord menu (optional)')}</label><input id="c-desc" data-c="description" value="${esc(c.description)}" maxlength="100"></div>` : ''}
      <div class="field"><label for="c-content">${t('Resposta', 'Reply')}</label>${tools('c-content', true)}<textarea id="c-content" data-c="content" maxlength="2000">${esc(c.content)}</textarea><p class="hint warn" id="c-unknown" role="status">${unknownHtml(c)}</p></div>
      <div class="field"><label for="c-image">${t('Imagem ou GIF (opcional)', 'Image or GIF (optional)')}</label>${imageField('c-image', c.image_url)}</div>
      <div class="field"><label for="c-title">${t('Título do cartão (opcional)', 'Embed title (optional)')}</label><input id="c-title" data-c="embed_title" value="${esc(c.embed_title)}" maxlength="256"><p class="hint">${t('Com título, imagem ou rodapé, a resposta vira um cartão colorido.', 'With a title, image or footer, the reply becomes a colored embed.')}</p></div>
      <div id="embed-options" ${c.embed_title || c.image_url || c.embed_footer ? '' : 'hidden'}>
        <div class="field"><label for="c-color">${t('Cor do cartão', 'Embed color')}</label>${colorField('id="c-color" data-c="embed_color"', 'c-color', c.embed_color)}</div>
        <div class="field"><label for="c-footer">${t('Rodapé (opcional)', 'Footer (optional)')}</label><input id="c-footer" data-c="embed_footer" value="${esc(c.embed_footer)}" maxlength="200"></div>
        <div class="field"><label for="c-pos">${t('Lugar da imagem', 'Image position')}</label><select id="c-pos" data-c="img_pos"><option value="below" ${c.img_pos === 'below' ? 'selected' : ''}>${t('Grande, abaixo do texto', 'Large, below the text')}</option><option value="thumbnail" ${c.img_pos === 'thumbnail' ? 'selected' : ''}>${t('Pequena, no canto', 'Small, in the corner')}</option></select></div>
      </div>
      ${extrasHtml(c)}
      <p class="state err" id="cmd-error" role="alert"></p>
      <div class="row" style="flex-wrap:wrap"><button class="btn" type="submit">${icon('check')}${t('Salvar comando', 'Save command')}</button><button class="btn quiet" type="button" data-act="cancel-cmd">${t('Cancelar', 'Cancel')}</button></div>
    </form>`;
  }
  const draftIsBlank = () => draft.index < 0 && !draft.data.name && !draft.data.content && !draft.data.embed_title && !draft.data.image_url;
  // Sair do passo com um comando pela metade também passa por aqui, para nada se perder em silêncio
  function saveCommand() {
    if (draftIsBlank()) { draft = null; return true; }
    draft.data.name = C.cleanCommandName(draft.data.name);
    draft.data.replies = draft.data.replies.filter(x => x.trim());
    draft.data.buttons = draft.data.buttons.filter(b => b.label.trim() || b.emoji.trim() || b.value.trim());
    if (draft.data.image_url && !C.isUrl(draft.data.image_url)) { el('cmd-error').textContent = t('O link da imagem precisa começar com https://', 'The image link must start with https://'); return false; }
    const problem = C.commandProblem(project, draft.data, draft.index, Site.lang);
    if (problem) { el('cmd-error').textContent = problem; el('cmd-error').scrollIntoView({ block: 'center' }); return false; }
    if (draft.index < 0) project.commands.push(draft.data); else project.commands[draft.index] = draft.data;
    draft = null;
    changed();
    return true;
  }
  el('commands').addEventListener('input', e => {
    if (!draft) return;
    const { part, i, k } = e.target.dataset;
    const key = e.target.dataset.c || (e.target.id === 'c-image' ? 'image_url' : null);
    if (part) {
      const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (k) draft.data[part][i][k] = k === 'name' ? C.cleanCommandName(value) : value;
      else draft.data[part][i] = value;
    } else if (!key) return;
    else draft.data[key] = key === 'hidden' ? e.target.checked : key === 'cooldown' ? Math.min(Math.max(Math.round(Number(e.target.value)) || 0, 0), C.MAX.cooldown) : e.target.value;
    el('cmd-error').textContent = '';
    el('c-unknown').innerHTML = unknownHtml(draft.data);
    el('embed-options').hidden = !(draft.data.embed_title || draft.data.image_url || draft.data.embed_footer);
    preview();
  });
  el('commands').addEventListener('change', e => {
    if (!draft) return;
    const { part, i, k } = e.target.dataset;
    if (['c-image', 'c-prefix'].includes(e.target.id)) { drawCommandForm(); el(e.target.id).focus(); }
    // O tipo do botão muda o que o campo ao lado pede
    else if (part === 'buttons' && k === 'kind') { drawCommandForm(); el('commands').querySelector(`[data-part=buttons][data-i="${i}"][data-k=kind]`).focus(); }
    // O nome do campo fica do jeito que o Discord aceita, e a dica acompanha
    else if (k === 'name') { e.target.value = draft.data.options[i].name; if (i === '0' && e.target.value) el('commands').querySelector('[data-box=options] .hint code').textContent = `{${e.target.value}}`; }
  });
  el('commands').addEventListener('toggle', e => { const id = e.target.dataset?.box; if (id) openParts[e.target.open ? 'add' : 'delete'](id); }, true);
  el('commands').addEventListener('submit', e => { e.preventDefault(); if (saveCommand()) { drawCommands(); preview(); } });

  // ── 3. Sistemas ──
  function fieldHtml(sys, f) {
    const id = `f-${f.id}`;
    const value = project.systemsConfig[sys][f.id];
    const attrs = `id="${id}" data-sys="${sys}" data-f="${f.id}"`;
    const name = esc(label(f.label));
    const hint = f.hint ? `<p class="hint">${esc(label(f.hint))}</p>` : '';
    if (f.type === 'toggle') return `<div class="field"><label class="switch"><span>${name}</span><input type="checkbox" role="switch" ${attrs} ${value ? 'checked' : ''}></label>${hint}</div>`;
    const wrap = inner => `<div class="field"><label for="${id}">${name}</label>${inner}${hint}</div>`;
    if (f.type === 'area') return wrap(`${f.vars ? tools(id, true) : ''}<textarea ${attrs}>${esc(value)}</textarea>`);
    if (f.type === 'number') return wrap(`<input type="number" inputmode="numeric" min="0" max="${f.max}" ${attrs} value="${value}">`);
    if (f.type === 'color') return wrap(colorField(attrs, id, value));
    if (f.type === 'select') return wrap(`<select ${attrs}>${Object.entries(f.options).map(([k, v]) => `<option value="${k}" ${k === value ? 'selected' : ''}>${label(v)}</option>`).join('')}</select>`);
    if (f.type === 'image') return `<div class="field"><label for="${id}">${name}</label>${imageField(id, value).replace(`id="${id}"`, attrs)}${hint}</div>`;
    if (f.type === 'rows') return `<div class="field"><span class="label">${name}</span>${hint}${value.map((row, i) => `<div class="cat${f.cols.some(c => c[2] === 'url') ? ' link' : f.cols.length < 3 ? ' two' : ''}" data-i="${i}">${f.cols.map(([key, col, kind]) => {
      const at = `data-sys="${sys}" data-f="${f.id}" data-col="${key}" aria-label="${label(col)}, ${label(f.item)} ${i + 1}"`;
      if (kind && typeof kind === 'object') return `<select ${at}>${Object.entries(kind).map(([k, v]) => `<option value="${k}" ${k === row[key] ? 'selected' : ''}>${label(v)}</option>`).join('')}</select>`;
      if (kind === 'url') return `<input id="r-${f.id}-${i}" ${at} value="${esc(row[key])}" placeholder="https://" inputmode="url" maxlength="500"><button class="x" type="button" data-upload="r-${f.id}-${i}" aria-label="${t('Enviar arquivo', 'Upload file')}">${icon('upload')}</button>`;
      return `<input ${at} value="${esc(row[key])}" ${key === 'emoji' ? 'maxlength="60"' : `placeholder="${label(col)}" ${kind ? 'inputmode="numeric" maxlength="9"' : 'maxlength="100"'}`}>`;
    }).join('')}<button class="x" type="button" data-act="del-row" data-sys="${sys}" data-f="${f.id}" data-i="${i}" aria-label="${t('Apagar', 'Delete')} ${label(f.item)} ${i + 1}">${icon('trash')}</button></div>`).join('')}${value.length < 25 ? `<button class="btn small quiet" type="button" data-act="add-row" data-sys="${sys}" data-f="${f.id}">${icon('plus')}${t('Adicionar', 'Add')} ${label(f.item)}</button>` : ''}</div>`;
    return wrap(`<input ${attrs} value="${esc(value)}" placeholder="${esc(f.placeholder)}">`);
  }
  function drawSystems() {
    el('s3').dataset.shape = openSystem || 'systems'; // as partículas viram o sistema que está aberto
    el('systems').innerHTML = Object.entries(C.SYSTEMS).map(([id, s]) => {
      const on = project.systems[id], open = openSystem === id;
      return `<div class="sys k k-${id} ${on ? 'on' : ''} ${justOn === id ? 'just' : ''}"><div class="sys-head">${icon(id)}<div class="grow"><h3 id="n-${id}">${label(s.name)}</h3><p>${label(s.desc)}</p></div>${on ? `<button class="btn small quiet" type="button" data-act="open-sys" data-id="${id}" aria-expanded="${open}" aria-label="${t('Opções de', 'Options for')} ${label(s.name)}">${open ? t('Fechar', 'Close') : t('Opções', 'Options')}</button>` : ''}<label class="switch"><input type="checkbox" role="switch" data-toggle="${id}" aria-labelledby="n-${id}" ${on ? 'checked' : ''}></label></div>${on && open ? `<div class="sys-body">${s.note ? `<p class="note">${label(s.note)}</p>` : ''}${s.fields.filter(f => !f.when || [f.when].flat().every(w => project.systemsConfig[id][w])).map(f => fieldHtml(id, f)).join('')}</div>` : ''}</div>`;
    }).join('');
  }
  const numeric = (sys, f, col) => C.SYSTEMS[sys].fields.find(x => x.id === f).cols.find(x => x[0] === col)[2] === 'number';
  function updateField(e) {
    const { sys, f, col } = e.target.dataset;
    if (col) {
      project.systemsConfig[sys][f][e.target.closest('.cat').dataset.i][col] = e.target.value = numeric(sys, f, col) ? e.target.value.replace(/\D/g, '') : e.target.value;
      shownSystem = sys;
    } else if (sys) {
      const field = C.SYSTEMS[sys].fields.find(x => x.id === f);
      let value = field.type === 'toggle' ? e.target.checked : e.target.value;
      if (field.type === 'number') value = Math.min(Math.max(Math.round(Number(value)) || 0, 0), field.max);
      if (field.type === 'image' && value && !C.isUrl(value)) value = '';
      project.systemsConfig[sys][f] = value;
      shownSystem = sys;
    } else return;
    changed();
  }
  el('systems').addEventListener('input', updateField);
  el('systems').addEventListener('change', e => {
    const id = e.target.dataset.toggle;
    if (id) {
      project.systems[id] = e.target.checked;
      openSystem = e.target.checked ? id : null;
      shownSystem = id;
      justOn = openSystem;
      drawSystems();
      justOn = null;
      el('systems').querySelector(`[data-toggle=${id}]`).focus({ preventScroll: true });
      changed();
      return;
    }
    if (e.target.type === 'number') e.target.value = project.systemsConfig[e.target.dataset.sys][e.target.dataset.f];
    // Abre ou esconde as opções que dependem desta chave
    const { sys, f } = e.target.dataset;
    if (sys && C.SYSTEMS[sys].fields.some(x => x.when && [x.when].flat().includes(f))) { drawSystems(); el(`f-${f}`).focus({ preventScroll: true }); return; }
    if (e.target.id.endsWith('_image')) { const keep = e.target.id; drawSystems(); el(keep).focus(); }
  });

  // ── 4. Baixar ──
  const HOST_TEXT = {
    pc: ['Fica ligado enquanto o computador estiver ligado. Bom para testar.', 'Stays on while the computer is on. Good for testing.'],
    discloud: ['Hospedagem para bots. Você envia o ZIP e pronto.', 'Hosting made for bots. Upload the ZIP and you are done.'],
    railway: ['Liga pelo GitHub.', 'Deploys from GitHub.'],
    render: ['Liga pelo GitHub, como Background Worker.', 'Deploys from GitHub, as a Background Worker.'],
    digitalocean: ['Um servidor só seu, para quem já usa terminal.', 'Your own server, for people used to the terminal.'],
  };
  // Avisos, níveis, moedas e sorteios ficam em um arquivo ao lado do bot, e cada hospedagem trata isso de um jeito
  const DATA_TEXT = {
    discloud: ['Ao atualizar o bot na Discloud, use o commit. Ele mantém o arquivo com os avisos, níveis, moedas e sorteios.', 'When updating the bot on Discloud, use commit. It keeps the file with warnings, levels, coins and giveaways.'],
    railway: ['Para não perder avisos, níveis, moedas e sorteios ao atualizar o bot, adicione um Volume no Railway. O passo a passo vai no ZIP.', 'To keep warnings, levels, coins and giveaways when you update the bot, add a Volume on Railway. The steps are in the ZIP.'],
    render: ['O Render apaga os arquivos do bot a cada reinício. Sem um disco pago, os avisos, níveis, moedas e sorteios se perdem. O passo a passo vai no ZIP.', 'Render erases the bot files on every restart. Without a paid disk, warnings, levels, coins and giveaways are lost. The steps are in the ZIP.'],
  };
  function drawDownload() {
    el('s4').dataset.shape = downloaded ? 'robot' : 'download';
    const problems = C.findProblems(project, token, Site.lang);
    const intents = C.neededIntents(project);
    const unfinished = C.unfinishedCommands(project);
    const switches = [intents.members && 'Server Members Intent', intents.content && 'Message Content Intent'].filter(Boolean);
    const hostName = label(C.HOSTS[host].name);
    const name = esc(project.bot.name || t('Meu bot', 'My bot'));
    el('download').innerHTML = `
      ${problems.length ? `<div class="box"><h3>${t('Falta resolver', 'Still to fix')}</h3><ul class="problems">${problems.map(p => `<li><span>${esc(p.text)}</span><button class="btn small quiet" type="button" data-step="${p.step}">${t('Resolver', 'Fix')}</button></li>`).join('')}</ul></div>` : ''}
      ${unfinished.length ? `<div class="box"><h3>${t('Falta trocar o texto do modelo', 'Template text still to change')}</h3><ul class="problems"><li><span>${unfinished.map(c => `<code>${esc(c.prefix + c.name)}</code>`).join(', ')}</span><button class="btn small quiet" type="button" data-step="2">${t('Trocar', 'Change')}</button></li></ul></div>` : ''}
      <fieldset class="hosts"><legend>${t('Onde o bot vai rodar', 'Where the bot will run')}</legend>${Object.entries(C.HOSTS).map(([id, h]) => `<label class="h-${id}">${icon(id)}<div><b>${label(h.name)}</b><span>${label(HOST_TEXT[id])}</span></div><input type="radio" name="host" value="${id}" ${id === host ? 'checked' : ''}></label>`).join('')}</fieldset>
      ${host === 'pc' ? '' : `<p class="hint" style="margin-bottom:20px">${t(`Planos e preços mudam. Confira em <a href="${C.HOSTS[host].url}" target="_blank" rel="noopener">${hostName}</a> antes de escolher.`, `Plans and prices change. Check <a href="${C.HOSTS[host].url}" target="_blank" rel="noopener">${hostName}</a> before choosing.`)}</p>`}
      ${DATA_TEXT[host] && C.keepsData(project) ? `<p class="note">${label(DATA_TEXT[host])}</p>` : ''}
      <button class="btn big" type="button" data-act="download" ${problems.length ? 'disabled' : ''}>${icon('down')}${t('Baixar o ZIP', 'Download the ZIP')}</button>
      ${downloaded ? `<div class="ready" id="ready" role="status">${icon('robot')}<div><h3>${name} ${t('está pronto!', 'is ready!')}</h3><p>${t('O ZIP tem o seu token, então não envie a ninguém. Agora ligue o bot e convide para o servidor.', 'The ZIP has your token, so do not send it to anyone. Now turn the bot on and invite it to your server.')}</p><div class="row"><button class="btn" type="button" data-step="5">${icon('invite')}${t('Convidar', 'Invite')}</button><button class="btn quiet" type="button" data-act="share">${icon('share')}${t('Compartilhar o modelo', 'Share the template')}</button></div></div></div>` : ''}
      <h2>${t('Depois de baixar', 'After downloading')}</h2>
      ${switches.length ? `<div class="box"><h3>${t('Ligue no Developer Portal, em Bot', 'Turn on in the Developer Portal, under Bot')}</h3><ul class="next"><li>${switches.join('</li><li>')}</li></ul><p class="hint">${t('Sem isso o Discord recusa a conexão.', 'Without this, Discord refuses the connection.')} <a href="https://discord.com/developers/applications" target="_blank" rel="noopener">${t('Abrir o Developer Portal', 'Open the Developer Portal')}</a></p></div>` : ''}
      <ol class="next">${host === 'pc' ? `<li>${t('Instale o <a href="https://nodejs.org" target="_blank" rel="noopener">Node.js</a>, versão 20 ou mais nova.', 'Install <a href="https://nodejs.org" target="_blank" rel="noopener">Node.js</a>, version 20 or newer.')}</li><li>${t('Extraia o ZIP em uma pasta.', 'Extract the ZIP into a folder.')}</li><li>${t('No Windows, abra <code>start.bat</code>. No Linux ou Mac, rode <code>sh start.sh</code>.', 'On Windows, open <code>start.bat</code>. On Linux or Mac, run <code>sh start.sh</code>.')}</li>` : `<li>${t('Abra o arquivo <code>COMO-HOSPEDAR.md</code> que vem no ZIP.', 'Open the <code>HOSTING.md</code> file inside the ZIP.')}</li><li>${t(`Siga os passos para ${hostName}.`, `Follow the steps for ${hostName}.`)}</li>`}</ol>`;
  }
  el('download').addEventListener('change', e => { if (e.target.name === 'host') { host = e.target.value; downloaded = false; drawDownload(); el('download').querySelector('input:checked').focus({ preventScroll: true }); } });

  function saveFile(content, type, name) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  // O desenho e a fonte do banner, para o ZIP de quem ligou ele
  async function bannerParts() {
    const fonts = await Promise.all(['banner-500.ttf', 'banner-700.ttf'].map(async name => {
      const res = await fetch(`fonts/${name}`);
      if (!res.ok) throw new Error(name);
      return [name, new Uint8Array(await res.arrayBuffer())];
    }));
    return { source: BANNER_SOURCE, fonts };
  }
  async function downloadBot() {
    if (C.findProblems(project, token, Site.lang).length) return drawDownload();
    let art = null;
    try { if (C.usesBanner(project)) art = await bannerParts(); } catch { return notice(t('Não consegui baixar a fonte do banner. Confira a internet e tente de novo.', 'Could not download the banner font. Check your connection and try again.')); }
    saveFile(C.makeZip(C.botFiles(project, token, host, Site.lang, BOT_RUNTIME, art)), 'application/zip', `${C.slug(project.bot.name)}${host === 'pc' ? '' : `-${host}`}.zip`);
    downloaded = true;
    setTimeout(() => Stage.wave(), 900);
    drawDownload();
    el('ready').scrollIntoView({ block: 'center' });
    confetti(el('ready'));
  }
  // Uma chuva curta. Não acontece para quem pediu menos movimento
  function confetti(from) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = from.getBoundingClientRect();
    const colors = ['var(--ink)', '#8a8a8f', '#5865f2', '#b9b9be'];
    for (let i = 0; i < 70; i++) {
      const bit = document.createElement('span');
      bit.className = 'bit';
      bit.style.cssText = `left:${box.left + box.width / 2}px;top:${box.top + 50}px;background:${colors[i % colors.length]};${i % 3 ? '' : 'border-radius:50%;'}`;
      document.body.append(bit);
      const angle = -Math.PI * (.08 + Math.random() * .84);
      const power = 160 + Math.random() * 330;
      const [x, y] = [Math.cos(angle) * power, Math.sin(angle) * power];
      const spin = Math.random() * 900 - 450;
      bit.animate([
        { transform: 'translate(0, 0) scale(.3)', opacity: 1 },
        { transform: `translate(${x}px, ${y}px) rotate(${spin}deg)`, opacity: 1, offset: .35, easing: 'cubic-bezier(.4, 0, .9, .6)' },
        { transform: `translate(${x * 1.35}px, ${y + 620}px) rotate(${spin * 2.4}deg)`, opacity: 0 },
      ], { duration: 1900 + Math.random() * 900, easing: 'cubic-bezier(.1, .7, .3, 1)' }).onfinish = () => bit.remove();
    }
  }

  // ── 5. Convidar ──
  function drawInvite() {
    if (!project.bot.clientId) {
      el('invite').innerHTML = `<div class="empty k k-tickets">${icon('token')}<b>${t('Falta conferir o token', 'The token still needs checking')}</b>${t('O link usa a identificação do bot, que vem do token.', 'The link uses the bot ID, which comes from the token.')}</div><button class="btn" type="button" data-step="1">${t('Colar o token', 'Paste the token')}</button>`;
      return;
    }
    const url = C.inviteUrl(project);
    el('invite').innerHTML = `<code class="link-box">${esc(url)}</code>
      <div class="row" style="flex-wrap:wrap"><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">${icon('discord')}${t('Abrir o convite', 'Open the invite')}</a><button class="btn quiet" type="button" data-act="copy-invite">${icon('copy')}${t('Copiar o link', 'Copy the link')}</button></div>
      <h2>${t('Permissões pedidas', 'Permissions requested')}</h2><ul class="perms">${C.invitePermissions(project).keys.map(k => `<li>${icon('check')}${label(C.PERMISSIONS[k][1])}</li>`).join('')}</ul>
      ${C.invitePermissions(project).keys.includes('roles') || project.systems.moderation ? `<p class="hint">${t('Depois de convidar, suba o cargo do bot na lista de cargos do servidor. Ele só age sobre cargos abaixo do dele.', 'After inviting, move the bot role up in the server role list. It can only act on roles below its own.')}</p>` : ''}
      <h2>${t('Guarde seu projeto', 'Keep your project')}</h2><p>${t('O arquivo do projeto permite editar o bot depois, em qualquer computador. Ele não leva o token.', 'The project file lets you edit the bot later, on any computer. It does not include the token.')}</p><button class="btn quiet" type="button" data-act="export" style="margin-top:14px">${icon('save')}${t('Salvar projeto', 'Save project')}</button>
      <h2>${t('Mostre para alguém', 'Show it to someone')}</h2><p>${t('O link abre uma cópia dos seus comandos e sistemas para a outra pessoa adaptar. Ele não leva o token.', 'The link opens a copy of your commands and systems for the other person to adapt. It does not include the token.')}</p><button class="btn quiet" type="button" data-act="share" style="margin-top:14px">${icon('share')}${t('Copiar link do modelo', 'Copy template link')}</button>`;
  }

  // ── Prévia ──
  const tester = Chat.create({ box: el('tester'), project: () => project, onDraw: () => { el('tester').querySelector('input').placeholder = t('Escreva um comando', 'Type a command'); } });
  function preview() {
    tester.refresh();
    const bot = project.bot;
    let html;
    if (step === 2) {
      const c = draft ? draft.data : project.commands.at(-1);
      if (c) {
        const name = c.prefix + (C.cleanCommandName(c.name) || t('comando', 'command'));
        const reply = Site.commandReply(c);
        const typed = [name, ...c.options.filter(o => o.name).map(o => ({ user: '@rafa', text: t('texto', 'text'), number: '7' })[o.kind])].join(' ');
        html = c.prefix === '/' ? Site.message(bot, { ...reply, used: name }) : Site.message(bot, { person: true, text: typed }) + Site.message(bot, reply);
      }
    }
    if (step === 3) html = Site.systemDemo(shownSystem, project.systemsConfig[shownSystem], bot);
    const name = esc(bot.name || t('Meu bot', 'My bot'));
    const on = C.activeSystems(project);
    const commands = [...project.commands.map(c => c.prefix + c.name), ...C.systemCommands(project).map(c => `/${c}`)];
    el('side-title').textContent = html ? t('Como fica no Discord', 'How it looks in Discord') : t('Perfil do bot', 'Bot profile');
    el('preview').className = html ? 'chat' : 'profile';
    el('preview').innerHTML = html || `<div class="banner"></div><div class="face">${bot.avatar ? `<img src="${esc(bot.avatar)}" alt="">` : icon('robot')}</div>
      <div class="about"><p class="who">${name} <i>APP</i></p>${bot.statusText ? `<p>${label(C.STATUS_TYPES[bot.statusType])} <b>${esc(bot.statusText)}</b></p>` : ''}
      <p class="cap">${t('Comandos', 'Commands')}</p><div class="chips">${commands.slice(0, 8).map(c => `<code>${esc(c)}</code>`).join('')}${commands.length > 8 ? `<code>+${commands.length - 8}</code>` : ''}${commands.length ? '' : t('Nenhum ainda', 'None yet')}</div></div>`;
    el('summary').innerHTML = `<h3>${t('Sistemas ligados', 'Systems on')}</h3>${on.length ? `<ul>${on.map(id => `<li class="k k-${id}">${icon(id)}${label(C.SYSTEMS[id].name)}</li>`).join('')}</ul>` : `<p>${t('Nenhum ainda.', 'None yet.')}</p>`}`;
  }

  // ── Projeto em arquivo ──
  function exportProject() {
    saveFile(JSON.stringify(project, null, 2), 'application/json', `${C.slug(project.bot.name)}-orbbis.json`);
    notice(t('Projeto salvo sem o token. Ao abrir de novo, cole o token outra vez.', 'Project saved without the token. When you open it again, paste the token once more.'));
  }
  el('export').onclick = exportProject;
  el('import').onclick = () => el('import-file').click();
  el('import-file').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const loaded = C.readProject(JSON.parse(await file.text()), Site.lang);
      project = loaded;
      draft = null;
      openSystem = null;
      downloaded = false;
      if (token) checkToken(token);
      go(1);
      save();
      notice(t(`Projeto "${esc(project.bot.name || t('Meu bot', 'My bot'))}" aberto. O token não vem no arquivo: cole de novo antes de baixar.`, `Project "${esc(project.bot.name || 'My bot')}" opened. The token is not in the file: paste it again before downloading.`));
    } catch { notice(t('Não consegui abrir. Escolha um arquivo .json salvo pelo Orbbis.', 'Could not open it. Choose a .json file saved by Orbbis.')); }
  };

  // ── Projeto em link ──
  // Tudo vai depois do #, parte do endereço que o navegador não envia ao servidor
  const MAX_LINK = 300000;
  async function squeeze(bytes, Stream) {
    const reader = new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw')).getReader();
    const parts = [];
    let size = 0;
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      size += r.value.length;
      if (size > MAX_LINK) { reader.cancel().catch(() => {}); throw new Error('too big'); }
      parts.push(r.value);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  }
  async function shareProject() {
    if (step === 2 && draft && !saveCommand()) return;
    if (step === 2) drawCommands();
    let url;
    try {
      const bytes = await squeeze(new TextEncoder().encode(JSON.stringify(C.packProject(project, Site.lang))), CompressionStream);
      url = `${location.origin}${location.pathname}#bot=${btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
    } catch { return notice(t('Este bot é grande demais para um link. Use Salvar projeto e mande o arquivo.', 'This bot is too big for a link. Use Save project and send the file.')); }
    try { await navigator.clipboard.writeText(url); } catch { prompt(t('Copie o link:', 'Copy the link:'), url); }
    notice(url.length > 1900 ? t('Link copiado. Ele passa do tamanho de uma mensagem do Discord: mande por outro lugar ou use Salvar projeto.', 'Link copied. It is longer than a Discord message: send it elsewhere or use Save project.') : t('Link copiado, sem o seu token. Quem abrir recebe uma cópia para adaptar.', 'Link copied, without your token. Whoever opens it gets a copy to adapt.'));
    scrollTo(0, 0);
  }
  async function openLink() {
    if (!location.hash.startsWith('#bot=')) return;
    const code = location.hash.slice(5);
    history.replaceState(null, '', location.pathname);
    let loaded;
    try {
      const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
      loaded = C.unpackProject(JSON.parse(new TextDecoder().decode(await squeeze(bytes, DecompressionStream))));
    } catch { return notice(t('Este link está incompleto. Peça para a pessoa copiar de novo.', 'This link is incomplete. Ask the person to copy it again.')); }
    const name = loaded.bot.name || t('Meu bot', 'My bot');
    if (C.hasWork(project, Site.lang) && !confirm(t(`Abrir o bot "${name}" que veio no link? Ele substitui o que você já configurou.`, `Open the "${name}" bot from the link? It replaces what you already set up.`))) return;
    project = loaded;
    draft = null;
    openSystem = null;
    downloaded = false;
    tester.reset();
    if (token) checkToken(token);
    go(2);
    save();
    notice(t(`Bot "${esc(name)}" aberto. Confira os textos e cole o seu próprio token.`, `"${esc(name)}" opened. Check the texts and paste your own token.`));
  }
  addEventListener('hashchange', openLink);

  // ── Cliques ──
  const actions = {
    'notice-ok': () => notice(''),
    restart: () => { project = C.newProject(Site.lang); draft = null; openSystem = null; downloaded = false; if (token) checkToken(token); notice(''); go(1); save(); },
    model: d => { if (useTemplate(d.id)) go(2); },
    'new-cmd': () => { draft = { index: -1, data: blankCommand() }; openParts.clear(); drawCommands(); preview(); el('c-name').focus(); },
    'edit-cmd': d => { draft = { index: Number(d.i), data: structuredClone(project.commands[d.i]) }; openFilled(); drawCommands(); preview(); el('c-name').focus(); },
    'del-cmd': d => { const c = project.commands[d.i]; if (confirm(t(`Apagar o comando ${c.prefix}${c.name}?`, `Delete the ${c.prefix}${c.name} command?`))) { project.commands.splice(d.i, 1); drawCommands(); changed(); } },
    'example-cmd': d => { draft = { index: -1, data: C.exampleCommand(d.id, Site.lang) }; openFilled(); drawCommands(); preview(); el('c-name').focus(); },
    'add-part': d => { draft.data[d.part].push(PART[d.part].blank()); openParts.add(d.part); drawCommandForm(); [...el('commands').querySelectorAll(`[data-box=${d.part}] .cat`)].at(-1).querySelector('input, textarea').focus(); preview(); },
    'del-part': d => { draft.data[d.part].splice(d.i, 1); drawCommandForm(); el('commands').querySelector(`[data-act=add-part][data-part=${d.part}]`)?.focus(); preview(); },
    'cancel-cmd': () => { draft = null; drawCommands(); preview(); },
    'open-sys': d => { openSystem = openSystem === d.id ? null : d.id; shownSystem = d.id; drawSystems(); preview(); el('systems').querySelector(`[data-act=open-sys][data-id=${d.id}]`).focus({ preventScroll: true }); },
    'add-row': d => { const list = project.systemsConfig[d.sys][d.f]; list.push(Object.fromEntries(C.SYSTEMS[d.sys].fields.find(f => f.id === d.f).cols.map(([key, , kind]) => [key, kind && typeof kind === 'object' ? Object.keys(kind)[0] : '']))); shownSystem = d.sys; drawSystems(); changed(); [...document.querySelectorAll(`input[data-f="${d.f}"]`)].at(-1).closest('.cat').querySelector('input:not([data-col=emoji])').focus(); },
    'del-row': d => { project.systemsConfig[d.sys][d.f].splice(d.i, 1); shownSystem = d.sys; drawSystems(); changed(); },
    download: downloadBot,
    export: exportProject,
    share: shareProject,
    'copy-invite': async (d, button) => { try { await navigator.clipboard.writeText(C.inviteUrl(project)); button.innerHTML = icon('check') + t('Link copiado', 'Link copied'); } catch { prompt(t('Copie o link:', 'Copy the link:'), C.inviteUrl(project)); } },
  };
  document.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    if (d.step) go(Number(d.step));
    else if (d.act) actions[d.act](d, button);
    else if (d.wrap) insertText(el(d.target), d.wrap, d.end);
    else if (d.insert) insertText(el(d.target), d.insert, '');
    else if (d.color) { el(d.target).value = d.color; el(d.target).dispatchEvent(new Event('input', { bubbles: true })); }
    else if (d.upload) upload(d.upload, button);
  });
  el('back').onclick = () => go(step - 1);
  el('next').onclick = () => go(step + 1);

  // Trocar o idioma também traduz os textos padrão que a pessoa ainda não mexeu
  Site.onLang((lang, before) => {
    const from = C.newProject(before).systemsConfig, to = C.newProject(lang).systemsConfig;
    for (const [id, s] of Object.entries(C.SYSTEMS)) for (const f of s.fields) {
      if (JSON.stringify(project.systemsConfig[id][f.id]) === JSON.stringify(from[id][f.id])) project.systemsConfig[id][f.id] = to[id][f.id];
    }
    draw();
    changed();
  });

  // ── Início ──
  try {
    const saved = JSON.parse(store.get(SAVE_KEY));
    if (saved) {
      project = C.readProject(saved, Site.lang);
      save(); // regrava já sem o token que a versão antiga guardava
      notice(t('Continuamos de onde você parou. Cole o token de novo antes de baixar.', 'Picked up where you left off. Paste the token again before downloading.'));
      el('notice').querySelector('button').insertAdjacentHTML('beforebegin', `<button class="btn small quiet" type="button" data-act="restart">${t('Começar do zero', 'Start over')}</button>`);
    }
  } catch { /* nada salvo, ou salvo por algo que não reconhecemos */ }
  // O que a pessoa começou no montador da página inicial entra no projeto
  let first = 1;
  try {
    const start = JSON.parse(sessionStorage.getItem('orbbis-start'));
    sessionStorage.removeItem('orbbis-start');
    if (start?.command) {
      const [command] = C.readProject({ commands: [start.command] }, Site.lang).commands;
      const i = project.commands.findIndex(c => c.prefix === command.prefix && c.name === command.name);
      if (i < 0) project.commands.push(command); else project.commands[i] = command;
      first = 2;
    } else if (start && Object.hasOwn(C.TEMPLATES, start.template)) {
      if (useTemplate(start.template)) first = 2;
    } else if (start && Object.hasOwn(C.SYSTEMS, start.system)) {
      const id = start.system;
      project = C.readProject({ ...project, systems: { ...project.systems, [id]: true }, systemsConfig: { ...project.systemsConfig, [id]: { ...project.systemsConfig[id], ...start.config } } }, Site.lang);
      openSystem = shownSystem = id;
      first = 3;
    }
    if (first > 1) save();
  } catch { /* sem sessionStorage, abre no primeiro passo */ }
  document.addEventListener('DOMContentLoaded', () => { go(first, false); openLink(); });
}
