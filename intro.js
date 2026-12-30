// Abertura da página inicial: as partículas chegam de fora, formam a logo no centro, o nome aparece
// e tudo se encaixa no lugar enquanto o título sobe. Toca uma vez por visita e qualquer toque pula.
// Não toca para quem pediu menos movimento, nem para quem chega por um link de seção.
const Intro = (() => {
  const SEEN = 'orbbis-intro';
  const HOLD = 2250; // logo e nome no centro
  const FLY = 900; // cada coisa indo para o seu lugar
  const EASE = 'cubic-bezier(.7, 0, .15, 1)';
  const OUT = 'cubic-bezier(.16, 1, .3, 1)';
  const root = document.documentElement;
  const box = document.getElementById('intro');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let timers = [];
  let running = false;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const middle = () => ({ x: innerWidth / 2, y: innerHeight * .43, size: Math.min(innerWidth * .36, innerHeight * .27), dim: 1 });

  // O título sobe palavra por palavra e depois volta a ser texto comum
  function rise(el, delay) {
    const text = el.textContent;
    el.innerHTML = text.split(' ').map(word => `<span class="word"><span>${Site.esc(word)}</span></span>`).join(' ');
    const moves = [...el.querySelectorAll('.word > span')].map((word, i) => word.animate([{ transform: 'translateY(112%) rotate(5deg)' }, { transform: 'none' }], { duration: 1000, delay: delay + i * 70, easing: OUT, fill: 'backwards' }));
    Promise.allSettled(moves.map(m => m.finished)).then(() => { if (el.querySelector('.word')) el.textContent = el.textContent; });
  }
  function reveal(delay) {
    rise(document.querySelector('.hero h1'), delay);
    document.querySelectorAll('.hero .lede, .hero .cta').forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: delay + 420 + i * 110, easing: OUT, fill: 'backwards' }));
  }

  function leave() {
    root.classList.remove('intro-hold');
    box.classList.add('leaving');
    Stage.release();
    const name = box.querySelector('.intro-name');
    const spot = document.querySelector('.top .logo span');
    const a = name.getBoundingClientRect(), b = spot.getBoundingClientRect();
    if (a.width && b.width) {
      name.animate([{ transform: 'none' }, { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width})` }], { duration: FLY, easing: EASE, fill: 'both' });
      spot.animate([{ opacity: 0 }, { opacity: 0 }], { duration: FLY });
    }
    document.querySelectorAll('.top .in > :not(.logo), .top .logo svg').forEach(el => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 450, fill: 'backwards' }));
    reveal(260);
    later(() => stop(true), FLY);
  }
  function stop(finished) {
    if (!running) return;
    running = false;
    timers.forEach(clearTimeout);
    timers = [];
    root.classList.remove('intro-on', 'intro-hold');
    box.className = 'intro';
    box.innerHTML = '';
    for (const type of ['wheel', 'touchmove', 'keydown']) removeEventListener(type, skip);
    Stage.release();
    dispatchEvent(new CustomEvent('orbbis-intro-end', { detail: finished }));
  }
  const skip = () => stop(false);
  function play() {
    if (running || !Stage.ok) return;
    running = true;
    try { sessionStorage.setItem(SEEN, '1'); } catch { /* sem sessionStorage a abertura só não lembra que já tocou */ }
    root.classList.add('intro-on', 'intro-hold');
    box.innerHTML = `<div class="intro-name" aria-hidden="true">${[...'Orbbis'].map((c, i) => `<span style="--d:${950 + i * 65}ms">${c === 'i' ? '<i>i</i>' : c}</span>`).join('')}</div>
      <button class="btn quiet small" type="button">${Site.t('Pular', 'Skip')}</button>`;
    box.onclick = skip;
    for (const type of ['wheel', 'touchmove', 'keydown']) addEventListener(type, skip, { passive: true });
    Stage.hold(middle);
    Stage.scatter();
    later(() => { try { leave(); } catch { stop(false); } }, HOLD);
  }

  let seen = false;
  try { seen = Boolean(sessionStorage.getItem(SEEN)); } catch { seen = true; }
  if (!seen && !calm.matches && !location.hash) play();
  return { get running() { return running; }, get available() { return Stage.ok && !calm.matches; }, replay() { scrollTo({ top: 0, behavior: 'instant' }); play(); } };
})();
