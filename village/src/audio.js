// Offline-capable Web Audio SFX & BGM manager backed by 100% CC0-1.0 GitHub libraries
// (wyzowl/sfx-kit + Robj1925/free-sfx-library: soundkit, VCSO-2-CE, redeclipse-ambience).
// Also supports dragging/uploading any local MP3/M4A/WAV/OGG track as custom BGM!
import bgmUrl from '../assets/audio/magic_town_cc0.mp3';
import bellTreeUrl from '../assets/sfx/bell_tree.mp3';
import cardFlipUrl from '../assets/sfx/card_flip.mp3';
import cathedralBellUrl from '../assets/sfx/cathedral_bell.mp3';
import dingHiUrl from '../assets/sfx/ding_hi.mp3';
import fireCrackleUrl from '../assets/sfx/fire_crackle.mp3';
import fireworkUrl from '../assets/sfx/firework.mp3';
import giftPopUrl from '../assets/sfx/gift_pop.mp3';
import glockenspielUrl from '../assets/sfx/glockenspiel.mp3';
import goldenBellUrl from '../assets/sfx/golden_bell.mp3';
import iceFrostUrl from '../assets/sfx/ice_frost.mp3';
import moonStarUrl from '../assets/sfx/moon_star.mp3';
import orbMagicUrl from '../assets/sfx/orb_magic.mp3';
import riserUrl from '../assets/sfx/riser.mp3';
import shimmerLongUrl from '../assets/sfx/shimmer_long.mp3';
import shimmerMedUrl from '../assets/sfx/shimmer_med.mp3';
import sleighBellUrl from '../assets/sfx/sleigh_bell.mp3';
import whooshUrl from '../assets/sfx/whoosh.mp3';

const SFX_URLS = {
  bell_tree: bellTreeUrl,
  card_flip: cardFlipUrl,
  cathedral_bell: cathedralBellUrl,
  ding_hi: dingHiUrl,
  fire_crackle: fireCrackleUrl,
  firework: fireworkUrl,
  gift_pop: giftPopUrl,
  glockenspiel: glockenspielUrl,
  golden_bell: goldenBellUrl,
  ice_frost: iceFrostUrl,
  moon_star: moonStarUrl,
  orb_magic: orbMagicUrl,
  riser: riserUrl,
  shimmer_long: shimmerLongUrl,
  shimmer_med: shimmerMedUrl,
  sleigh_bell: sleighBellUrl,
  whoosh: whooshUrl,
};

function dataUrlToArrayBuffer(url) {
  const comma = url.indexOf(',');
  const b64 = comma >= 0 ? url.slice(comma + 1) : url;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export function createAudioSystem(silent = false) {
  let ctx = null;
  let masterGain = null;
  const buffers = new Map();
  const decoding = new Map();
  let sfxOn = !silent;
  let musicOn = !silent;
  let bgmEl = null;
  let bgmStarted = false;

  function ensureCtx() {
    if (silent) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.72;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function loadBuffer(name) {
    if (buffers.has(name)) return Promise.resolve(buffers.get(name));
    if (decoding.has(name)) return decoding.get(name);
    const ac = ensureCtx();
    const url = SFX_URLS[name];
    if (!ac || !url) return Promise.resolve(null);
    const p = (async () => {
      try {
        const ab = url.startsWith('data:') ? dataUrlToArrayBuffer(url) : await (await fetch(url)).arrayBuffer();
        const buf = await ac.decodeAudioData(ab.slice(0));
        buffers.set(name, buf);
        return buf;
      } catch {
        return null;
      }
    })();
    decoding.set(name, p);
    return p;
  }

  function preloadAll() {
    if (silent) return;
    ensureCtx();
    Object.keys(SFX_URLS).forEach((k) => loadBuffer(k));
  }

  function play(name, vol = 0.45, rateJitter = 0.04, delaySec = 0) {
    if (silent || !sfxOn) return;
    const ac = ensureCtx();
    if (!ac) return;
    const trigger = (buf) => {
      if (!buf || !sfxOn) return;
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * rateJitter;
      const g = ac.createGain();
      g.gain.value = vol;
      src.connect(g);
      g.connect(masterGain);
      src.start(ac.currentTime + Math.max(0, delaySec));
    };
    const cached = buffers.get(name);
    if (cached) trigger(cached);
    else loadBuffer(name).then(trigger);
  }

  function ensureBgm() {
    if (silent) return null;
    if (!bgmEl) {
      bgmEl = new Audio(bgmUrl);
      bgmEl.loop = true;
      bgmEl.volume = 0.56;
      bgmEl.preload = 'auto';
    }
    return bgmEl;
  }

  function startMusic() {
    if (silent || !musicOn) return;
    const el = ensureBgm();
    if (!el) return;
    bgmStarted = true;
    el.play().catch(() => {});
  }

  function toggleMusic() {
    if (silent) return false;
    musicOn = !musicOn;
    const el = ensureBgm();
    if (el) {
      if (musicOn) { bgmStarted = true; el.play().catch(() => {}); }
      else el.pause();
    }
    return musicOn;
  }

  function toggleSfx() {
    if (silent) return false;
    sfxOn = !sfxOn;
    if (sfxOn) play('ding_hi', 0.28, 0.02);
    return sfxOn;
  }

  let customBgmObjectUrl = null;
  function setCustomMusic(file) {
    if (silent || !file) return '';
    const el = ensureBgm();
    if (!el) return '';
    if (customBgmObjectUrl) URL.revokeObjectURL(customBgmObjectUrl);
    customBgmObjectUrl = URL.createObjectURL(file);
    el.src = customBgmObjectUrl;
    el.currentTime = 0;
    musicOn = true;
    bgmStarted = true;
    el.play().catch(() => {});
    return file.name;
  }

  function restartMusic() {
    if (silent) return;
    const el = ensureBgm();
    if (el && musicOn) { el.currentTime = 0; el.play().catch(() => {}); }
  }

  // Semantic Christmas village sound cues
  const cue = {
    light: () => { preloadAll(); startMusic(); play('riser', 0.34, 0.01); play('bell_tree', 0.44, 0.01, 4.65); play('shimmer_long', 0.36, 0.02, 4.95); },
    orb: () => { play('orb_magic', 0.44, 0.03); play('bell_tree', 0.30, 0.02, 0.08); },
    gift: (kind = 0) => {
      play('gift_pop', 0.42, 0.06);
      const follow = ['glockenspiel', 'golden_bell', 'shimmer_med', 'orb_magic'][kind % 4];
      play(follow, 0.36, 0.04, 0.07);
    },
    santa: () => { play('sleigh_bell', 0.44, 0.03); play('whoosh', 0.24, 0.03, 0.12); },
    santaDrop: () => { play('golden_bell', 0.48, 0.03); play('shimmer_long', 0.36, 0.02, 0.08); },
    santaLand: () => { play('gift_pop', 0.40, 0.04); play('glockenspiel', 0.40, 0.03, 0.06); },
    iceFrost: () => { play('ice_frost', 0.42, 0.05); },
    moonMeteor: () => { play('moon_star', 0.46, 0.02); play('bell_tree', 0.30, 0.02, 0.16); },
    cathedral: () => { play('cathedral_bell', 0.48, 0.02); },
    castle: () => { play('firework', 0.30, 0.05); play('shimmer_med', 0.26, 0.04, 0.22); },
    ferris: () => { play('glockenspiel', 0.36, 0.04); play('shimmer_med', 0.26, 0.03, 0.12); },
    reindeer: () => { play('shimmer_long', 0.34, 0.04); play('ding_hi', 0.28, 0.04, 0.06); },
    brazier: () => { play('fire_crackle', 0.42, 0.04); },
    firework: () => { play('firework', 0.34, 0.06); },
    cardFocus: () => { play('ding_hi', 0.32, 0.04); },
    cardFlip: () => { play('card_flip', 0.40, 0.05); play('ding_hi', 0.22, 0.04, 0.08); },
    morph: () => { play('whoosh', 0.34, 0.04); play('shimmer_med', 0.32, 0.03, 0.08); },
    lanterns: () => { play('shimmer_med', 0.30, 0.04); play('whoosh', 0.22, 0.04); },
    toy: () => { play('glockenspiel', 0.32, 0.06); },
    theme: () => { play('bell_tree', 0.32, 0.02); play('shimmer_med', 0.30, 0.03, 0.06); },
  };

  return {
    cue, play, preloadAll, startMusic, restartMusic, setCustomMusic, toggleMusic, toggleSfx,
    isMusicOn: () => musicOn && (!bgmEl || !bgmEl.paused || !bgmStarted),
    isSfxOn: () => sfxOn,
  };
}
