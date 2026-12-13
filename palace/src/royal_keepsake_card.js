// Offline Canvas 2D artwork. All dimensions below are in 2560 × 1440 print pixels.
const W = 2560, H = 1440, TAU = 2 * Math.PI;
const SERIF = '"Baskerville", "Songti SC", "STSong", "Noto Serif SC", Georgia, serif';
const LETTER = '"STKaiti", "Kaiti SC", "KaiTi", "Songti SC", Georgia, serif';
const SCRIPT = '"Snell Roundhand", "Apple Chancery", "STKaiti", "Kaiti SC", "Songti SC", Georgia, serif';

export const POSTCARD_THEMES = Object.freeze([
  { id: 'imperialGold', name: '冬宫巴洛克鎏金典藏', accent: '#ebc784',
    title: '皇家冬宫圣诞庄园', message: '愿今夜冬宫的每一盏灯，都为你照亮回家的路。' },
  { id: 'roseConfession', name: '极光玫瑰金告白信笺', accent: '#efad99',
    title: 'Merry Christmas', message: '你抬头看星星的时候，我偷偷许了愿。明年的初雪，也想和你一起看。' },
  { id: 'waxSealAlbum', name: '复古蜡封圣诞树纪念卡', accent: '#8c1e32',
    title: '冬宫的圣诞夜', message: '把这一夜的雪和树梢上的星光，夹进这封信里。等你拆开，圣诞的钟声刚好响起。' },
].map(Object.freeze));

function stops(gradient, colors) {
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}
function linear(c, x, y, x2, y2, ...colors) {
  return stops(c.createLinearGradient(x, y, x2, y2), colors);
}
function foil(c, x, y, w, h) {
  return linear(c, x, y, x + w, y + h, '#ad793a', '#fff0bd', '#c99850', '#fff6d7',
    '#d4a458', '#fce3a4', '#ae7733', '#fff1c4', '#d4a15c');
}
function stroke(c, color, width) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function rule(c, x, y, x2, y2, color, width = 1.5) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  stroke(c, color, width);
}
function disc(c, x, y, r, fill, edge, width = 1) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (edge) stroke(c, edge, width);
}
function frame(c, inset, color, width) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.strokeRect(inset, inset, W - 2 * inset, H - 2 * inset);
}
function star(c, x, y, r, color) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const d = i % 2 ? r * .29 : r;
    c.lineTo(x + .78 * d * Math.cos(i * TAU / 8), y + d * Math.sin(i * TAU / 8));
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

function snowflake(c, x, y, r, color) {
  c.save();
  c.translate(x, y);
  c.scale(r / 60, r / 60);
  c.lineJoin = c.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.moveTo(0, -8);
    c.lineTo(0, -54);
    c.moveTo(-11, -48);
    c.lineTo(0, -37);
    c.lineTo(11, -48);
    c.moveTo(-14, -35);
    c.lineTo(0, -23);
    c.lineTo(14, -35);
    c.moveTo(0, -18);
    c.lineTo(12, -21);
    c.lineTo(15.59, -9);
    stroke(c, color, 3.5);
    disc(c, 0, -56, 3.6, color);
    star(c, 18, -31, 5, color);
    c.rotate(TAU / 6);
  }
  disc(c, 0, 0, 8, null, color, 3);
  star(c, 0, 0, 5, color);
  c.restore();
}

// Top-left origin, clockwise rotation in radians. Reflect the acanthus stem
// about the diagonal so either edge of the mount can carry the same engraving.
export function drawBaroqueCorner(c, x, y, size, rot = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(size / 200, size / 200);
  c.lineCap = c.lineJoin = 'round';
  const gold = foil(c, 0, 0, 140, 140);
  c.shadowColor = '#130706bb';
  c.shadowBlur = 3;
  for (let side = 0; side < 2; side++) {
    c.save();
    if (side) c.transform(0, 1, 1, 0, 0, 0);
    c.beginPath();
    c.moveTo(5, 5);
    c.lineTo(188, 5);
    c.moveTo(11, 11);
    c.lineTo(131, 11);
    c.bezierCurveTo(154, 11, 152, 36, 136, 32);
    c.bezierCurveTo(126, 29, 132, 19, 137, 24);
    stroke(c, gold, 1.3);
    c.beginPath();
    c.moveTo(190, 5);
    c.bezierCurveTo(148, 6, 149, 49, 108, 42);
    c.bezierCurveTo(76, 36, 92, 7, 109, 19);
    c.bezierCurveTo(122, 28, 105, 38, 102, 28);
    c.moveTo(26, 26);
    c.bezierCurveTo(77, 4, 88, 76, 54, 65);
    c.bezierCurveTo(39, 61, 50, 43, 58, 53);
    c.moveTo(62, 36);
    c.bezierCurveTo(78, 55, 103, 57, 126, 42);
    stroke(c, gold, 2.1);
    c.fillStyle = gold;
    c.beginPath();
    c.moveTo(81, 44);
    c.bezierCurveTo(77, 22, 57, 26, 50, 18);
    c.bezierCurveTo(65, 15, 85, 16, 81, 44);
    c.moveTo(79, 53);
    c.bezierCurveTo(109, 64, 109, 48, 127, 53);
    c.bezierCurveTo(111, 56, 104, 78, 79, 53);
    c.moveTo(32, 32);
    c.bezierCurveTo(43, 27, 50, 37, 56, 40);
    c.bezierCurveTo(46, 44, 40, 42, 32, 32);
    c.fill();
    for (const [a, b, r] of [[102, 28, 3], [58, 53, 3], [155, 34, 2], [162, 28, 1.5], [170, 22, 1]]) {
      disc(c, a, b, r, gold);
    }
    star(c, 194, 5, 6, gold);
    c.restore();
  }
  star(c, 11, 11, 12, '#ffefbf');
  star(c, 78, 78, 9, gold);
  c.restore();
}

// A hand-poured outline, a raised rolled rim and a recessed die with bevels.
// Harmonics keep successive exports identical, even without a texture asset.
export function drawWaxSeal(c, cx, cy, r) {
  c.save();
  c.translate(cx, cy);
  c.scale(r / 100, r / 100);
  c.rotate(-.17);
  function pour(radius, offset, color) {
    c.beginPath();
    for (let i = 0; i < 240; i++) {
      const a = TAU * i / 240;
      const d = radius + 2.7 * Math.sin(5 * a) + 2 * Math.cos(8 * a + 1) +
        1.5 * Math.cos(11 * a) + .75 * Math.sin(19 * a + .5);
      c.lineTo(Math.cos(a) * d, Math.sin(a) * d + offset);
    }
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  c.save();
  c.shadowColor = '#3c071174';
  c.shadowOffsetX = r * .055;
  c.shadowOffsetY = r * .095;
  c.shadowBlur = r * .105;
  pour(97, 3, '#420817');
  c.restore();
  pour(97, 0, linear(c, -60, -80, 48, 86, '#fa9c85', '#b82636', '#580617', '#380719'));
  pour(95, -1, stops(c.createRadialGradient(-24, -29, 7, -6, -5, 104),
    ['#681327', '#790c24', '#520316', '#9b1228', '#e44247', '#770b1d']));
  pour(91, 0, linear(c, -45, -85, 62, 84, '#ff9881', '#bb2036', '#65071f', '#9c172d', '#4a0311'));
  const glint = linear(c, -68, -65, 70, 72, '#ffb290', '#fb6271', '#7b0a1b', '#440219');
  disc(c, 0, 0, 80, '#55061a', glint, 5);
  disc(c, 0, 1, 76, null, '#ed596066', 2);
  disc(c, 0, 0, 73, stops(c.createRadialGradient(24, 26, 4, 0, 0, 75),
    ['#bc3043', '#9c132d', '#790921', '#4c0619']), '#490419', 2);
  for (let i = 0; i < 60; i++) {
    const a = i * TAU / 60;
    const x = 67 * Math.cos(a), y = 67 * Math.sin(a);
    disc(c, x + .5, y + 1.2, 1.95, '#490212');
    disc(c, x, y, 1.7, '#bc2939');
    disc(c, x - .5, y - .6, .84, '#ff9c82');
  }
  const relief = linear(c, -40, -44, 37, 56, '#ffd5a6', '#e57062', '#ffab80', '#da5750');
  disc(c, 0, 1.5, 61, null, '#50051a', 2.3);
  disc(c, 0, 0, 61, null, relief, 1.2);
  snowflake(c, 1, 2.8, 55, '#470717');
  snowflake(c, -.9, -1.1, 55, '#ffbc91');
  snowflake(c, 0, 0, 55, relief);
  c.lineCap = 'round';
  for (const [a, b, d] of [[3.67, 4.02, 88], [4.17, 4.35, 86], [4.56, 4.64, 88], [.72, 1.22, 77]]) {
    c.beginPath();
    c.arc(0, 0, d, a, b);
    stroke(c, '#ffd4a874', 2);
  }
  c.restore();
}

const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null;
function glyphs(text) {
  return segmenter ? Array.from(segmenter.segment(text), part => part.segment) : Array.from(text);
}

const closing = /^[，。、；：！？）》】」』”’…,.!?;:)\]]/u;
const opening = /[（《【「『“‘(\[]$/u;
const word = /[a-zA-Z0-9'’]/;

// Keep explicit breaks, pull a closing mark back with its preceding glyph,
// and prefer a whole Latin word unless that word alone is wider than the box.
function wrap(c, chars, width, limit) {
  const lines = [];
  const fits = s => c.measureText(s).width <= width;
  let start = 0;
  while (start < chars.length && lines.length < limit) {
    let end = start;
    let run = '';
    while (end < chars.length && chars[end] !== '\n' && fits(run + chars[end])) {
      run += chars[end++];
    }
    if (end < chars.length && chars[end] !== '\n') {
      let cut = end;
      while (cut > start && (closing.test(chars[cut]) || opening.test(chars[cut - 1]) ||
        (word.test(chars[cut]) && word.test(chars[cut - 1])))) cut--;
      end = cut > start ? cut : Math.max(start + 1, end);
    }
    lines.push(chars.slice(start, end).join('').trimEnd());
    start = end;
    while (start < chars.length && chars[start] !== '\n' && !chars[start].trim()) start++;
    if (chars[start] === '\n') start++;
  }
  const clipped = start < chars.length;
  if (clipped) {
    const last = glyphs(lines[limit - 1]);
    while (last.length && (!fits(last.join('') + '…') || opening.test(last.at(-1)))) last.pop();
    lines[limit - 1] = last.join('').trimEnd() + '…';
  }
  return { lines, clipped };
}

// Coordinates are the alignment anchor and vertical centre of a fixed text box.
function type(c, text, x, y, width, size, color, {
  face = SERIF, align = 'center', rows = 1, leading = size * 1.34, weight = 400,
} = {}) {
  if (!text) return;
  const chars = glyphs(String(text).trim().replace(/\r\n?/g, '\n').slice(0, 2048));
  c.save();
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  let layout;
  for (const scale of [1, .9, .8]) {
    c.font = weight + ' ' + Math.round(size * scale) + 'px ' + face;
    layout = wrap(c, chars, width, rows);
    if (!layout.clipped) break;
  }
  // Balance centred two-line inscriptions so the final words never sit alone.
  if (align === 'center' && !layout.clipped && layout.lines.length === 2 && !chars.includes('\n')) {
    const half = c.measureText(chars.join('')).width / 2;
    const balanced = wrap(c, chars, Math.min(width, half + size), 2);
    if (!balanced.clipped) layout = balanced;
  }
  const left = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  const height = rows * leading;
  c.beginPath();
  c.rect(left - 4, y - height / 2, width + 8, height);
  c.clip();
  layout.lines.forEach((s, i) => {
    c.fillText(s, x, y + (i - (layout.lines.length - 1) / 2) * leading, width);
  });
  c.restore();
}

// Preserve the source aspect ratio, cropping equally from the two sides.
// Bias vertical cropping towards the top so the tree star stays in view.
function photo(c, src, x, y, w, h) {
  const scale = Math.max(w / src.width, h / src.height);
  const sw = w / scale, sh = h / scale;
  c.drawImage(src, (src.width - sw) / 2, (src.height - sh) * .18, sw, sh, x, y, w, h);
}

function imperial(c, src, card) {
  const gold = foil(c, 0, 0, W, H);
  c.fillStyle = '#0c0c13';
  c.fillRect(0, 0, W, H);
  photo(c, src, 46, 46, W - 92, H - 92);
  c.fillStyle = linear(c, 0, 945, 0, H, '#07071100', '#090c19a6', '#03040bf2');
  c.fillRect(0, 945, W, H - 945);
  c.fillStyle = stops(c.createRadialGradient(1280, 690, 720, 1280, 690, 1410),
    ['#08081500', '#08081515', '#070613b8']);
  c.fillRect(0, 0, W, H);
  frame(c, 14, gold, 3);
  frame(c, 23, '#947041', 1);
  frame(c, 40, gold, 4);
  frame(c, 54, gold, 1.5);
  for (const [i, [x, y]] of [[48, 48], [2512, 48], [2512, 1392], [48, 1392]].entries()) {
    drawBaroqueCorner(c, x, y, 276, i * TAU / 4);
  }

  // The plate has stepped, concave corners and a separate enamel cartouche.
  function plate(inset) {
    const l = 274 + inset, t = 1104 + inset, b = 1354 - inset, r = W - l;
    c.beginPath();
    c.moveTo(l + 56, t);
    c.lineTo(r - 56, t);
    c.quadraticCurveTo(r - 56, t + 32, r - 24, t + 32);
    c.lineTo(r - 24, t + 46);
    c.lineTo(r, t + 46);
    c.lineTo(r, b - 46);
    c.lineTo(r - 24, b - 46);
    c.lineTo(r - 24, b - 32);
    c.quadraticCurveTo(r - 56, b - 32, r - 56, b);
    c.lineTo(l + 56, b);
    c.quadraticCurveTo(l + 56, b - 32, l + 24, b - 32);
    c.lineTo(l + 24, b - 46);
    c.lineTo(l, b - 46);
    c.lineTo(l, t + 46);
    c.lineTo(l + 24, t + 46);
    c.lineTo(l + 24, t + 32);
    c.quadraticCurveTo(l + 56, t + 32, l + 56, t);
    c.closePath();
  }
  plate(0);
  c.fillStyle = linear(c, 0, 1104, 0, 1354, '#503822ec', '#17151aec', '#110f16f2', '#3a2b1deb');
  c.fill();
  stroke(c, gold, 4);
  plate(10);
  stroke(c, '#edcd8aa8', 1.5);
  disc(c, 1280, 1104, 39, '#14121a', gold, 3);
  disc(c, 1280, 1104, 33, null, '#c7985b', 1);
  snowflake(c, 1280, 1104, 27, '#ffe7a9');
  for (const side of [-1, 1]) {
    const x = d => 1280 + side * d;
    rule(c, x(302), 1179, x(461), 1179, gold);
    star(c, x(283), 1179, 10, gold);
    star(c, x(474), 1179, 5, gold);
    rule(c, x(328), 1316, x(635), 1316, gold, 1);
    star(c, x(310), 1316, 7, gold);
    star(c, x(953), 1229, 17, gold);
  }
  type(c, card.title, 1280, 1179, 524, 56, foil(c, 1050, 1160, 468, 26), { weight: 600 });
  type(c, card.date, 655, 1179, 314, 30, '#f3d69e');
  type(c, card.signature, 1940, 1179, 330, 33, '#f3d69e', { face: LETTER });
  // Keep an unusually long salutation from displacing the whole inscription.
  const name = glyphs(card.recipient.trim().replace(/\s+/g, ' ').slice(0, 128));
  const recipient = name.length > 18 ? name.slice(0, 17).join('') + '…' : name.join('');
  const message = recipient ? '致' + recipient + '，' + card.message : card.message;
  type(c, message, 1280, 1256, 1680, 36, '#fff3d9', { face: LETTER, rows: 2, leading: 46 });
  type(c, 'W I N T E R   P A L A C E    ·    C H R I S T M A S', 1280, 1317, 584, 20, '#ebc690');
}

function hearts(c) {
  c.save();
  c.translate(1280, 56);
  const rose = linear(c, 0, -26, 0, 61, '#dc8779', '#fff6da', '#f09e89', '#ffe3bd');
  c.shadowColor = '#400b21';
  c.shadowBlur = 8;
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.beginPath();
    c.moveTo(42, 43);
    c.bezierCurveTo(30, 30, -14, 5, 6, -16);
    c.bezierCurveTo(17, -29, 37, -18, 42, -6);
    c.bezierCurveTo(60, -41, 108, -9, 65, 23);
    c.closePath();
    c.fillStyle = '#9b384d60';
    c.fill();
    stroke(c, rose, 3.2);
    c.beginPath();
    c.moveTo(54, 32);
    c.bezierCurveTo(105, -14, 156, 61, 229, 1);
    c.moveTo(103, 16);
    c.bezierCurveTo(154, 41, 210, 46, 299, -8);
    stroke(c, rose, 2);
    for (const [x, y, r] of [[117, 37, 6], [181, 2, 5], [251, 22, 8], [316, -9, 6]]) {
      star(c, x, y, r, '#fff3d7');
    }
    c.restore();
  }
  snowflake(c, 0, 13, 26, '#fff2d5');
  c.restore();
}

function confession(c, src, card) {
  photo(c, src, 0, 0, W, H);
  c.fillStyle = linear(c, 0, 0, 0, 190, '#421126d6', '#69213b55', '#55172a00');
  c.fillRect(0, 0, W, 190);
  const rose = linear(c, 0, 0, W, 150, '#eea990', '#fff4df', '#cc776c', '#ffe8ce', '#df877b');
  // Two bowed paper edges meet in a shallow point like an envelope flap.
  function flap(offset) {
    c.beginPath();
    c.moveTo(0, 1073 + offset);
    c.bezierCurveTo(327, 1168 + offset, 873, 1093 + offset, 1280, 1151 + offset);
    c.bezierCurveTo(1687, 1093 + offset, 2233, 1168 + offset, W, 1073 + offset);
  }
  flap(0);
  c.lineTo(W, H);
  c.lineTo(0, H);
  c.closePath();
  c.fillStyle = linear(c, 0, 1110, 0, H, '#fff2e9ee', '#fff8edf9', '#f7dace');
  c.fill();
  stroke(c, rose, 6);
  flap(12);
  stroke(c, '#b76a60a6', 1.5);
  frame(c, 21, rose, 4);
  frame(c, 32, '#fff5df', 1.8);
  frame(c, 42, '#d98e7cb8', 1.3);
  hearts(c);
  for (const x of [42, W - 42]) {
    for (const y of [42, H - 42]) {
      disc(c, x, y, 15, '#9e4554', '#ffe2c7', 2);
      star(c, x, y, 12, '#fff2d7');
    }
  }
  const ink = '#73253b';
  type(c, card.title, 541, 1230, 790, 84, ink, { face: SCRIPT, leading: 124 });
  type(c, card.recipient ? '致  ' + card.recipient : 'À   M O N   A M O U R',
    541, 1321, 736, 32, '#994153', { face: LETTER });
  for (const y of [1181, 1354]) rule(c, 996, y, 996, 1268 + Math.sign(y - 1268) * 22, '#bc7b66');
  star(c, 996, 1268, 14, '#a3544e');
  type(c, card.message, 1070, 1242, 1300, 37, '#5b2c35', { face: LETTER, rows: 3, leading: 46, align: 'left' });
  type(c, card.date, 1070, 1346, 490, 29, '#94504a', { align: 'left' });
  type(c, card.signature, 2370, 1342, 745, 42, ink, { face: SCRIPT, align: 'right' });
}

function album(c, src, card) {
  c.fillStyle = linear(c, 0, 0, W, H, '#f7e9d1', '#fffcf2', '#fbf4e6', '#fffdf6', '#eedab9');
  c.fillRect(0, 0, W, H);
  // Fine, repeatable flecks in the stock, never over the photograph.
  c.fillStyle = '#88542117';
  let seed = 1225;
  for (let i = 0; i < 16000; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    c.fillRect((seed >>> 16) % W, (seed & 65535) % H, i % 5 ? 1 : 3, 1);
  }
  const gold = foil(c, 0, 0, W, H);
  frame(c, 32, gold, 3);
  frame(c, 42, '#b48951', 1);
  c.fillStyle = '#2c1821';
  c.fillRect(97, 97, 1686, 1246);
  photo(c, src, 98, 98, 1684, 1244);
  c.strokeStyle = gold;
  c.lineWidth = 5;
  c.strokeRect(85, 85, 1710, 1270);
  c.strokeStyle = '#956932';
  c.lineWidth = 1;
  c.strokeRect(76, 76, 1728, 1288);

  const cx = 2162;
  const ink = '#742237';
  for (const s of [-1, 1]) {
    rule(c, cx + s * 51, 144, cx + s * 224, 144, '#b98645');
    star(c, cx + s * 238, 144, 7, '#a77339');
  }
  snowflake(c, cx, 144, 32, '#a87135');
  type(c, 'C A R T E    P O S T A L E', cx, 220, 550, 28, '#966539');
  type(c, card.title, cx, 307, 564, 57, ink, { weight: 600 });
  rule(c, 1890, 373, 2434, 373, '#b7884c');
  type(c, card.recipient ? '致  ' + card.recipient : '亲爱的你，',
    1894, 434, 538, 38, ink, { face: LETTER, align: 'left' });
  type(c, card.message, 1894, 658, 536, 37, '#422a24',
    { face: LETTER, rows: 8, leading: 48, align: 'left' });
  rule(c, 1890, 876, 2434, 876, '#b7884c');
  type(c, card.date, 1894, 936, 532, 30, '#936032', { align: 'left' });
  type(c, card.signature, 2428, 1003, 530, 44, ink, { face: SCRIPT, align: 'right' });
  drawWaxSeal(c, 2270, 1195, 134);
}

function dateline(date = new Date()) {
  if (!(date instanceof Date)) return String(date ?? '');
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(part => String(part).padStart(2, '0')).join('  ·  ');
}

/**
 * Render synchronously from a freshly drawn Three.js canvas. opts.theme is a
 * POSTCARD_THEMES id. Pass dedication: storybook.getDedication(), or individual
 * recipient, message/letter, sender/signature, title and date (Date or string).
 * For exportKeepsakeZip use the returned canvas's toDataURL('image/png').
 */
export function renderLuxuryPostcard(sourceCanvas, opts = {}) {
  if (!(sourceCanvas?.width > 0 && sourceCanvas.height > 0)) {
    throw new TypeError('明信片需要已绘制且尺寸非零的画布');
  }
  const theme = POSTCARD_THEMES.find(entry => entry.id === opts.theme) ?? POSTCARD_THEMES[0];
  const dedication = opts.dedication ?? {};
  const card = {
    title: opts.title ?? theme.title,
    message: opts.message ?? opts.letter ?? opts.blessing ?? dedication.letter ?? theme.message,
    recipient: opts.recipient ?? dedication.recipient ?? '',
    signature: opts.signature ?? opts.sender ?? dedication.sender ?? '心愿星',
    date: dateline(opts.date),
  };
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  if (theme.id === 'waxSealAlbum') album(c, sourceCanvas, card);
  else if (theme.id === 'roseConfession') confession(c, sourceCanvas, card);
  else imperial(c, sourceCanvas, card);
  return canvas;
}
