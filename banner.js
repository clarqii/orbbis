// O banner com a foto e o nome da pessoa, em SVG. O editor mostra este desenho na prévia,
// e o ZIP leva a mesma função para o bot transformar em imagem. Por isso ela não usa nada de fora.
function orbbisBanner() {
  const W = 1000, H = 320;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  // A fonte do banner só tem letras latinas. Letras enfeitadas viram normais, e o que sobrar sai
  const clean = v => String(v ?? '').normalize('NFC').replace(/[^\x20-\u024f]/gu, c => c.normalize('NFKC')).replace(/[^\x20-\x7e\u00a1-\u024f\u1e00-\u1eff\u2010-\u2026]/g, '').replace(/\s+/g, ' ').trim();
  const nameFor = (shown, username) => { const name = clean(shown); return (name.match(/[\p{L}\p{N}]/gu) || []).length > 1 ? name : clean(username); };

  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const mix = (hex, to, much) => `#${rgb(hex).map(v => Math.round(v + (to - v) * much).toString(16).padStart(2, '0')).join('')}`;
  const isLight = hex => { const [r, g, b] = rgb(hex).map(v => (v / 255) ** 2.2); return .2126 * r + .7152 * g + .0722 * b > .42; };

  // Largura aproximada do texto, para o nome comprido diminuir em vez de sair do banner
  const width = (text, size) => [...text].reduce((sum, c) => sum + (/[WMwm@%]/.test(c) ? .92 : /[ilIj.,:;'!| ]/.test(c) ? .31 : /[A-Z0-9]/.test(c) ? .69 : .58), 0) * size;
  const fit = (text, size, min, max) => { while (size > min && width(text, size) > max) size -= 2; while (width(text, size) > max) text = `${text.replace(/\u2026$/, '').slice(0, -1).trimEnd()}\u2026`; return [text, size]; };

  const STYLES = {
    plain: c => `<rect width="${W}" height="${H}" fill="${c}"/><circle cx="880" cy="330" r="250" fill="${mix(c, isLight(c) ? 255 : 0, .16)}"/><circle cx="960" cy="40" r="120" fill="${mix(c, isLight(c) ? 0 : 255, .1)}"/>`,
    waves: c => `<rect width="${W}" height="${H}" fill="${c}"/>${[.12, .24, .36].map((much, n) => { const y = 170 + n * 52; return `<path d="M0 ${y + 40}C170 ${y - 50} 330 ${y + 110} 520 ${y + 34}S850 ${y - 70} ${W} ${y + 14}V${H}H0Z" fill="${mix(c, isLight(c) ? 255 : 0, much)}"/>`; }).join('')}`,
    dots: c => { let out = `<rect width="${W}" height="${H}" fill="${c}"/><g fill="${mix(c, isLight(c) ? 0 : 255, .24)}">`; for (let x = 0; x < 24; x++) for (let y = 0; y < 13; y++) { const r = (x / 23) ** 2 * 10 * (1 - Math.abs(y - 6) / 13); if (r > .8) out += `<circle cx="${430 + x * 25}" cy="${10 + y * 25}" r="${r.toFixed(1)}"/>`; } return `${out}</g>`; },
    orbits: c => `<rect width="${W}" height="${H}" fill="#141416"/><g fill="none" stroke="${c}" stroke-width="3">${[[196, 70, -20], [150, 146, 24], [92, 40, 58]].map(([rx, ry, turn], n) => `<ellipse cx="850" cy="160" rx="${rx}" ry="${ry}" transform="rotate(${turn} 850 160)" opacity="${.9 - n * .25}"${n ? ` stroke-dasharray="${n * 6} ${8 + n * 4}"` : ''}/>`).join('')}</g><circle cx="850" cy="160" r="26" fill="${c}"/><circle cx="666" cy="227" r="9" fill="${c}"/><circle cx="964" cy="65" r="7" fill="${c}"/>`,
  };

  // photo e background: endereço da imagem no site, ou os dados dela no bot. bar vai de 0 a 1
  function svg({ id = '', style, color, background, photo, top, name, bottom, bar }) {
    const tone = /^#[0-9a-f]{6}$/i.test(color || '') ? color.toLowerCase() : '#7c3aed';
    const dark = background || style === 'orbits' || !isLight(tone);
    const ink = dark ? '#ffffff' : '#141416';
    const hasBar = Number.isFinite(bar);
    const [bigName, size] = fit(clean(name), 84, 44, 620);
    const [over] = fit(clean(top), 36, 36, 620), [under] = fit(clean(bottom), 36, 36, 620);
    const y = hasBar ? 142 : 178;
    const text = (at, px, weight, value, more = '') => (value ? `<text x="320" y="${at}" font-family="Host Grotesk" font-size="${px}" font-weight="${weight}" fill="${ink}"${more}>${esc(value)}</text>` : '');
    const image = (href, box) => `<image href="${esc(href)}" ${box} preserveAspectRatio="xMidYMid slice"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><clipPath id="face${id}"><circle cx="170" cy="160" r="100"/></clipPath><linearGradient id="shade${id}"><stop offset="0" stop-color="#000" stop-opacity=".72"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient></defs>${
      background ? `<rect width="${W}" height="${H}" fill="#141416"/>${image(background, `width="${W}" height="${H}"`)}<rect width="${W}" height="${H}" fill="url(#shade${id})"/>` : (STYLES[style] || STYLES.plain)(tone)
    }<circle cx="170" cy="160" r="110" fill="${ink}"/><circle cx="170" cy="160" r="100" fill="${mix(tone, 0, .45)}"/>${
      photo ? `<g clip-path="url(#face${id})">${image(photo, 'x="70" y="60" width="200" height="200"')}</g>` : `<text x="170" y="196" text-anchor="middle" font-family="Host Grotesk" font-size="104" font-weight="700" fill="#ffffff">${esc((clean(name)[0] || '?').toUpperCase())}</text>`
    }${text(y - size * .72 - 24, 36, 500, over, ' fill-opacity=".86"')}${text(y, size, 700, bigName, ' letter-spacing="-1.5"')}${text(hasBar ? 266 : y + 58, 36, 500, under, ' fill-opacity=".86"')}${
      hasBar ? `<rect x="320" y="184" width="620" height="28" rx="14" fill="${ink}" fill-opacity=".24"/><rect x="320" y="184" width="${Math.max(28, 620 * Math.min(Math.max(bar, 0), 1)).toFixed(1)}" height="28" rx="14" fill="${background || style === 'orbits' ? mix(tone, 255, isLight(tone) ? 0 : .3) : ink}"/>` : ''
    }</svg>`;
  }
  return { svg, clean, nameFor };
}
// O banner.js que vai no ZIP
const BANNER_SOURCE = `// Desenha o banner com a foto e o nome da pessoa. Usado pelo index.js\nmodule.exports = (${orbbisBanner.toString().replace(/\r\n/g, '\n')})();\n`;
if (typeof module !== 'undefined') module.exports = { orbbisBanner, BANNER_SOURCE };
