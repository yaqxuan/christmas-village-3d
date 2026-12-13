// The host supplies the scene and export actions. Only the dedication outlives this visit.
const STORAGE_KEY = 'xmas_palace_dedication_v1';
const DEFAULTS = {
  recipient: '亲爱的你',
  sender: '冬夜守望者',
  letter: '愿这座雪夜冬宫里的每一盏星光、每一曲冰舞与每一场烟花，都在今夜为你而亮。明年下雪的时候，我还想和你一起看。',
};

const PRESETS = [
  ['恋人', '钟声响到第十二下的时候，我偷偷许了一个愿。想把往后每一场初雪，都看成我们第一次牵手的那一场。圣诞快乐，我的爱人。'],
  ['挚友', '还记得我们踩着新雪，一路笑到路灯熄灭吗？今年先寄你一座会下雪的冬宫。等你有空，老地方见，热可可我请。圣诞快乐！'],
  ['家人', '走过这么多盏灯，最想念的还是家里那一盏。愿窗外有雪，桌上有热汤，你们都平平安安。圣诞快乐，等我回家。'],
];

const TABS = [
  ['cover', '💌 专属扉页'],
  ['guide', '🗺️ 七境导览'],
  ['wishes', '🎁 心愿与纪念盒'],
];

const SILKS = {
  crimson: ['宫廷朱红', '#a81c26', '#e68a38'],
  gold: ['香槟鎏金', '#c68d34', '#fae09b'],
  indigo: ['极光靛蓝', '#163066', '#3294a8'],
};

// Each vignette is drawn on a 120 × 80 plate, like a small gilt engraving.
const CHAPTERS = [
  ['bridge', '🏛️ 凯旋星门与蓝宝石护城河', '穿过星门，听桨尖拨碎一河蓝宝石。', '#274f94',
    '<path d="M1 57h118M30 57V24h60v33M26 24h68v-5H26zM40 19l20-9 20 9M46 57V42a14 14 0 0 1 28 0v15M35 28v25m5 0V28m40 0v25m5 0V28M14 62h30m8 0h50M30 67h42m5 0h14M48 72h24"/>'],
  ['waltz', '⛸️ 镜面冰场双人华尔兹', '借我一支舞，在冰上画两个相连的圆。', '#306c75',
    '<ellipse cx="60" cy="64" rx="54" ry="8"/><ellipse cx="60" cy="64" rx="37" ry="4"/><circle cx="45" cy="21" r="4"/><circle cx="73" cy="17" r="4"/><path d="M18 25l26 5 15-8 14 4 22-16M44 30l4 15-16 9-16-4m32-5 9 17h6M73 26l-3 13-11 9q11 4 23-2l-12-7M68 50l-4 12h6m5-13 22-9 6-9"/>'],
  ['ballroom', '👑 七大皇家奢华室内', '从舞厅到穹顶，沿着烛光慢慢走。', '#843549',
    '<path d="M60 0v18m-6 6 6-6 6 6-6 7zM60 31v29M21 35q4 20 39 3 35 17 39-3M35 29q2 17 25 5 23 12 25-5M21 35v-8m14 2v-8m50 8v-8m14 14v-8M32 46v9m56-9v9M45 45v16m30-16v16M56 64l4-6 4 6-4 6z"/><circle cx="32" cy="56" r="2"/><circle cx="88" cy="56" r="2"/>'],
  ['clocktower', '🕰️ 皇家天文钟楼机械室（全新第6室）', '齿轮轻轻咬合，离圣诞还差一秒。', '#84552a',
    '<circle cx="65" cy="40" r="33"/><circle cx="65" cy="40" r="28" stroke-dasharray="1 3.4" stroke-width="4"/><circle cx="65" cy="40" r="3"/><path d="M65 19v18m3 5 12 6M29 24Q5 39 63 53t43-15M59 22h12M43 40h4m36 0h4M65 58v4"/><circle cx="28" cy="43" r="3"/>'],
  ['waterfall', '🌊 高架石桥24米星光冰瀑', '站在桥下，看银河垂到手心。', '#295f89',
    '<path d="M0 16h120M0 21h120M0 26h120M8 56V36a10 10 0 0 1 20 0v20m6 2V46a26 20 0 0 1 52 0v12m6-2V36a10 10 0 0 1 20 0v20M4 16v-6m16 6v-6m16 6v-6m16 6v-6m16 6v-6m16 6v-6m16 6v-6M40 44v18m4-23v30m6-29v22m5-23v34m5-34v23m6-23v27m6-25v30m6-31v20M18 67h20m42 0h29M30 73h17m17 1h23"/>'],
  ['dawn', '🌅 晨曦雪霁·玫瑰金阿尔卑斯日出', '第一缕玫瑰金，落在你睫毛的雪上。', '#a25555',
    '<circle cx="78" cy="30" r="15"/><path d="M0 68l41-47 19 24 7-7 24 28M19 46l13-6 4 5 5-24 5 18 5-3 9 9M37 70l23-25m18 6 15-16 27 31M78 9V3m15 14 7-7m-2 18h12M8 72h103"/>'],
  ['treasury', '💎 皇家法贝热冰雪宝库（全新第7室）', '轻触彩蛋，一座冬宫在掌心缓缓亮起。', '#2b3f8c',
    '<ellipse cx="60" cy="36" rx="17" ry="23"/><path d="M43 36h34M45 26q15 6 30 0M45 46q15-6 30 0M60 13V6m-4 3 4-4 4 4M50 59h20l4 6H46zM42 65h36v6H42zM28 72h64"/><path d="M60 26l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z"/><path d="M18 18l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM101 12l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5zM96 50l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>'],
];

function escapeHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

const CSS = /* css */`
#storybookDialog {
  --foil: var(--gold, #e8c27a);
  --edge: rgba(232, 194, 122, .26);
  --script: "STKaiti", "Kaiti SC", "Songti SC", Georgia, serif;
  z-index: 8;
  width: min(640px, calc(100vw - 28px));
  max-width: none;
  max-height: min(82vh, 660px);
  box-sizing: border-box;
  padding: 0;
  overflow: hidden;
  color: var(--ivory, #f6ead2);
  background: radial-gradient(ellipse at 50% -24%, #90234066, transparent 61%), rgba(11, 13, 24, .92);
  border: 1px solid #e8c27a70;
  border-radius: 20px;
  backdrop-filter: blur(22px) saturate(1.32);
  -webkit-backdrop-filter: blur(22px) saturate(1.32);
  box-shadow: 0 24px 72px #000b, inset 0 1px #ffe8be35;
}
#storybookDialog[open] { display: flex; flex-direction: column; }
#storybookDialog [hidden], body.clean #storybookDialog, body.pure #storybookDialog { display: none !important; }
#storybookDialog::backdrop { background: #04060ea6; backdrop-filter: blur(4px); }
#storybookDialog * { box-sizing: border-box; min-width: 0; }
#storybookDialog button {
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  color: inherit;
  border-radius: 12px;
  background: #ffffff0b;
  border: 1px solid var(--edge);
  padding: 8px 12px;
  transition: background-color .2s, border-color .2s, box-shadow .2s;
}
#storybookDialog button:hover { background-color: #e8c27a26; border-color: #e8c27aa6; color: #fff8ea; }
#storybookDialog :focus-visible { outline: 2px solid #ffdc90; outline-offset: 2px; }
#storybookDialog .dlg-head {
  position: relative; display: block; flex: none; text-align: center;
  padding: 12px 46px 11px; border: 0; color: var(--foil);
}
#storybookDialog .sb-crest { display: block; width: min(250px, 100%); height: 38px; margin: 0 auto 4px; }
#storybookDialog h1 {
  margin: 0; font: 600 12px/1.5 Georgia, serif; color: #f8db9b;
  letter-spacing: .13em; font-variant: small-caps; text-shadow: 0 0 18px #f5bf5a40;
}
#storybookDialog .dlg-close {
  position: absolute; top: 13px; right: 14px; width: 32px; height: 32px;
  display: grid; place-items: center; padding: 0; border-radius: 50%;
}
#storybookDialog [role=tablist] {
  margin: 0 18px; flex: none; display: grid; grid-template-columns: 1fr 1fr 1.2fr;
  padding: 3px; border-radius: 14px; background: #03051366; border: 1px solid #ffe3aa1c;
}
#storybookDialog [role=tab] { background: transparent; color: #e4d8c4; padding: 9px 2px; border-color: transparent; line-height: 18px; }
#storybookDialog [role=tab][aria-selected=true] {
  color: #ffe4a9; font-weight: 600; background: linear-gradient(115deg, #7e1b35b3, #d89d4d33);
  border-color: #efbe6a77; box-shadow: inset 0 1px #ffebce21;
}
#storybookDialog [role=tabpanel] {
  min-height: 0; padding: 16px 18px 18px; font-size: 13px;
  overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #e8c27a66 transparent;
}
#storybookDialog .sb-paper {
  position: relative; padding: 20px 22px; border: 1px solid #e8c27a88; border-radius: 15px;
  background: radial-gradient(ellipse at 10% 0, #a535424d, transparent 80%), linear-gradient(120deg, #48111fec, #21121cec);
  box-shadow: inset 0 0 32px #14020a77, 0 6px 20px #0003;
}
#storybookDialog .sb-paper::before {
  content: ''; position: absolute; inset: 5px; border-radius: 11px;
  border: 1px solid #ffd78938; pointer-events: none;
}
#storybookDialog .sb-names { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 16px; }
#storybookDialog label { color: #f5d393; }
#storybookDialog .sb-names label { display: flex; align-items: center; white-space: nowrap; }
#storybookDialog :is(input, textarea) {
  width: 100%; font: 17px/28px var(--script); color: #fff4dc; caret-color: #ffdd90;
  padding: 3px 5px; border: 0; border-radius: 0; border-bottom: 1px solid var(--edge);
  background: transparent; user-select: text; -webkit-user-select: text;
}
#storybookDialog textarea {
  display: block; margin-top: 6px; height: 112px; padding-block: 0; resize: none; border: 0;
  background: repeating-linear-gradient(transparent 0 27px, #ffdf971c 27px 28px);
}
#storybookDialog .sb-presets { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 14px; color: #e0c9b3; }
#storybookDialog .sb-presets button, #storybookDialog li button { border-radius: 99px; font-size: 12px; padding: 6px 13px; }
#storybookDialog .sb-primary {
  color: #fff3da; font-weight: 600; border: 1px solid #ffe0ac77;
  background: linear-gradient(120deg, #851633, #b63149 48%, #a96830);
  box-shadow: inset 0 1px #fff1cd38, 0 5px 18px #790e2433;
}
#storybookDialog .sb-primary:hover { box-shadow: inset 0 0 26px #ffda802e, 0 3px 22px #c2304533; }
#storybookDialog [data-action=onCelebrate] { margin-top: 14px; width: 100%; padding: 13px; font-size: 14px; line-height: 1.55; }
#storybookDialog #sb-guide { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
#storybookDialog #sb-guide article:last-child:nth-child(odd) { grid-column: 1 / -1; }
#storybookDialog article {
  isolation: isolate; position: relative; display: flex; flex-direction: column; align-items: start;
  padding: 12px 13px 10px; border: 1px solid var(--edge); border-radius: 14px;
  background: radial-gradient(ellipse at 100% 95%, var(--sky), transparent 78%), #171926;
}
#storybookDialog article svg {
  position: absolute; pointer-events: none; z-index: -1; bottom: 3px; right: 2px; width: 108px;
  color: #ffe19f; opacity: .62; filter: drop-shadow(0 0 5px var(--sky));
}
#storybookDialog h2 { margin: 0; font: 600 15px/21px var(--script); color: #ffebbf; }
#storybookDialog article h2 { font-size: 14px; }
#storybookDialog article p {
  margin: 6px 0 9px; max-width: 72%; font: 13px/18px var(--script);
  color: #efdfcd; text-shadow: 0 1px 4px #000; text-wrap: balance;
}
#storybookDialog article button { margin-top: auto; padding: 5px 10px; line-height: 17px; font-size: 12px; color: #ffdf9a; }
#storybookDialog .sb-log { display: flex; align-items: center; justify-content: space-between; padding: 3px 2px 12px; color: var(--foil); }
#storybookDialog ol { list-style: none; margin: 0; padding: 2px 5px; max-height: min(40vh, 310px); overflow: auto; scrollbar-width: thin; }
#storybookDialog ol:empty { display: none; }
#storybookDialog li {
  display: flex; align-items: center; gap: 10px; padding: 10px 2px; border-bottom: 1px solid #ffe3aa1f;
}
#storybookDialog li span { flex: 1; font: 16px/1.5 var(--script); overflow-wrap: anywhere; user-select: text; }
#storybookDialog li i { width: 12px; height: 12px; border-radius: 50%; border: 1px solid #fada86a6; box-shadow: 0 0 9px #efb55842; }
#storybookDialog li :is(i,button) { flex: none; }
#storybookDialog .sb-empty {
  background: radial-gradient(ellipse at 50% 38%, #a92f3538, transparent 68%), #ffffff04;
  text-align: center; padding: 32px 14px; border: 1px solid var(--edge); border-radius: 14px; font: 16px/1.8 var(--script);
}
#storybookDialog .sb-empty svg { display: block; margin: 0 auto 10px; width: 92px; color: #f5ce7a; filter: drop-shadow(0 0 14px #eb603973); }
#storybookDialog footer { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
#storybookDialog footer button { flex: 1 0 auto; padding: 11px 8px; }
@media (max-width: 580px) {
  #storybookDialog #sb-guide, #storybookDialog .sb-names { grid-template-columns: 1fr; }
  #storybookDialog .sb-names { gap: 6px; margin-bottom: 10px; }
  #storybookDialog [role=tabpanel] { padding: 12px; }
  #storybookDialog [role=tablist] { margin: 0 10px; }
  #storybookDialog [role=tab] { font-size: 12px; }
  #storybookDialog .sb-paper { padding: 15px; }
  #storybookDialog .sb-presets { font-size: 12px; gap: 6px; }
  #storybookDialog .sb-presets button { padding-inline: 9px; }
  #storybookDialog textarea { height: 140px; }
  #storybookDialog ol { max-height: clamp(140px, 82vh - 378px, 282px); }
  #storybookDialog footer { flex-direction: column; }
}
@media (prefers-reduced-motion: no-preference) {
  #storybookDialog {
    opacity: 0; transform: translateY(6px) scale(.99);
    transition: opacity .16s, transform .16s, overlay .16s allow-discrete, display .16s allow-discrete;
  }
  #storybookDialog[open] { opacity: 1; transform: none; }
  @starting-style { #storybookDialog[open] { opacity: 0; transform: translateY(6px) scale(.99); } }
}
`;

const PAGES = /* html */`
  <header class="dlg-head">
    <svg aria-hidden="true" class="sb-crest" viewBox="0 0 250 38" fill="none" stroke="currentColor" stroke-linejoin="round">
      <g id="sb-scroll">
        <path d="M4 21h87c13 0 13-14 4-14-7 0-7 9-2 8m-7 6c-20-1-15-16-5-12 5 3 0 9-3 5M48 21c22 0 21 15 11 12-5-2-2-8 1-6M1 21l4-3 4 3-4 3z"/>
        <path fill="currentColor" d="M29 21q-6-2-9-8 8 1 9 8m12 0q-7 1-11 7 7-1 11-7M65 5l1 5 4 1-4 1-1 5-1-5-4-1 4-1z"/>
      </g>
      <use href="#sb-scroll" transform="translate(250 0) scale(-1 1)"/>
      <path fill="#8c2136" d="M110 28l-5-16 11 8 9-13 9 13 11-8-5 16z"/>
      <path d="M110 31q15 5 30 0M125 16l3 5-3 5-3-5zM125 0v7m-3-4h6"/>
      <circle cx="105" cy="10" r="1.5"/><circle cx="145" cy="10" r="1.5"/>
    </svg>
    <h1 id="sb-title" lang="en">Imperial Winter Palace · Christmas Keepsake</h1>
    <button type="button" class="dlg-close" aria-label="关闭" data-close>✕</button>
  </header>
  <div role="tablist" aria-label="冬宫圣诞纪念册">
    ${TABS.map(([id, label]) => `<button type="button" role="tab" id="sb-tab-${id}" aria-controls="sb-${id}" data-tab="${id}">${label}</button>`).join('')}
  </div>
  <section role="tabpanel" id="sb-cover" aria-labelledby="sb-tab-cover">
    <div class="sb-paper">
      <div class="sb-names">
        <label>致：<input type="text" name="recipient" autocomplete="off"></label>
        <label>来自：<input type="text" name="sender" autocomplete="off"></label>
      </div>
      <label>✦　圣诞夜的一封信<textarea name="letter" rows="4"></textarea></label>
      <div class="sb-presets" role="group" aria-label="一键填入信笺">
        写给
        ${PRESETS.map(([name], i) => `<button type="button" data-preset="${i}">${name}</button>`).join('')}
      </div>
    </div>
    <button type="button" class="sb-primary" data-action="onCelebrate">🎆 立即开启《今夜，为你点亮冬宫》36秒盛典</button>
  </section>
  <section role="tabpanel" id="sb-guide" aria-labelledby="sb-tab-guide" hidden>
    ${CHAPTERS.map(([id, title, caption, color, drawing]) => `
      <article style="--sky:${color}">
        <svg viewBox="0 0 120 80" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg>
        <h2 id="sb-scene-${id}">${title}</h2>
        <p>${caption.replace('，', '，<br>')}</p>
        <button type="button" data-chapter="${id}" aria-describedby="sb-scene-${id}">前往此景 →</button>
      </article>`).join('')}
  </section>
  <section role="tabpanel" id="sb-wishes" aria-labelledby="sb-tab-wishes" hidden>
    <div class="sb-log"><h2>今夜放飞的心愿</h2><span role="status"></span></div>
    <div class="sb-empty">
      <svg aria-hidden="true" viewBox="0 0 92 82" fill="none" stroke="currentColor">
        <path fill="#962235" d="M25 15Q46 5 67 15l-7 43H32z"/>
        <path d="M26 20q20-9 40 0M32 53q14-4 28 0M46 24l3 9 7 2-7 2-3 9-3-9-7-2 7-2zM37 58l9 10 9-10M46 68v9M9 26v10m-5-5h10m64 15v12m-6-6h12M79 6v6m-3-3h6"/>
        <ellipse cx="46" cy="58" rx="14" ry="3" fill="#ffd37a"/>
      </svg>
      第一盏灯，想为谁点亮？<br>放飞后，心愿会留在这一页，直到你离开冬宫。
    </div>
    <ol aria-label="心愿放飞记录"></ol>
    <footer>
      <button type="button" class="sb-primary" data-action="onOpenWish">🏮 写心愿放天灯</button>
      <button type="button" data-action="onPostcard">📸 导出 2K 金框明信片</button>
      <button type="button" data-action="onExportZip">🎁 打包离线纪念礼盒 (.zip)</button>
    </footer>
  </section>`;

// Accept only the three editable string fields, including an intentionally blank line.
function mergeDedication(current, patch) {
  const next = { ...current };
  for (const key of Object.keys(DEFAULTS)) {
    if (typeof patch?.[key] === 'string') next[key] = patch[key];
  }
  return next;
}

/** open('cover' | 'guide' | 'wishes'); dedication = { recipient, sender, letter }. */
export function createStorybookAlbum(opts = {}) {
  let dedication = { ...DEFAULTS };
  if (typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) dedication = mergeDedication(dedication, JSON.parse(stored));
    } catch { /* Unavailable storage or a damaged entry: use the original letter. */ }
  }

  const records = [];
  let dialog, styleEl, observer;
  let disposed = false;

  function syncFields() {
    // Use value, never HTML, so even literal tags remain editable as written.
    for (const field of dialog.querySelectorAll('input, textarea')) {
      if (field.value !== dedication[field.name]) field.value = dedication[field.name];
    }
  }

  function setDedication(patch) {
    dedication = mergeDedication(dedication, patch);
    if (dialog) syncFields();
    if (typeof window !== 'undefined') {
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dedication)); }
      catch { /* Keep the in-memory edits in private or quota-limited contexts. */ }
    }
  }

  function appendRecord({ text, style }, index) {
    const [label, start, end] = SILKS[style];
    dialog.querySelector('ol').insertAdjacentHTML('beforeend', `
      <li>
        <i role="img" aria-label="${label}" title="${label}" style="background:linear-gradient(135deg,${start},${end})"></i>
        <span id="sb-wish-${index}">${escapeHtml(text)}</span>
        <button type="button" data-relaunch="${index}" aria-describedby="sb-wish-${index}">再次放飞</button>
      </li>`);
  }

  function syncCount() {
    dialog.querySelector('.sb-empty').hidden = records.length !== 0;
    dialog.querySelector('[role=status]').textContent = `共 ${records.length} 盏天灯`;
  }

  function addWishRecord(text, style = 'crimson') {
    if (typeof text !== 'string' || !text.trim()) return;
    const record = {
      text: text.trim(),
      style: typeof style === 'string' && Object.hasOwn(SILKS, style) ? style : 'crimson',
    };
    records.push(record);
    if (dialog) {
      appendRecord(record, records.length - 1);
      syncCount();
    }
  }

  function selectTab(id) {
    const tabs = Array.from(dialog.querySelectorAll('[role=tab]'));
    const selected = tabs.find(tab => tab.dataset.tab === id) || tabs[0];
    for (const tab of tabs) {
      const active = tab === selected;
      tab.tabIndex = active ? 0 : -1;
      tab.setAttribute('aria-selected', String(active));
      dialog.querySelector('#' + tab.getAttribute('aria-controls')).hidden = !active;
    }
    return selected;
  }

  function handleKey(event) {
    event.stopPropagation();
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    const index = TABS.findIndex(([id]) => id === event.target.dataset.tab);
    if (index < 0) return;
    const count = TABS.length;
    let next;
    switch (event.key) {
      case 'ArrowLeft': next = (index + count - 1) % count; break;
      case 'ArrowRight': next = (index + 1) % count; break;
      case 'Home': next = 0; break;
      case 'End': next = count - 1; break;
      default: return;
    }
    event.preventDefault();
    selectTab(TABS[next][0]).focus();
  }

  function handleClick(event) {
    if (event.target === dialog) {
      // Light dismiss fallback for engines predating closedby="any".
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) close();
      return;
    }
    const button = event.target.closest('button');
    if (!button) return;
    const { tab, preset, chapter, relaunch, action } = button.dataset;
    if (tab) {
      selectTab(tab).focus();
    } else if (preset !== undefined) {
      setDedication({ letter: PRESETS[preset][1] });
      dialog.querySelector('textarea').scrollTop = 0;
    } else {
      // Keep the gesture synchronous for downloads, audio and the next modal.
      close();
      if (chapter) opts.onChapter?.(chapter);
      else if (relaunch !== undefined) {
        const { text, style } = records[relaunch];
        opts.onReLaunchWish?.(text, style);
      } else if (action) opts[action]?.();
    }
  }

  function mount() {
    styleEl = document.createElement('style');
    styleEl.id = 'storybookAlbumStyle';
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);
    dialog = document.createElement('dialog');
    dialog.id = 'storybookDialog';
    dialog.className = 'sheet';
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('aria-labelledby', 'sb-title');
    dialog.innerHTML = PAGES;
    syncFields();
    records.forEach(appendRecord);
    syncCount();
    dialog.addEventListener('input', event => {
      const { name, value } = event.target;
      if (Object.hasOwn(DEFAULTS, name)) setDedication({ [name]: value });
    });
    dialog.addEventListener('click', handleClick);
    dialog.addEventListener('keydown', handleKey);
    document.body.appendChild(dialog);

    // A visually hidden modal would otherwise leave the entire palace inert.
    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(() => {
        if (document.body.matches('.pure, .clean')) close();
      });
      observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
  }

  function isOpen() {
    return !!dialog?.hasAttribute('open');
  }

  function open(tab = 'cover') {
    if (disposed || typeof document === 'undefined' || !document.body ||
        document.body.matches('.pure, .clean')) return false;
    if (!dialog) mount();
    const selected = selectTab(tab);
    if (!isOpen()) {
      if (dialog.showModal) dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    selected.focus();
    return true;
  }

  function close() {
    if (!isOpen()) return;
    if (dialog.close) dialog.close();
    else dialog.removeAttribute('open');
  }

  function dispose() {
    disposed = true;
    observer?.disconnect();
    close();
    dialog?.remove();
    styleEl?.remove();
    dialog = styleEl = observer = null;
  }

  return {
    open, close, isOpen,
    toggle() {
      if (!isOpen()) return open();
      close();
      return false;
    },
    getDedication: () => ({ ...dedication }),
    setDedication,
    addWishRecord,
    getWishRecords: () => records.map(record => ({ ...record })),
    dispose,
  };
}
