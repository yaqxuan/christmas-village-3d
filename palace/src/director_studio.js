// Self-contained collapsible「🎬 赏景台」Cinema Director & Postcard Studio overlay UI.
// Injects scoped dark-gold frosted-glass CSS and mounts #studioBtn in #topRight + #directorStudio panel.
import { POSTCARD_THEMES } from './royal_keepsake_card.js';

const STYLE_ID = 'directorStudioStyle';
const POSTCARD_LABELS = { imperialGold: '鎏金冬宫', roseConfession: '玫瑰告白', waxSealAlbum: '火漆蜡封' };

const OUTDOOR_PRESETS = [
  { id: 'hero', icon: '🏛️', label: '皇宫正景', title: '对称首屏正景 · 圣诞树与皇家冬宫主立面' },
  { id: 'cinemaHero', icon: '🎬', label: '电影斜构图', title: '皇家宫殿揭幕斜构图 · 圣诞树左三分 × 六柱门廊与双翼鎏金灯亭' },
  { id: 'bridge', icon: '🌉', label: '凯旋拱桥', title: '南岸凯旋星门与威尼斯玉桥全景' },
  { id: 'gondola', icon: '⛵', label: '星光贡多拉', title: '护城河低角侧视 · 威尼斯拱桥、翼狮、星光贡多拉与西岸莲花水灯' },
  { id: 'aerial', icon: '🏔️', label: '冬宫岛全景', title: '皇家冬宫雪域全景俯瞰' },
  { id: 'waterfall', icon: '🌊', label: '星光冰瀑', title: '西北雪山石桥与 24 米星光冰瀑' },
];

const ROOM_ITEMS = [
  { id: 'ballroom', icon: '👑', label: '宴会厅' },
  { id: 'conservatory', icon: '❄️', label: '水晶花房' },
  { id: 'salon', icon: '🔥', label: '壁炉书房' },
  { id: 'chapel', icon: '⛪', label: '哥特圣殿' },
  { id: 'observatory', icon: '🔭', label: '穹顶天文台' },
  { id: 'clocktower', icon: '🕰️', label: '钟楼' },
  { id: 'treasury', icon: '💎', label: '宝库 · 法贝热冰雪宝库' },
];

const FALLBACK_THEMES = ['暖金冬夜', '极光冰晶', '黑金奢华', '暮蓝黄昏', '晨曦雪霁'];

const THEME_SWATCHES = [
  'linear-gradient(135deg, #f3ba64, #1b3260)',
  'linear-gradient(135deg, #43f0b6, #4b8dff)',
  'linear-gradient(135deg, #e5b75a, #1d1e24)',
  'linear-gradient(135deg, #d8656e, #24387d)',
  'linear-gradient(135deg, #f09d8b, #4a7bc2)',
];

const TREE_DRESSES = [
  { idx: 0, label: '🌲 经典绿金', title: '经典绿金冷杉 · 祖母绿针叶与暖金雕花彩球', tint: '#57b880', glow: '#e8c47a' },
  { idx: 1, label: '❄️ 初雪银霜', title: '初雪银霜冷杉 · 阿尔卑斯厚雪霜针与冰晶银蓝', tint: '#8ec9ff', glow: '#d8eeff' },
  { idx: 2, label: '🌹 玫瑰金高定', title: '玫瑰金高定冷杉 · 香槟粉金微光与高定珠翠', tint: '#f09e96', glow: '#f8c6b4' },
];

const SNOW_LEVELS = [
  { value: 0.45, label: '微雪' },
  { value: 1.0, label: '中雪' },
  { value: 2.2, label: '暴雪' },
];

const QUALITY_TIERS = [
  { id: 'fast', label: '⚡ 流畅', title: '流畅模式 · 优先高帧率，适合轻薄本与移动设备' },
  { id: 'balanced', label: '✨ 均衡', title: '均衡模式 · 桌面默认，60 FPS 稳帧与细腻光影兼得' },
  { id: 'ultra', label: '🎬 极致', title: '极致模式 · 全精度阴影、环境光遮蔽与满载松针' },
];

const STUDIO_CSS = /* css */`
#studioBtn {
  all: unset;
  cursor: pointer;
  height: 34px;
  padding: 0 12px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 12px;
  letter-spacing: 0.04em;
  background: var(--panel, rgba(13, 19, 33, 0.72));
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--stroke, rgba(228, 199, 142, 0.22));
  color: rgba(246, 234, 212, 0.88);
  opacity: 0.80;
  transition: opacity 0.25s, background 0.2s, border-color 0.2s, color 0.2s, transform 0.15s;
  white-space: nowrap;
}
#studioBtn svg {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  stroke: var(--gold, #e3c78e);
  fill: none;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}
#studioBtn:hover {
  opacity: 1;
  background: rgba(227, 199, 142, 0.16);
  border-color: rgba(227, 199, 142, 0.46);
  color: #fff8ea;
}
#studioBtn:active {
  transform: scale(0.95);
}
#studioBtn.open {
  opacity: 1;
  background: rgba(227, 199, 142, 0.24);
  border-color: rgba(227, 199, 142, 0.68);
  color: #fff8eb;
  box-shadow: 0 0 18px rgba(227, 199, 142, 0.20);
}

#directorStudio {
  position: fixed;
  top: 62px;
  right: 18px;
  width: 312px;
  max-width: calc(100vw - 36px);
  max-height: min(416px, calc(100vh - 140px));
  overflow-y: auto;
  overflow-x: hidden;
  z-index: 6;
  box-sizing: border-box;
  border-radius: 18px;
  background: rgba(13, 19, 33, 0.86);
  backdrop-filter: blur(14px) saturate(1.24);
  -webkit-backdrop-filter: blur(14px) saturate(1.24);
  border: 1px solid var(--stroke, rgba(228, 199, 142, 0.28));
  box-shadow: 0 18px 52px rgba(0, 0, 0, 0.60), inset 0 1px 0 rgba(246, 234, 212, 0.14);
  color: var(--text, #f6ead4);
  padding: 10px 13px 11px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translateY(-8px) scale(0.985);
  transform-origin: top right;
  transition: opacity 0.22s ease, transform 0.22s ease, visibility 0.22s ease;
  scrollbar-width: thin;
  scrollbar-color: rgba(227, 199, 142, 0.32) transparent;
}
#directorStudio::-webkit-scrollbar { width: 4px; }
#directorStudio::-webkit-scrollbar-track { background: transparent; }
#directorStudio::-webkit-scrollbar-thumb { background: rgba(227, 199, 142, 0.32); border-radius: 999px; }
#directorStudio.open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translateY(0) scale(1);
}

body.pre #studioBtn,
body.clean #studioBtn,
body.focus #studioBtn {
  opacity: 0 !important;
  pointer-events: none !important;
}
body.pre #directorStudio,
body.clean #directorStudio,
body.focus #directorStudio {
  opacity: 0 !important;
  visibility: hidden !important;
  pointer-events: none !important;
  transform: translateY(-8px) scale(0.985) !important;
}
body.pure #studioBtn,
body.pure #directorStudio {
  display: none !important;
}

#directorStudio .ds-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid rgba(228, 199, 142, 0.14);
}
#directorStudio .ds-title-wrap {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}
#directorStudio .ds-title {
  font-size: 13.5px;
  font-weight: 600;
  color: #fff5e1;
  letter-spacing: 0.05em;
  white-space: nowrap;
}
#directorStudio .ds-sub {
  font-size: 10.5px;
  color: var(--muted, #b7b8c1);
  letter-spacing: 0.02em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
#directorStudio .ds-head-right {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
#directorStudio .ds-kbd {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(228, 199, 142, 0.22);
  color: var(--gold, #e3c78e);
}
#directorStudio .ds-close {
  all: unset;
  cursor: pointer;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: rgba(246, 234, 212, 0.74);
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(228, 199, 142, 0.14);
  transition: background 0.18s, color 0.18s, transform 0.14s;
}
#directorStudio .ds-close:hover {
  background: rgba(227, 199, 142, 0.24);
  color: #fff;
}
#directorStudio .ds-close:active {
  transform: scale(0.92);
}

/* 3-Tab Segmented Luxury Header */
#directorStudio .ds-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(228, 199, 142, 0.14);
}
#directorStudio .ds-tab {
  all: unset;
  cursor: pointer;
  text-align: center;
  padding: 6px 4px;
  border-radius: 9px;
  font-size: 11.5px;
  line-height: 1.25;
  letter-spacing: 0.02em;
  color: rgba(246, 234, 212, 0.72);
  transition: background 0.18s, color 0.18s, box-shadow 0.18s;
  white-space: nowrap;
}
#directorStudio .ds-tab:hover {
  color: #fff8ea;
  background: rgba(227, 199, 142, 0.12);
}
#directorStudio .ds-tab.active,
#directorStudio .ds-tab[aria-selected="true"] {
  background: rgba(227, 199, 142, 0.24);
  color: var(--gold, #e3c78e);
  font-weight: 600;
  box-shadow: inset 0 0 0 1px rgba(227, 199, 142, 0.44);
}
#directorStudio .ds-pane {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
#directorStudio .ds-pane[hidden] {
  display: none !important;
}

#directorStudio .ds-hero-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
#directorStudio .ds-showcase-banner {
  width: 100%;
  padding: 7px 8px;
  border-radius: 12px;
  font-size: 11.2px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: #fff8e8;
  background: linear-gradient(135deg, rgba(227, 194, 122, 0.34), rgba(196, 134, 62, 0.28) 55%, rgba(242, 206, 140, 0.36));
  border: 1px solid rgba(244, 214, 152, 0.58);
  box-shadow: 0 4px 16px rgba(227, 194, 122, 0.16), inset 0 1px 0 rgba(255, 246, 224, 0.32);
}
#directorStudio .ds-showcase-banner:hover {
  background: linear-gradient(135deg, rgba(238, 206, 136, 0.48), rgba(214, 152, 74, 0.42) 55%, rgba(250, 220, 158, 0.50));
  border-color: rgba(255, 232, 180, 0.86);
  color: #fffdf6;
  box-shadow: 0 6px 20px rgba(227, 194, 122, 0.28), inset 0 1px 0 rgba(255, 250, 236, 0.45);
}
#directorStudio .ds-walker-banner {
  width: 100%;
  padding: 7px 6px;
  border-radius: 12px;
  font-size: 11.2px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: #fff7e6;
  background: linear-gradient(135deg, rgba(44, 78, 148, 0.34), rgba(227, 194, 122, 0.30));
  border: 1px solid rgba(232, 204, 146, 0.52);
  box-shadow: 0 4px 14px rgba(18, 36, 74, 0.22), inset 0 1px 0 rgba(255, 246, 224, 0.24);
}
#directorStudio .ds-walker-banner:hover {
  background: linear-gradient(135deg, rgba(58, 98, 178, 0.46), rgba(240, 208, 140, 0.42));
  border-color: rgba(255, 230, 174, 0.84);
  color: #fffdf6;
}
#directorStudio .ds-walker-banner.active {
  background: linear-gradient(135deg, rgba(227, 194, 122, 0.42), rgba(190, 134, 62, 0.36));
  border-color: rgba(255, 230, 172, 0.90);
  color: #fffdf4;
  box-shadow: 0 0 18px rgba(227, 194, 122, 0.28), inset 0 1px 0 rgba(255, 250, 236, 0.42);
}

#directorStudio .ds-sec {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
#directorStudio .ds-label {
  font-size: 10.5px;
  line-height: 14px;
  font-weight: 600;
  color: var(--gold, #e3c78e);
  letter-spacing: 0.06em;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
#directorStudio .ds-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
#directorStudio .ds-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

#directorStudio .ds-btn {
  all: unset;
  cursor: pointer;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 6px 8px;
  border-radius: 10px;
  font-size: 11.5px;
  line-height: 1.25;
  letter-spacing: 0.02em;
  color: rgba(246, 234, 212, 0.88);
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(228, 199, 142, 0.14);
  transition: background 0.18s, border-color 0.18s, color 0.18s, transform 0.13s, box-shadow 0.18s;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
#directorStudio .ds-btn:hover {
  background: rgba(227, 199, 142, 0.18);
  border-color: rgba(227, 199, 142, 0.42);
  color: #fff9ee;
}
#directorStudio .ds-btn:active {
  transform: scale(0.96);
}
#directorStudio .ds-btn.active {
  background: rgba(227, 199, 142, 0.26);
  border-color: rgba(227, 199, 142, 0.72);
  color: #fff8ea;
  font-weight: 600;
  box-shadow: inset 0 1px 0 rgba(255, 240, 205, 0.22);
}

#directorStudio .ds-rooms {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
}
#directorStudio .ds-room-pill {
  padding: 5px 4px;
  border-radius: 999px;
  font-size: 11px;
}
#directorStudio .ds-rooms [data-room="treasury"] {
  grid-column: 1 / -1;
  color: #fff3dc;
  background: linear-gradient(135deg, rgba(40, 72, 148, 0.30), rgba(214, 166, 84, 0.24));
  border-color: rgba(214, 186, 132, 0.42);
  padding: 6px 8px;
}
#directorStudio .ds-rooms [data-room="treasury"].active {
  background: linear-gradient(135deg, rgba(52, 92, 182, 0.44), rgba(227, 199, 142, 0.36));
  border-color: rgba(227, 199, 142, 0.74);
}
#directorStudio .ds-chip-heart {
  background: linear-gradient(135deg, rgba(196, 52, 98, 0.42), rgba(236, 160, 128, 0.30));
  border-color: rgba(250, 186, 176, 0.48);
  color: #fff2ef;
  font-weight: 600;
}
#directorStudio .ds-chip-heart:hover {
  background: linear-gradient(135deg, rgba(214, 62, 112, 0.56), rgba(246, 176, 140, 0.44));
  border-color: rgba(255, 210, 196, 0.76);
}
#directorStudio .ds-chip-gesture {
  grid-column: 1 / -1;
  background: linear-gradient(135deg, rgba(227, 199, 142, 0.22), rgba(112, 168, 216, 0.18));
  border-color: rgba(227, 199, 142, 0.42);
  color: #fff6e4;
  font-weight: 600;
}
#directorStudio .ds-chip-gesture:hover {
  background: linear-gradient(135deg, rgba(236, 208, 152, 0.34), rgba(132, 186, 232, 0.28));
  border-color: rgba(246, 224, 174, 0.72);
}
#directorStudio .ds-theme-pill {
  flex: 1 1 auto;
  padding: 5px 9px;
  border-radius: 999px;
  font-size: 11px;
  gap: 5px;
}
#directorStudio .ds-swatch {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
  border: 1px solid rgba(255, 245, 225, 0.55);
  box-shadow: 0 0 6px rgba(0, 0, 0, 0.35);
}

#directorStudio .ds-pane[data-pane="mood"] {
  gap: 4px;
}
#directorStudio .ds-pane[data-pane="mood"] .ds-sec {
  gap: 3px;
}
#directorStudio .ds-pane[data-pane="mood"] .ds-label {
  font-size: 10px;
  line-height: 13px;
}
#directorStudio .ds-pane[data-pane="mood"] .ds-pills {
  gap: 3.5px;
}
#directorStudio .ds-pane[data-pane="mood"] .ds-theme-pill {
  padding: 2.5px 7.5px;
  font-size: 10.6px;
  line-height: 1.2;
}
#directorStudio .ds-dress-seg {
  display: grid;
  grid-template-columns: 1fr 1fr 1.18fr;
  gap: 4px;
  padding: 2px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(228, 199, 142, 0.16);
}
#directorStudio .ds-dress-seg button {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  text-align: center;
  padding: 3px 2px;
  border-radius: 999px;
  font-size: 10.5px;
  line-height: 13px;
  letter-spacing: 0.01em;
  color: rgba(246, 234, 212, 0.80);
  white-space: nowrap;
  transition: background 0.18s, color 0.18s, box-shadow 0.18s, transform 0.12s;
}
#directorStudio .ds-dress-seg button:hover {
  color: #fffaf0;
  background: rgba(227, 199, 142, 0.14);
}
#directorStudio .ds-dress-seg button:active {
  transform: scale(0.96);
}
#directorStudio .ds-dress-seg button.active {
  color: #fff9ef;
  font-weight: 600;
  background: linear-gradient(135deg, color-mix(in srgb, var(--dress-tint, #e3c78e) 32%, transparent), color-mix(in srgb, var(--dress-glow, #e3c78e) 22%, transparent));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dress-glow, #e3c78e) 68%, transparent), 0 0 10px color-mix(in srgb, var(--dress-tint, #e3c78e) 24%, transparent);
}
#directorStudio .ds-pane[data-pane="mood"] .ds-seg {
  padding: 2px;
}
#directorStudio .ds-pane[data-pane="mood"] .ds-seg button {
  padding: 3px 4px;
  line-height: 13px;
  font-size: 10.8px;
}
#directorStudio .ds-pane[data-pane="mood"] .ds-grid-2 {
  gap: 3.5px;
}
#directorStudio .ds-pane[data-pane="mood"] .ds-grid-2 .ds-btn {
  padding: 3.5px 6px;
  font-size: 10.8px;
  line-height: 1.18;
}
#directorStudio .ds-fps {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
  font-size: 9.8px;
  line-height: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  padding: 1.5px 6px;
  border-radius: 999px;
  color: rgba(246, 234, 212, 0.84);
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(228, 199, 142, 0.28);
  white-space: nowrap;
}
#directorStudio .ds-fps[data-fps-tier="good"] {
  color: #a4f3cf;
  background: rgba(84, 210, 158, 0.14);
  border-color: rgba(110, 224, 176, 0.42);
}
#directorStudio .ds-fps[data-fps-tier="mid"] {
  color: #ffe0a6;
  background: rgba(235, 186, 98, 0.16);
  border-color: rgba(240, 198, 122, 0.44);
}
#directorStudio .ds-fps[data-fps-tier="low"] {
  color: #ffb8b8;
  background: rgba(228, 92, 108, 0.18);
  border-color: rgba(242, 128, 142, 0.46);
}
#directorStudio .ds-quality-seg button[data-quality="fast"].active {
  background: linear-gradient(135deg, rgba(72, 196, 156, 0.28), rgba(114, 216, 192, 0.20));
  box-shadow: inset 0 0 0 1px rgba(132, 234, 198, 0.62);
  color: #ecfff7;
}
#directorStudio .ds-quality-seg button[data-quality="ultra"].active {
  background: linear-gradient(135deg, rgba(232, 182, 96, 0.34), rgba(206, 126, 68, 0.26));
  box-shadow: inset 0 0 0 1px rgba(252, 218, 150, 0.72);
  color: #fffaf0;
}

#directorStudio .ds-seg {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(228, 199, 142, 0.14);
}
#directorStudio .ds-seg button {
  all: unset;
  line-height: 15px;
  cursor: pointer;
  text-align: center;
  padding: 5px 4px;
  border-radius: 8px;
  font-size: 11.5px;
  color: rgba(246, 234, 212, 0.78);
  transition: background 0.18s, color 0.18s, transform 0.12s;
}
#directorStudio .ds-seg button:hover {
  color: #fff;
  background: rgba(227, 199, 142, 0.14);
}
#directorStudio .ds-seg button.active {
  background: rgba(227, 199, 142, 0.28);
  color: #fff8eb;
  font-weight: 600;
  box-shadow: inset 0 0 0 1px rgba(227, 199, 142, 0.54);
}

#directorStudio .ds-chip-celebrate {
  background: linear-gradient(135deg, rgba(182, 46, 76, 0.36), rgba(218, 156, 74, 0.30));
  border-color: rgba(242, 198, 134, 0.38);
}
#directorStudio .ds-chip-celebrate:hover {
  background: linear-gradient(135deg, rgba(196, 54, 86, 0.52), rgba(226, 168, 86, 0.44));
  border-color: rgba(255, 220, 160, 0.64);
}
#directorStudio .ds-chip-wish {
  background: linear-gradient(135deg, rgba(168, 36, 52, 0.40), rgba(220, 152, 66, 0.30));
  border-color: rgba(244, 202, 136, 0.46);
  color: #fff6e5;
}
#directorStudio .ds-chip-wish:hover {
  background: linear-gradient(135deg, rgba(190, 44, 62, 0.56), rgba(236, 170, 82, 0.44));
  border-color: rgba(255, 224, 166, 0.74);
  color: #fffaf0;
}

/* Tab 3 Keepsake Luxury Cards */
#directorStudio .ds-keepsake-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
#directorStudio .ds-postcards button {
  padding: 6px 1px;
  white-space: nowrap;
}
#directorStudio .ds-postcards button::before {
  content: '';
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-right: 5px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 25%, #fff3cf, var(--foil) 55%);
  box-shadow: 0 0 0 1px #ffe4ba55;
}
#directorStudio .ds-postcards button.active {
  background: linear-gradient(135deg, #ffe1ac24, transparent), color-mix(in srgb, var(--foil) 24%, transparent);
  box-shadow: inset 0 0 0 1px var(--foil);
}
#directorStudio .ds-postcards button:focus-visible {
  outline: 2px solid #fff3cf;
  outline-offset: 1px;
}
#directorStudio .ds-keepsake-card {
  all: unset;
  cursor: pointer;
  box-sizing: border-box;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 8px 10px;
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(228, 199, 142, 0.18);
  transition: background 0.18s, border-color 0.18s, transform 0.14s;
}
#directorStudio .ds-keepsake-card:hover {
  background: rgba(227, 199, 142, 0.16);
  border-color: rgba(227, 199, 142, 0.48);
}
#directorStudio .ds-keepsake-card:active {
  transform: scale(0.98);
}
#directorStudio .ds-keepsake-card[data-action="storybook"] {
  background: linear-gradient(135deg, rgba(227, 199, 142, 0.14), rgba(168, 72, 92, 0.12));
  border-color: rgba(227, 199, 142, 0.36);
}
#directorStudio .ds-ks-title {
  font-size: 12.5px;
  font-weight: 600;
  color: #fff6e4;
  letter-spacing: 0.03em;
}
#directorStudio .ds-ks-desc {
  font-size: 11px;
  color: var(--muted, #b7b8c1);
  line-height: 1.35;
}
@media (max-height: 740px) {
  #directorStudio { gap: 7px; padding-block: 10px; }
  #directorStudio .ds-sec, #directorStudio .ds-grid-2 { gap: 5px; }
}
`;

function nearestSnowBucket(lvl) {
  const n = Number(lvl);
  if (!Number.isFinite(n)) return 1.0;
  if (n < 0.72) return 0.45;
  if (n <= 1.55) return 1.0;
  return 2.2;
}

export function createDirectorStudio(opts = {}) {
  const {
    themes = [],
    getThemeIdx,
    onSelectTheme,
    getTreeDress,
    onTreeDress,
    onFlyPreset,
    onEnterRoom,
    getActiveRoom,
    onSnowLevel,
    getSnowLevel,
    onAuroraBurst,
    onCelebrate,
    onToggleMusicBox,
    isMusicBoxOn,
    onOpenWish,
    onOpenStorybook,
    onPostcardThemeChange,
    onSnapshot,
    onExportKeepsake,
    onHeartFirework,
    onTour,
    onGrandShowcase,
    onToggleWalker,
    isWalkerActive,
    onToggleGesture,
    isGestureOn,
    getQuality,
    onQuality,
    initialQuality = 'balanced',
    handleHotkeys = true,
  } = opts;

  // Inject scoped CSS once
  let styleEl = document.getElementById(STYLE_ID);
  let ownsStyle = false;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = STUDIO_CSS;
    document.head.appendChild(styleEl);
    ownsStyle = true;
  }

  // Clean any stale DOM nodes from previous instances
  document.getElementById('studioBtn')?.remove();
  document.getElementById('directorStudio')?.remove();

  // Trigger button inserted cleanly in #topRight right BEFORE #guideBtn
  const studioBtn = document.createElement('button');
  studioBtn.id = 'studioBtn';
  studioBtn.type = 'button';
  studioBtn.title = '赏景台 · 导演与明信片工作室 (K)';
  studioBtn.setAttribute('aria-expanded', 'false');
  studioBtn.setAttribute('aria-controls', 'directorStudio');
  studioBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M8.5 5.5v13M15.5 5.5v13M3.5 10h5M15.5 10h5M3.5 14h5M15.5 14h5"/></svg><span>赏景台</span>`;

  const topRight = document.getElementById('topRight');
  const guideBtn = document.getElementById('guideBtn');
  if (topRight) {
    if (guideBtn && guideBtn.parentNode === topRight) {
      topRight.insertBefore(studioBtn, guideBtn);
    } else {
      topRight.appendChild(studioBtn);
    }
  }

  // Collapsible top-right 3-tab luxury glass panel
  const panel = document.createElement('aside');
  panel.id = 'directorStudio';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', '赏景台 · 导演与明信片工作室');
  panel.setAttribute('aria-hidden', 'true');

  // Header
  const head = document.createElement('div');
  head.className = 'ds-head';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'ds-title-wrap';
  const titleEl = document.createElement('span');
  titleEl.className = 'ds-title';
  titleEl.textContent = '✦ 赏景台';
  const subEl = document.createElement('span');
  subEl.className = 'ds-sub';
  subEl.textContent = '冬宫导演与珍藏';
  titleWrap.append(titleEl, subEl);

  const headRight = document.createElement('div');
  headRight.className = 'ds-head-right';
  const kbdEl = document.createElement('span');
  kbdEl.className = 'ds-kbd';
  kbdEl.textContent = 'K';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ds-close';
  closeBtn.title = '关闭赏景台 (Esc)';
  closeBtn.setAttribute('aria-label', '关闭赏景台');
  closeBtn.textContent = '✕';
  headRight.append(kbdEl, closeBtn);
  head.append(titleWrap, headRight);
  panel.appendChild(head);

  let opened = false;
  let activePreset = 'hero';
  let activeTab = 'views';

  // 3-Tab Switcher Bar
  const TAB_DEFS = [
    { id: 'views', label: '视角与宫殿' },
    { id: 'mood', label: '光影与演出' },
    { id: 'keepsake', label: '珍藏与定制' },
  ];
  const tabBar = document.createElement('div');
  tabBar.className = 'ds-tabs';
  tabBar.setAttribute('role', 'tablist');
  tabBar.setAttribute('aria-label', '赏景台分页');
  const tabBtns = new Map();
  const tabPanes = new Map();

  function setTab(tabId) {
    const target = tabPanes.has(tabId) ? tabId : 'views';
    activeTab = target;
    tabBtns.forEach((btn, id) => {
      const isCur = id === target;
      btn.classList.toggle('active', isCur);
      btn.setAttribute('aria-selected', isCur ? 'true' : 'false');
    });
    tabPanes.forEach((pane, id) => {
      pane.hidden = id !== target;
    });
    panel.dataset.activeTab = target;
    return target;
  }

  TAB_DEFS.forEach(({ id, label }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ds-tab';
    btn.setAttribute('role', 'tab');
    btn.dataset.tab = id;
    btn.dataset.studioTab = id;
    btn.textContent = label;
    btn.addEventListener('click', () => setTab(id));
    tabBtns.set(id, btn);
    tabBar.appendChild(btn);
  });
  panel.appendChild(tabBar);

  function makePane(id) {
    const pane = document.createElement('div');
    pane.className = 'ds-pane';
    pane.setAttribute('role', 'tabpanel');
    pane.dataset.pane = id;
    tabPanes.set(id, pane);
    panel.appendChild(pane);
    return pane;
  }

  function makeSection(labelText) {
    const sec = document.createElement('section');
    sec.className = 'ds-sec';
    const label = document.createElement('div');
    label.className = 'ds-label';
    label.textContent = labelText;
    sec.appendChild(label);
    return sec;
  }

  // ==================== TAB 1: 视角与宫殿 (views) ====================
  const viewsPane = makePane('views');

  // 1.0 👑 七境典藏巡礼 & 🚶 小人自由漫步 (X) 双联快捷横幅（零增高、保持赏景台 <= 416px 零滚动条）
  const heroActionRow = document.createElement('div');
  heroActionRow.className = 'ds-hero-row';

  const grandShowcaseBtn = document.createElement('button');
  grandShowcaseBtn.type = 'button';
  grandShowcaseBtn.className = 'ds-btn ds-showcase-banner';
  grandShowcaseBtn.dataset.action = 'grandShowcase';
  grandShowcaseBtn.title = '44秒全宫七境典藏电影巡礼：室外揭幕 + 六大室内 + 宝库冰晶觉醒 + 告白星河终章 (G)';
  grandShowcaseBtn.textContent = '👑 七境巡礼 (44s)';
  grandShowcaseBtn.addEventListener('click', () => {
    close();
    if (typeof onGrandShowcase === 'function') onGrandShowcase();
    else document.getElementById('btnGrandShowcase')?.click();
  });

  const walkerBtn = document.createElement('button');
  walkerBtn.type = 'button';
  walkerBtn.className = 'ds-btn ds-walker-banner';
  walkerBtn.dataset.action = 'walkMode';
  walkerBtn.title = '化身冬宫小人自由漫步参观 · 像我的世界一样逛遍室外与七大宫殿 (X)';
  walkerBtn.textContent = '🚶 小人自由漫步 (X)';
  walkerBtn.addEventListener('click', () => {
    close();
    if (typeof onToggleWalker === 'function') onToggleWalker();
    else document.getElementById('btnWalk')?.click();
  });

  heroActionRow.append(grandShowcaseBtn, walkerBtn);
  viewsPane.appendChild(heroActionRow);

  // 1.1 明信片机位
  const presetSec = makeSection('明信片机位');
  const presetGrid = document.createElement('div');
  presetGrid.className = 'ds-grid-2';
  const presetBtns = new Map();
  OUTDOOR_PRESETS.forEach(({ id, icon, label, title }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ds-btn';
    btn.dataset.preset = id;
    if (title) btn.title = title;
    btn.textContent = `${icon} ${label}`;
    btn.addEventListener('click', () => {
      activePreset = id;
      onFlyPreset?.(id);
      sync();
    });
    presetBtns.set(id, btn);
    presetGrid.appendChild(btn);
  });
  presetSec.appendChild(presetGrid);
  viewsPane.appendChild(presetSec);

  // 1.2 七大室内直达
  const roomSec = makeSection('七大室内直达');
  const roomWrap = document.createElement('div');
  roomWrap.className = 'ds-rooms';
  const roomBtns = new Map();
  ROOM_ITEMS.forEach(({ id, icon, label }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ds-btn ds-room-pill';
    btn.dataset.room = id;
    btn.textContent = `${icon} ${label}`;
    btn.addEventListener('click', () => {
      activePreset = null;
      onEnterRoom?.(id);
      sync();
    });
    roomBtns.set(id, btn);
    roomWrap.appendChild(btn);
  });
  roomSec.appendChild(roomWrap);
  viewsPane.appendChild(roomSec);

  // ==================== TAB 2: 光影与演出 (mood) ====================
  const moodPane = makePane('mood');

  // 2.1 五境光影主题
  const themeSec = makeSection('五境光影主题');
  const themeWrap = document.createElement('div');
  themeWrap.className = 'ds-pills';
  const themeBtns = [];
  const themeCount = Math.max(themes.length, FALLBACK_THEMES.length);
  for (let i = 0; i < themeCount; i++) {
    const name = themes[i]?.name || FALLBACK_THEMES[i] || `主题 ${i + 1}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ds-btn ds-theme-pill';
    btn.dataset.themeIdx = String(i);
    btn.dataset.theme = String(i);
    const sw = document.createElement('span');
    sw.className = 'ds-swatch';
    sw.style.background = THEME_SWATCHES[i % THEME_SWATCHES.length];
    const tx = document.createElement('span');
    tx.textContent = name;
    btn.append(sw, tx);
    btn.addEventListener('click', () => {
      onSelectTheme?.(i);
      sync();
    });
    themeBtns.push(btn);
    themeWrap.appendChild(btn);
  }
  themeSec.appendChild(themeWrap);
  moodPane.appendChild(themeSec);

  // 2.15 圣诞树高定外观（3 选 1 扫光胶囊切换条）
  let localTreeDress = Number(getTreeDress?.() ?? 0) || 0;
  const dressSec = makeSection('圣诞树高定外观');
  const dressSeg = document.createElement('div');
  dressSeg.className = 'ds-dress-seg';
  dressSeg.setAttribute('role', 'group');
  dressSeg.setAttribute('aria-label', '圣诞树高定外观');
  const dressBtns = [];
  TREE_DRESSES.forEach(({ idx, label, title, tint, glow }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.treeDress = String(idx);
    btn.title = title;
    btn.style.setProperty('--dress-tint', tint);
    btn.style.setProperty('--dress-glow', glow);
    btn.textContent = label;
    btn.addEventListener('click', () => {
      localTreeDress = idx;
      onTreeDress?.(idx);
      sync();
    });
    dressBtns.push(btn);
    dressSeg.appendChild(btn);
  });
  dressSec.appendChild(dressSeg);
  moodPane.appendChild(dressSec);

  // 2.2 降雪与演出控制
  const fxSec = makeSection('降雪与仪式演出');
  const snowSeg = document.createElement('div');
  snowSeg.className = 'ds-seg';
  snowSeg.setAttribute('role', 'group');
  snowSeg.setAttribute('aria-label', '降雪强度');
  const snowBtns = new Map();
  SNOW_LEVELS.forEach(({ value, label }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.snow = String(value);
    btn.textContent = `❄ ${label}`;
    btn.addEventListener('click', () => {
      onSnowLevel?.(value);
      sync();
    });
    snowBtns.set(value, btn);
    snowSeg.appendChild(btn);
  });
  fxSec.appendChild(snowSeg);

  const chipGrid = document.createElement('div');
  chipGrid.className = 'ds-grid-2';

  const heartBtn = document.createElement('button');
  heartBtn.type = 'button';
  heartBtn.className = 'ds-btn ds-chip-heart';
  heartBtn.dataset.action = 'heartFirework';
  heartBtn.title = '极光加冕 · 告白玫瑰金爱心烟花';
  heartBtn.textContent = '❤️ 告白爱心烟花';
  heartBtn.addEventListener('click', () => {
    close();
    onHeartFirework?.();
  });

  const celebrateBtn = document.createElement('button');
  celebrateBtn.type = 'button';
  celebrateBtn.className = 'ds-btn ds-chip-celebrate';
  celebrateBtn.dataset.action = 'celebrate';
  celebrateBtn.textContent = '🎆 全宫交响盛典';
  celebrateBtn.addEventListener('click', () => {
    close();
    onCelebrate?.();
  });

  const wishBtn = document.createElement('button');
  wishBtn.type = 'button';
  wishBtn.className = 'ds-btn ds-chip-wish';
  wishBtn.dataset.action = 'wish';
  wishBtn.textContent = '🏮 写心愿放天灯';
  wishBtn.addEventListener('click', () => {
    close();
    onOpenWish?.();
  });

  const tourBtn = document.createElement('button');
  tourBtn.type = 'button';
  tourBtn.className = 'ds-btn';
  tourBtn.dataset.action = 'tour';
  tourBtn.textContent = '🎬 电影巡游';
  tourBtn.addEventListener('click', () => {
    close();
    if (typeof onTour === 'function') onTour();
    else document.getElementById('btnTour')?.click();
  });

  const auroraBtn = document.createElement('button');
  auroraBtn.type = 'button';
  auroraBtn.className = 'ds-btn';
  auroraBtn.dataset.action = 'aurora';
  auroraBtn.textContent = '🌌 极光爆发';
  auroraBtn.addEventListener('click', () => {
    onAuroraBurst?.();
    sync();
  });

  const musicBoxBtn = document.createElement('button');
  musicBoxBtn.type = 'button';
  musicBoxBtn.className = 'ds-btn';
  musicBoxBtn.dataset.action = 'musicbox';
  musicBoxBtn.textContent = '🎼 宫廷音乐盒';
  musicBoxBtn.addEventListener('click', () => {
    onToggleMusicBox?.();
    sync();
  });

  const gestureBtn = document.createElement('button');
  gestureBtn.type = 'button';
  gestureBtn.className = 'ds-btn ds-chip-gesture';
  gestureBtn.dataset.action = 'gesture';
  gestureBtn.title = '隔空手势控制圣诞树：张手散开 · 握拳聚拢 · 捏合抽照片 · 比耶告白烟花 (H)';
  gestureBtn.textContent = '✋ 手势控制';
  gestureBtn.addEventListener('click', () => {
    close();
    if (typeof onToggleGesture === 'function') onToggleGesture();
    else document.getElementById('btnGesture')?.click();
  });

  chipGrid.append(heartBtn, celebrateBtn, wishBtn, tourBtn, auroraBtn, musicBoxBtn, gestureBtn);
  fxSec.appendChild(chipGrid);
  moodPane.appendChild(fxSec);

  // 2.3 画质性能三档切换 + 实时帧率胶囊 (#studioFps)
  const validQualityIds = new Set(QUALITY_TIERS.map((q) => q.id));
  const initQ = typeof getQuality === 'function' ? getQuality() : initialQuality;
  let localQuality = validQualityIds.has(initQ) ? initQ : 'balanced';

  const qualitySec = document.createElement('section');
  qualitySec.className = 'ds-sec';
  const qualityHead = document.createElement('div');
  qualityHead.className = 'ds-label';
  const qualityTitle = document.createElement('span');
  qualityTitle.textContent = '画质性能';
  const fpsBadge = document.createElement('span');
  fpsBadge.id = 'studioFps';
  fpsBadge.className = 'ds-fps';
  fpsBadge.title = '实时渲染帧率';
  fpsBadge.textContent = '-- FPS';
  qualityHead.append(qualityTitle, fpsBadge);

  const qualitySeg = document.createElement('div');
  qualitySeg.className = 'ds-seg ds-quality-seg';
  qualitySeg.setAttribute('role', 'group');
  qualitySeg.setAttribute('aria-label', '画质性能');
  const qualityBtns = new Map();

  function setQuality(tier) {
    if (!validQualityIds.has(tier)) return localQuality;
    localQuality = tier;
    qualityBtns.forEach((btn, id) => {
      const isCur = id === localQuality;
      btn.classList.toggle('active', isCur);
      btn.setAttribute('aria-pressed', isCur ? 'true' : 'false');
    });
    return localQuality;
  }

  function setFps(fps) {
    const n = Number(fps);
    if (!Number.isFinite(n) || n <= 0) {
      fpsBadge.textContent = '-- FPS';
      fpsBadge.removeAttribute('data-fps-tier');
      return;
    }
    const rounded = Math.round(n);
    fpsBadge.textContent = `${rounded} FPS`;
    fpsBadge.dataset.fpsTier = rounded >= 50 ? 'good' : (rounded >= 36 ? 'mid' : 'low');
  }

  QUALITY_TIERS.forEach(({ id, label, title }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.quality = id;
    btn.title = title;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      setQuality(id);
      onQuality?.(id);
    });
    qualityBtns.set(id, btn);
    qualitySeg.appendChild(btn);
  });
  qualitySec.append(qualityHead, qualitySeg);
  moodPane.appendChild(qualitySec);
  setQuality(localQuality);

  // ==================== TAB 3: 珍藏与定制 (keepsake) ====================
  const keepsakePane = makePane('keepsake');
  const keepsakeSec = makeSection('冬宫典藏与回忆');
  const keepsakeList = document.createElement('div');
  keepsakeList.className = 'ds-keepsake-list';

  function makeKeepsakeCard(action, title, desc, handler, tooltip) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'ds-keepsake-card';
    card.dataset.action = action;
    if (tooltip) card.title = tooltip;
    const tEl = document.createElement('span');
    tEl.className = 'ds-ks-title';
    tEl.textContent = title;
    const dEl = document.createElement('span');
    dEl.className = 'ds-ks-desc';
    dEl.textContent = desc;
    card.append(tEl, dEl);
    card.addEventListener('click', handler);
    return card;
  }

  const storybookBtn = makeKeepsakeCard(
    'storybook',
    '📖 专属回忆录',
    '书写扉页寄语、回看心愿天灯手札与章节导览',
    () => {
      close();
      studioBtn.focus();
      onOpenStorybook?.();
    },
    '专属回忆录 (J)',
  );

  const themeStrip = document.createElement('div');
  themeStrip.className = 'ds-seg ds-postcards';
  themeStrip.setAttribute('role', 'group');
  themeStrip.setAttribute('aria-label', '明信片模板');
  let postcardTheme;
  function setPostcardTheme(id) {
    if (id === postcardTheme || !POSTCARD_THEMES.some(theme => theme.id === id)) return postcardTheme;
    const initial = postcardTheme === undefined;
    postcardTheme = id;
    for (const btn of themeStrip.children) {
      const active = btn.dataset.postcardTheme === id;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    if (!initial) onPostcardThemeChange?.(id);
    return id;
  }
  for (const { id, name, accent } of POSTCARD_THEMES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.postcardTheme = id;
    btn.style.setProperty('--foil', accent);
    btn.title = name;
    btn.textContent = POSTCARD_LABELS[id];
    btn.addEventListener('click', () => setPostcardTheme(id));
    themeStrip.appendChild(btn);
  }
  setPostcardTheme('imperialGold');

  const snapBtn = makeKeepsakeCard(
    'snapshot',
    '📸 导出高清明信片',
    '将此刻的冬宫与扉页寄语印在 2K 明信片上',
    () => {
      onSnapshot?.();
    },
    '按所选模板导出高清明信片',
  );

  const zipBtn = makeKeepsakeCard(
    'keepsake',
    '🎁 导出纪念礼盒 (.zip)',
    '离线打包高清明信片、全部心愿记录与祝福卡片',
    () => {
      onExportKeepsake?.();
    },
    '打包导出纪念礼盒 (.zip)',
  );

  keepsakeList.append(storybookBtn, themeStrip, snapBtn, zipBtn);
  keepsakeSec.appendChild(keepsakeList);
  keepsakePane.appendChild(keepsakeSec);

  document.body.appendChild(panel);
  setTab('views');

  function setOpen(next, tabId) {
    opened = !!next;
    if (opened && tabId) setTab(tabId);
    panel.classList.toggle('open', opened);
    panel.setAttribute('aria-hidden', opened ? 'false' : 'true');
    studioBtn.classList.toggle('open', opened);
    studioBtn.setAttribute('aria-expanded', opened ? 'true' : 'false');
    if (opened) sync();
  }

  function open(tabId) { setOpen(true, tabId); }
  function close() { setOpen(false); }
  function toggle() { setOpen(!opened); }
  function isOpen() { return opened; }
  function getTab() { return activeTab; }
  function getStudioEl() { return panel; }

  function sync() {
    const activeRoom = getActiveRoom?.() || null;
    if (activeRoom) activePreset = null;
    presetBtns.forEach((btn, id) => {
      btn.classList.toggle('active', !activeRoom && activePreset === id);
    });
    roomBtns.forEach((btn, id) => {
      btn.classList.toggle('active', activeRoom === id);
    });
    const tIdx = Number(getThemeIdx?.() ?? 0);
    themeBtns.forEach((btn, i) => {
      btn.classList.toggle('active', i === tIdx);
    });
    const dIdx = typeof getTreeDress === 'function' ? Number(getTreeDress()) : localTreeDress;
    localTreeDress = Number.isFinite(dIdx) ? dIdx : 0;
    dressBtns.forEach((btn, i) => {
      const isCur = i === localTreeDress;
      btn.classList.toggle('active', isCur);
      btn.setAttribute('aria-pressed', isCur ? 'true' : 'false');
    });
    const snowBucket = nearestSnowBucket(getSnowLevel?.() ?? 1.0);
    snowBtns.forEach((btn, val) => {
      btn.classList.toggle('active', val === snowBucket);
    });
    const mbOn = !!isMusicBoxOn?.();
    musicBoxBtn.classList.toggle('active', mbOn);
    musicBoxBtn.setAttribute('aria-pressed', mbOn ? 'true' : 'false');
    const walkOn = !!isWalkerActive?.();
    walkerBtn.classList.toggle('active', walkOn);
    walkerBtn.setAttribute('aria-pressed', walkOn ? 'true' : 'false');
    const gestOn = !!isGestureOn?.();
    gestureBtn.classList.toggle('active', gestOn);
    gestureBtn.setAttribute('aria-pressed', gestOn ? 'true' : 'false');
    if (typeof getQuality === 'function') {
      const q = getQuality();
      if (validQualityIds.has(q)) setQuality(q);
    } else {
      setQuality(localQuality);
    }
  }

  studioBtn.addEventListener('click', () => toggle());
  closeBtn.addEventListener('click', () => close());

  function onKeyDown(e) {
    if (!handleHotkeys || e.defaultPrevented) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
    const cls = document.body.classList;
    if (cls.contains('pre') || cls.contains('pure')) return;
    const k = (e.key || '').toLowerCase();
    if (k === 'k') {
      e.preventDefault();
      e.stopImmediatePropagation();
      toggle();
    } else if (k === 'escape' && opened) {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    }
  }
  window.addEventListener('keydown', onKeyDown, true);

  function dispose() {
    window.removeEventListener('keydown', onKeyDown, true);
    studioBtn.remove();
    panel.remove();
    if (ownsStyle) styleEl?.remove();
  }

  sync();
  return { open, close, toggle, isOpen, sync, setTab, getTab, getStudioEl, dispose,
    setPostcardTheme, getPostcardTheme: () => postcardTheme,
    setQuality, getQuality: () => localQuality, setFps };
}
