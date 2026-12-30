// O palco: milhares de partículas (WebGL, sem biblioteca) que formam a logo e viram o ícone de cada parte da página.
// Marque um elemento com data-shape="nome do ícone" (ou "logo", ou "dust"). O que estiver no meio da tela manda,
// e o desenho se ajusta ao .slot dele, ou ao .slot da seção.
const Stage = (() => {
  const off = { ok: false, show() {}, hold() {}, release() {}, onActive() {}, wave() {} };
  const canvas = document.getElementById('stage');
  const gl = canvas?.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'high-performance' });
  const giveUp = () => { canvas?.remove(); document.documentElement.classList.add('no-stage'); return off; };
  if (!gl) return giveUp();

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const N = innerWidth < 760 ? 8000 : 21000;
  const DUST = .1; // parte que fica solta em volta, em qualquer desenho
  const MORPH = 1150;
  const RING_A = [0, -.909, .417], RING_B = [-.866, 0, .5], UP = [0, 1, 0];

  const VERT = `
    attribute vec4 from, to; attribute vec3 seed; attribute float ring;
    uniform float mixed, toSpin, time, size, dpr, dim, pulseAge;
    uniform vec2 center, res, mouse, turn, pulse;
    varying float alpha;
    vec3 around(vec3 p, vec3 n, float a) { return p * cos(a) + cross(n, p) * sin(a) + n * dot(n, p) * (1. - cos(a)); }
    vec3 spin(vec3 p) {
      if (ring > 2.5) return around(p, vec3(0., 1., 0.), time * .3);
      if (ring > 1.5) return around(p, vec3(-.866, 0., .5), -time * .2);
      if (ring > .5) return around(p, vec3(0., -.909, .417), time * .26);
      return p;
    }
    void main() {
      float m = clamp(mixed * 1.5 - seed.x * .5, 0., 1.); m = m * m * (3. - 2. * m);
      vec3 b = mix(to.xyz, spin(to.xyz), toSpin);
      vec3 p = mix(from.xyz, b, m);
      // o núcleo da logo é iluminado como um planeta; nos ícones a luz já vem com cada ponto
      float sun = toSpin * step(2.5, ring);
      float light = mix(from.w, mix(to.w, .5 + .55 * dot(normalize(b), vec3(-.49, .59, .64)), sun), m);
      float bend = sin(3.14159 * m);
      p += (seed - .5) * bend * .34; p.z += bend * .55;
      p += .006 * vec3(sin(time * .9 + seed.y * 40.), cos(time * .8 + seed.x * 40.), 0.);
      p = around(p, vec3(0., 1., 0.), turn.x); p = around(p, vec3(1., 0., 0.), turn.y);
      float deep = 3.4 / (3.4 - p.z);
      vec2 at = center + vec2(p.x, -p.y) * size * deep;
      vec2 away = at - mouse; float near = exp(-dot(away, away) / 9000.);
      at += normalize(away + .001) * near * (34. + seed.z * 46.);
      vec2 out2 = at - pulse; float d = length(out2); float wave = (d - pulseAge * 1050.) / 75.;
      at += normalize(out2 + .001) * exp(-wave * wave) * exp(-pulseAge * 1.7) * 70.;
      gl_Position = vec4(at.x / res.x * 2. - 1., 1. - at.y / res.y * 2., 0., 1.);
      gl_PointSize = (1.3 + seed.z * 1.5) * clamp(deep, .6, 1.8) * dpr;
      alpha = dim * clamp(.62 + p.z * .45, .16, 1.) * mix(.14, 1.12, clamp(light, 0., 1.)) * (seed.y > ${(1 - DUST).toFixed(2)} ? .4 : 1.);
    }`;
  const FRAG = `precision mediump float; uniform vec3 ink; varying float alpha;
    void main() { float a = alpha * smoothstep(.5, .28, length(gl_PointCoord - .5)); gl_FragColor = vec4(ink * a, a); }`;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return giveUp();
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const uniform = new Proxy({}, { get: (seen, name) => (seen[name] ??= gl.getUniformLocation(program, name)) });
  function attribute(name, data, width) {
    const buffer = gl.createBuffer();
    const at = gl.getAttribLocation(program, name);
    const send = values => { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, values, gl.DYNAMIC_DRAW); };
    send(data);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, width, gl.FLOAT, false, 0, 0);
    return send;
  }

  // ── Os desenhos ──
  const rand = (a, b) => a + Math.random() * (b - a);
  const seed = new Float32Array(N * 3).map(Math.random);
  const ring = new Float32Array(N);
  const isDust = i => seed[i * 3 + 1] > 1 - DUST;
  const dust = new Float32Array(N * 4);
  // No modo solto, a maior parte sai da tela: atrás de texto só fica um pontilhado leve
  for (let i = 0; i < N; i++) { const out = !isDust(i) && Math.random() < .86; dust.set([out ? rand(2.4, 4.5) * (Math.random() < .5 ? -1 : 1) : rand(-1.7, 1.7), rand(-1.15, 1.15), rand(-1, .7), .9], i * 4); }
  const far = new Float32Array(N * 4); // de onde as partículas vêm na abertura
  for (let i = 0; i < N; i++) { const a = rand(0, 6.283), r = rand(1.6, 4.2); far.set([Math.cos(a) * r, Math.sin(a) * r, rand(-2, 1.6), .8], i * 4); }

  // Cada partícula tem um posto fixo (coluna e altura) em todos os desenhos. Assim quem está em cima à esquerda
  // de um continua em cima à esquerda do outro, e a forma se molda em vez de explodir
  const posts = [];
  for (let i = 0; i < N; i++) if (!isDust(i)) posts.push(i);
  // embaralhados, para que desenhar só uma parte deles deixe o desenho mais ralo, e não cortado
  for (let i = posts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [posts[i], posts[j]] = [posts[j], posts[i]]; }
  const COLUMN = Math.ceil(Math.sqrt(posts.length));
  posts.forEach((i, rank) => { seed[i * 3] = rank / posts.length * .72 + Math.random() * .28; }); // a troca varre da esquerda para a direita
  const shapes = { dust };
  function shape(pick) {
    const points = posts.map(pick).sort((a, b) => a[0] - b[0]);
    for (let c = 0; c < points.length; c += COLUMN) points.splice(c, COLUMN, ...points.slice(c, c + COLUMN).sort((a, b) => a[1] - b[1]));
    const out = Float32Array.from(dust);
    points.forEach((p, rank) => { out.set(p.slice(0, 4), posts[rank] * 4); if (p.length > 4) ring[posts[rank]] = p[4]; });
    return out;
  }
  const ball = (r, [x, y, z] = [0, 0, 0]) => { const u = rand(-1, 1), a = rand(0, 6.283), s = Math.sqrt(1 - u * u); return [x + r * s * Math.cos(a), y + r * u, z + r * s * Math.sin(a), .55 + u * .45]; };
  // A mesma marca do topo, em três dimensões: o núcleo e duas órbitas tracejadas, cada uma com a sua lua
  shapes.logo = shape(() => {
    const roll = Math.random();
    if (roll < .34) return [...ball(rand(.25, .275)), 3];
    const second = roll > .71;
    const which = second ? 2 : 1;
    const onRing = a => (second ? [.5 * Math.cos(a), Math.sin(a), .866 * Math.cos(a)] : [Math.cos(a), .417 * Math.sin(a), .909 * Math.sin(a)]);
    if (Math.random() < .2) return [...ball(second ? .085 : .105, onRing(second ? 1.57 : 0)), which];
    const dashes = second ? 26 : 22;
    const a = (Math.floor(rand(0, dashes)) + rand(0, second ? .5 : .62)) / dashes * 6.283;
    return [...onRing(a).map(v => v + rand(-1, 1) * (second ? .011 : .016)), .85, which];
  });

  // Um ícone vira pontos: desenha em um quadro escondido e sorteia onde há tinta.
  // O traço ganha espessura: frente, fundo e laterais, cada parte com a sua luz. O preenchimento é um véu no meio
  const waiting = {};
  function load(name) {
    if (shapes[name] || waiting[name] || !ICONS[name]) return waiting[name];
    return (waiting[name] = new Promise(done => {
      const S = 220;
      const [box, body] = ICONS[name];
      const image = new Image();
      image.onload = () => {
        const board = Object.assign(document.createElement('canvas'), { width: S, height: S }).getContext('2d', { willReadFrequently: true });
        board.drawImage(image, 0, 0, S, S);
        const { data } = board.getImageData(0, 0, S, S);
        const inked = p => data[p * 4 + 3] > 140;
        const strong = [], soft = [], edge = [];
        for (let p = 0; p < S * S; p++) {
          if (inked(p)) {
            strong.push(p);
            const nx = Number(inked(p - 1)) - Number(inked(p + 1)), ny = Number(inked(p + S)) - Number(inked(p - S));
            if (nx || ny) { const l = Math.hypot(nx, ny); edge.push([p, .42 + .58 * (nx / l * -.62 + ny / l * .78)]); }
          } else if (data[p * 4 + 3] > 20) soft.push(p);
        }
        if (!strong.length) return done();
        const THICK = .15;
        const any = list => list[Math.floor(Math.random() * list.length)];
        const spot = (p, z, light) => [((p % S + Math.random()) / S - .5) * 2.1, (.5 - (Math.floor(p / S) + Math.random()) / S) * 2.1, z, light];
        shapes[name] = shape(() => {
          const roll = Math.random();
          if (soft.length && roll < .1) return spot(any(soft), rand(-.03, .03), .34);
          if (roll < .32) { const [p, light] = any(edge); return spot(p, rand(-THICK, THICK), light); }
          if (roll < .64) return spot(any(edge)[0], THICK, 1); // contorno nítido na frente
          return roll < .94 ? spot(any(strong), THICK, .6) : spot(any(strong), -THICK, .18);
        });
        done();
      };
      image.onerror = () => done();
      image.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${box} ${box}">${body.replaceAll('currentColor', '#000')}</svg>`);
    }));
  }

  // ── A troca de um desenho para outro ──
  let from = Float32Array.from(far), to = shapes.logo;
  let toSpin = 1, started = -1e9, current = 'logo', wanted = 'logo';
  attribute('seed', seed, 3);
  attribute('ring', ring, 1);
  const sendFrom = attribute('from', from, 4), sendTo = attribute('to', to, 4);
  const clock = () => performance.now();
  let time = 0;
  const mixAt = now => (calm.matches ? 1 : Math.min(1, (now - started) / MORPH));

  function rotate(p, n, a) {
    const c = Math.cos(a), s = Math.sin(a), k = (n[0] * p[0] + n[1] * p[1] + n[2] * p[2]) * (1 - c);
    return [p[0] * c + (n[1] * p[2] - n[2] * p[1]) * s + n[0] * k, p[1] * c + (n[2] * p[0] - n[0] * p[2]) * s + n[1] * k, p[2] * c + (n[0] * p[1] - n[1] * p[0]) * s + n[2] * k];
  }
  const spun = (p, r) => (r === 3 ? rotate(p, UP, time * .3) : r === 2 ? rotate(p, RING_B, -time * .2) : r === 1 ? rotate(p, RING_A, time * .26) : p);
  // Guarda onde cada partícula está agora, para a próxima troca partir dali mesmo no meio do caminho
  function capture(now) {
    const mixed = mixAt(now), out = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const k = i * 4, s = i * 3;
      let m = Math.min(1, Math.max(0, mixed * 1.5 - seed[s] * .5));
      m = m * m * (3 - 2 * m);
      let b = [to[k], to[k + 1], to[k + 2]], light = to[k + 3];
      if (toSpin) b = spun(b, ring[i]);
      if (toSpin && ring[i] === 3) light = .5 + .55 * (b[0] * -.49 + b[1] * .59 + b[2] * .64) / (Math.hypot(...b) || 1);
      const bend = Math.sin(Math.PI * m);
      for (let j = 0; j < 3; j++) out[k + j] = from[k + j] + (b[j] - from[k + j]) * m + (seed[s + j] - .5) * bend * .34 + (j === 2 ? bend * .55 : 0);
      out[k + 3] = from[k + 3] + (light - from[k + 3]) * m;
    }
    return out;
  }
  function show(name, origin) {
    wanted = name;
    if (!shapes[name]) { load(name)?.then(() => { if (wanted === name && shapes[name]) show(name); }); return; }
    if (name === current && !origin) return;
    const now = clock();
    from = origin || capture(now);
    to = shapes[name];
    toSpin = Number(name === 'logo');
    current = name;
    started = now;
    sendFrom(from);
    sendTo(to);
  }

  // ── Onde ele fica na tela ──
  let held = null, active = null, listener = () => {};
  const place = { x: innerWidth / 2, y: innerHeight / 2, size: Math.min(innerWidth, innerHeight) * .3, dim: 0 };
  const mouse = { x: -999, y: -999, tx: -999, ty: -999, lookX: 0, lookY: 0 };
  const pulse = { x: 0, y: 0, at: -1e9 };
  const visible = el => { const r = el?.getBoundingClientRect(); return r?.width && r.height ? r : null; };

  function choose() {
    const middle = innerHeight / 2;
    let best = null, least = Infinity;
    for (const el of document.querySelectorAll('[data-shape]')) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue; // passo escondido do editor
      const gap = r.top > middle ? r.top - middle : r.bottom < middle ? middle - r.bottom : 0;
      if (gap < least) { least = gap; best = el; }
    }
    if (best === active && best?.dataset.shape === wanted) return;
    const moved = best !== active;
    active = best;
    if (!best) return;
    show(best.dataset.shape);
    if (moved) listener(best);
    // já deixa pronto o próximo desenho
    const all = [...document.querySelectorAll('[data-shape]')];
    for (const near of all.slice(Math.max(0, all.indexOf(best) - 1), all.indexOf(best) + 3)) load(near.dataset.shape);
  }
  function target() {
    if (held) return held();
    if (!active || active.dataset.shape === 'dust') return { x: innerWidth / 2, y: innerHeight / 2, size: Math.max(innerWidth, innerHeight) * .42, dim: .4 };
    const r = visible(active.querySelector('.slot')) || visible(active.closest('section')?.querySelector('.slot')) || visible(document.querySelector('[data-slot]'));
    if (!r) return { ...place, dim: 0 };
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: Math.min(r.width, r.height) * .42, dim: 1 };
  }

  let ink = [0, 0, 0];
  function readInk() { ink = getComputedStyle(canvas).color.match(/[\d.]+/g).slice(0, 3).map(v => v / 255); }
  readInk();
  new MutationObserver(readInk).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readInk);

  let dpr = 1;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  addEventListener('resize', resize);
  resize();
  addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; if (mouse.tx < -900) { mouse.x = e.clientX; mouse.y = e.clientY; } mouse.tx = e.clientX; mouse.ty = e.clientY; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse.tx = mouse.ty = -999; });
  // Um clique em qualquer lugar solta uma onda. Arrastar o desenho gira ele, e soltar deixa o embalo levar
  const free = { a: 0, b: 0, va: 0, vb: 0, drag: null };
  const root = document.documentElement;
  const near = e => e.pointerType === 'mouse' && place.dim > .8 && Math.hypot(e.clientX - place.x, e.clientY - place.y) < place.size * 1.1 && !e.target.closest('a, button, input, textarea, select, label, summary, p, h1, h2, h3, .chat, .try');
  addEventListener('pointerdown', e => {
    Object.assign(pulse, { x: e.clientX, y: e.clientY, at: clock() });
    if (!calm.matches && e.button === 0 && near(e)) free.drag = { x: e.clientX, y: e.clientY };
  }, { passive: true });
  addEventListener('pointermove', e => {
    if (!free.drag) { root.classList.toggle('can-spin', !calm.matches && near(e)); return; }
    const [dx, dy] = [(e.clientX - free.drag.x) / place.size * 1.3, (e.clientY - free.drag.y) / place.size * 1.3];
    free.a += dx;
    free.b += dy;
    free.va = free.va * .6 + dx * 24;
    free.vb = free.vb * .6 + dy * 24;
    free.drag = { x: e.clientX, y: e.clientY };
  }, { passive: true });
  for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, () => { free.drag = null; });
  document.addEventListener('selectstart', e => { if (free.drag) e.preventDefault(); });
  // A rolagem também empurra o desenho
  let scrolled = scrollY;
  addEventListener('scroll', () => { const d = scrollY - scrolled; scrolled = scrollY; if (!free.drag && !calm.matches) free.va = Math.max(-5, Math.min(5, free.va + Math.max(-90, Math.min(90, d)) * .011)); }, { passive: true });
  function swing(step) {
    if (free.drag) return;
    const home = Math.round(free.a / 6.2832) * 6.2832; // volta para a frente pelo caminho mais curto
    free.va += ((home - free.a) * 7 - free.va * 2.3) * step;
    free.vb += (-free.b * 9 - free.vb * 3) * step;
    free.a += free.va * step;
    free.b += free.vb * step;
  }

  let last = clock(), checked = 0, count = N, slow = 0;
  function draw(now) {
    requestAnimationFrame(draw);
    const step = Math.min(.05, (now - last) / 1000);
    // Computador lento: desenha menos partículas em vez de travar
    if (now - last > 30 && now - last < 200) slow++; else slow = Math.max(0, slow - .5);
    if (slow > 40 && count > 4000) { count = Math.round(count * .65); slow = 0; }
    last = now;
    if (!calm.matches) time += step;
    swing(step);
    if (!held && now - checked > 80) { checked = now; choose(); }
    const goal = target();
    const ease = calm.matches ? 1 : 1 - Math.exp(-step * 7);
    for (const key of ['x', 'y', 'size', 'dim']) place[key] += (goal[key] - place[key]) * ease;
    const follow = 1 - Math.exp(-step * 12);
    mouse.x += (mouse.tx - mouse.x) * follow;
    mouse.y += (mouse.ty - mouse.y) * follow;
    const [lx, ly] = mouse.tx < -900 ? [0, 0] : [mouse.tx / innerWidth - .5, mouse.ty / innerHeight - .5];
    mouse.lookX += (lx - mouse.lookX) * ease * .5;
    mouse.lookY += (ly - mouse.lookY) * ease * .5;
    const sway = calm.matches ? 0 : Math.sin(time * .55) * (toSpin ? .16 : .42);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (place.dim < .01) return;
    gl.uniform1f(uniform.mixed, mixAt(now));
    gl.uniform1f(uniform.toSpin, toSpin);
    gl.uniform1f(uniform.time, time);
    gl.uniform1f(uniform.size, place.size);
    gl.uniform1f(uniform.dpr, dpr);
    gl.uniform1f(uniform.dim, place.dim);
    gl.uniform1f(uniform.pulseAge, calm.matches ? 99 : (now - pulse.at) / 1000);
    gl.uniform2f(uniform.center, place.x, place.y);
    gl.uniform2f(uniform.res, innerWidth, innerHeight);
    gl.uniform2f(uniform.mouse, calm.matches ? -999 : mouse.x, calm.matches ? -999 : mouse.y);
    gl.uniform2f(uniform.pulse, pulse.x, pulse.y);
    gl.uniform2f(uniform.turn, sway + mouse.lookX * .9 + free.a, mouse.lookY * .6 + free.b);
    gl.uniform3f(uniform.ink, ...ink);
    // Desenho pequeno pede menos pontos, ou vira um borrão
    gl.drawArrays(gl.POINTS, 0, Math.round(count * Math.min(1, Math.max(.2, place.size / 230))));
  }
  canvas.addEventListener('webglcontextlost', giveUp);
  requestAnimationFrame(draw);

  return {
    ok: true,
    // hold: a abertura decide onde o desenho fica. release: a página volta a mandar
    hold(where) { held = where; active = null; },
    release() { held = null; },
    scatter() { Object.assign(place, held?.() || {}, { dim: 1 }); show('logo', far); },
    onActive(fn) { listener = fn; if (active) fn(active); },
    wave() { if (place.dim > .1) Object.assign(pulse, { x: place.x, y: place.y, at: clock() }); },
    get shape() { return current; },
  };
})();
