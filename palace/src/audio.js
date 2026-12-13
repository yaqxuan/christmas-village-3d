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

// Some embedded WebKit hosts expose Web Audio but no MP3 decoder. Cache a
// short mono substitute only for the three samples used by spatial ambience.
function ambienceFallback(ac, name) {
  if (!['fire_crackle','golden_bell','sleigh_bell'].includes(name)) return null;
  const rate = ac.sampleRate;
  const buffer = ac.createBuffer(1, Math.ceil(rate*1.5), rate);
  const data = buffer.getChannelData(0);
  if (name === 'fire_crackle') {
    let ember = 0, rumble = 0;
    const decay = Math.exp(-110/rate);
    for (let i = 0; i < data.length; i++) {
      const noise = Math.random()*2-1;
      rumble += 0.09*(noise-rumble);
      ember = Math.random() < 18/rate ? 0.28+Math.random()*0.43 : ember*decay;
      data[i] = rumble + noise*ember;
    }
  } else {
    const sleigh = name === 'sleigh_bell';
    const notes = sleigh ? [1318,1760,1568] : [784];
    notes.forEach((hz,k) => {
      const offset = Math.floor(k*0.13*rate);
      for (let i = offset; i < data.length; i++) {
        const t = (i-offset)/rate, phase = 2*Math.PI*hz*t;
        const gain = Math.min(1,300*t)*Math.exp(-(sleigh ? 8 : 4)*t);
        data[i] += gain*(0.24*Math.sin(phase) + 0.08*Math.sin(2.71*phase));
      }
    });
  }
  return buffer;
}

export function createAudioSystem(silent = false) {
  let ctx = null;
  let masterGain = null;
  let sfxBus = null;
  let sfxGeneration = 0;
  const samples = new Set();
  const buffers = new Map();
  const decoding = new Map();
  let sfxOn = !silent;
  let musicOn = !silent;
  let bgmEl = null;
  let bgmStarted = false;

  function ensureCtx() {
    if (silent) return null;
    if (!ctx) {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.72;
      masterGain.connect(ctx.destination);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = sfxOn ? 1 : 0;
      sfxBus.connect(masterGain);
      ctx.addEventListener?.('statechange', () => {
        if (ctx && ctx.state === 'running' && sfxOn && !silent) ensureOutdoorAmbience();
      });
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (ctx.state === 'running' && sfxOn && !silent) ensureOutdoorAmbience();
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
        const fallback = ambienceFallback(ac,name);
        if (fallback) buffers.set(name,fallback);
        return fallback;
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

  function play(name, vol = 0.45, rateJitter = 0.04, delaySec = 0, destination = null) {
    if (silent || !sfxOn) return;
    const ac = ensureCtx();
    if (!ac) return;
    const generation = sfxGeneration;
    const trigger = (buf) => {
      if (!buf || !sfxOn || generation !== sfxGeneration) return;
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * rateJitter;
      const g = ac.createGain();
      g.gain.value = vol;
      src.connect(g);
      g.connect(destination ?? sfxBus);
      samples.add(src);
      src.onended = () => {
        samples.delete(src);
        src.disconnect();
        g.disconnect();
      };
      src.start(ac.currentTime + Math.max(0, delaySec));
    };
    const cached = buffers.get(name);
    if (cached) trigger(cached);
    else loadBuffer(name).then(trigger);
  }

  // Use the existing context's listener. No audio graph is allocated by the frame
  // loop before the first user gesture, or at all in silent captures.
  let ambience = null;
  let indoorAcoustic = false;
  let outdoorAmbience = null;

  function rampGain(param, target, durationSec) {
    if (!param || !ctx) return;
    const now = ctx.currentTime;
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else {
      const cur = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(cur, now);
    }
    param.linearRampToValueAtTime(target, now + Math.max(0.005, durationSec));
  }

  // Procedural ultra-soft alpine snow-wind & sparse distant sleigh-bell layer.
  // Routed strictly through sfxBus with an extra mute gate (muted => 0) and
  // created ONLY after Web Audio is unlocked (ctx.state === 'running').
  function createOutdoorAmbience() {
    if (silent || !sfxOn || !ctx || ctx.state !== 'running' || !sfxBus) return null;
    if (typeof ctx.createBiquadFilter !== 'function' || typeof ctx.createBuffer !== 'function') return null;

    const ac = ctx;
    const now = ac.currentTime;

    const acousticGain = ac.createGain();
    const initialAcoustic = indoorAcoustic ? 0.10 : 1.0;
    acousticGain.gain.setValueAtTime(initialAcoustic, now);

    const muteGain = ac.createGain();
    muteGain.gain.setValueAtTime(0, now);
    muteGain.gain.linearRampToValueAtTime(sfxOn ? 1.0 : 0.0, now + 0.8);

    acousticGain.connect(muteGain);
    muteGain.connect(sfxBus);

    // 6-second seamless brown/pink-weighted noise buffer (zero harsh high-frequency white noise)
    const rate = ac.sampleRate || 44100;
    const len = Math.max(rate, Math.floor(rate * 6));
    const windBuf = ac.createBuffer(1, len, rate);
    const data = windBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.9965 * b0 + white * 0.042;
      b1 = 0.9820 * b1 + white * 0.068;
      b2 = 0.9200 * b2 + white * 0.045;
      data[i] = (b0 + b1 * 0.65 + b2 * 0.35) * 0.48;
    }
    // Smooth cosine crossfade across the loop wrap seam so looping is completely click-free
    const fadeSamples = Math.min(Math.floor(rate * 0.35), Math.floor(len * 0.15));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const w = 0.5 - 0.5 * Math.cos(Math.PI * t);
      const tailIdx = len - fadeSamples + i;
      data[i] = data[i] * w + data[tailIdx] * (1 - w);
    }

    const windSrc = ac.createBufferSource();
    windSrc.buffer = windBuf;
    windSrc.loop = true;

    // Cascaded bandpass + lowpass removes all hiss, leaving a velvety alpine snow breeze
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 340;
    bp.Q.value = 1.65;

    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 660;
    lp.Q.value = 0.7;

    const windGain = ac.createGain();
    windGain.gain.value = 0.036;

    // Sub-audio breathing LFOs for gentle mountain gusts
    const freqLfo = ac.createOscillator();
    freqLfo.type = 'sine';
    freqLfo.frequency.value = 0.085;
    const freqDepth = ac.createGain();
    freqDepth.gain.value = 88;
    freqLfo.connect(freqDepth).connect(bp.frequency);

    const ampLfo = ac.createOscillator();
    ampLfo.type = 'sine';
    ampLfo.frequency.value = 0.058;
    const ampDepth = ac.createGain();
    ampDepth.gain.value = 0.011;
    ampLfo.connect(ampDepth).connect(windGain.gain);

    windSrc.connect(bp).connect(lp).connect(windGain).connect(acousticGain);
    windSrc.start(now);
    freqLfo.start(now);
    ampLfo.start(now);

    return {
      acousticGain,
      muteGain,
      targetGain: initialAcoustic,
      activeBells: new Set(),
      nextDistantBell: now + 4.0 + Math.random() * 4.5,
    };
  }

  function ensureOutdoorAmbience() {
    if (silent || !sfxOn || !ctx || ctx.state !== 'running') return null;
    outdoorAmbience ??= createOutdoorAmbience();
    return outdoorAmbience;
  }

  function triggerDistantSleighBell(out) {
    if (silent || !sfxOn || !ctx || ctx.state !== 'running' || !out) return;
    const ac = ctx;
    const base = ac.currentTime + 0.02;
    const notes = [2093.0, 2637.02, 3135.96];
    const count = Math.random() < 0.45 ? 3 : 2;
    const panPos = (Math.random() * 2 - 1) * 0.58;
    for (let i = 0; i < count; i++) {
      const f = notes[(i + Math.floor(Math.random() * 2)) % notes.length];
      const t = base + i * (0.14 + Math.random() * 0.05);
      const decay = 0.95 + Math.random() * 0.35;
      for (const [ratio, peak] of [[1.0, 0.0085], [2.756, 0.0024]]) {
        const osc = ac.createOscillator();
        const amp = ac.createGain();
        osc.type = 'sine';
        osc.frequency.value = f * ratio;
        amp.gain.setValueAtTime(0, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.014);
        amp.gain.exponentialRampToValueAtTime(0.00001, t + decay);
        osc.connect(amp);
        let stereo = null;
        if (ac.createStereoPanner) {
          stereo = ac.createStereoPanner();
          stereo.pan.value = panPos;
          amp.connect(stereo).connect(out.acousticGain);
        } else amp.connect(out.acousticGain);
        out.activeBells.add(osc);
        osc.onended = () => {
          out.activeBells.delete(osc);
          try { amp.disconnect(); } catch {}
          try { stereo?.disconnect(); } catch {}
        };
        osc.start(t);
        osc.stop(t + decay + 0.02);
      }
    }
  }

  function setIndoorAcoustic(isIndoor) {
    indoorAcoustic = !!isIndoor;
    const target = indoorAcoustic ? 0.10 : 1.0;
    if (outdoorAmbience && ctx && ctx.state !== 'closed') {
      outdoorAmbience.targetGain = target;
      rampGain(outdoorAmbience.acousticGain.gain, target, 0.6);
    } else if (!silent && sfxOn && ctx && ctx.state === 'running') {
      ensureOutdoorAmbience();
    }
    return indoorAcoustic;
  }
  function position(node, x, y, z) {
    if (node.positionX) {
      node.positionX.value = x;
      node.positionY.value = y;
      node.positionZ.value = z;
    } else node.setPosition(x,y,z);
  }

  function createAmbience() {
    function anchor(x,y,z,range) {
      const pan = ctx.createPanner();
      pan.panningModel = 'equalpower';
      pan.distanceModel = 'inverse';
      pan.refDistance = range;
      pan.rolloffFactor = 2.2;
      position(pan,x,y,z);
      pan.connect(sfxBus);
      return pan;
    }
    function loop(buffer, pan, volume, rate, offset = 0) {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = volume;
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = rate;
      source.connect(gain);
      gain.connect(pan);
      source.start(0,offset);
    }
    const hearths = [
      anchor(43.35,1.1,-2,3), anchor(-17.25,1.1,-43,3),
      anchor(-6.85,1.5,11.4,2), anchor(6.38,1.5,12.01,2),
    ];
    loadBuffer('fire_crackle').then(buffer => {
      if (buffer) hearths.forEach((pan,i) =>
        loop(buffer,pan,i < 2 ? 0.16 : 0.105,0.81+0.055*i,i*0.31));
    });

    // Correlated low rush and high spray, with a slower, quieter canal layer.
    const water = ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);
    const wave = water.getChannelData(0);
    let low = 0;
    for (let i = 0; i < wave.length; i++) {
      const spray = Math.random()*2-1;
      low += 0.048*(spray-low);
      const phase = 2*Math.PI*i/wave.length;
      wave[i] = (low*1.8 + spray*0.12)*(0.8+0.12*Math.sin(phase)+0.06*Math.sin(5*phase));
    }
    const canal = anchor(0,0,0,4);
    const sleigh = anchor(16,1.12,11.7,6);
    loop(water,anchor(-56,12,-86,14),0.26,1);
    loop(water,canal,0.095,0.52,1.7);
    const bells = ctx.createGain();
    bells.gain.value = 0;
    bells.connect(sleigh);
    return { canal, sleigh, bells, nextCanal: 0, nextSleigh: 0, chime: null };
  }

  function updateListener(camera) {
    if (!ctx || !ctx.listener || !ctx.createPanner || !sfxOn) return;
    // main updates camera.matrixWorld after controls, including roll and parent transforms.
    const m = camera.matrixWorld.elements;
    const listener = ctx.listener;
    position(listener,m[12],m[13],m[14]);
    if (listener.forwardX) {
      listener.forwardX.value = -m[8];
      listener.forwardY.value = -m[9];
      listener.forwardZ.value = -m[10];
      listener.upX.value = m[4];
      listener.upY.value = m[5];
      listener.upZ.value = m[6];
    } else listener.setOrientation(-m[8],-m[9],-m[10],m[4],m[5],m[6]);
    ambience ??= createAmbience();
    if (ctx.state === 'running') ensureOutdoorAmbience();
  }

  function updateAmbience(gondola, carriage) {
    if (!sfxOn || silent || !ctx) return;
    const now = ctx.currentTime;
    if (ctx.state === 'running') {
      const out = ensureOutdoorAmbience();
      if (out && now >= out.nextDistantBell) {
        triggerDistantSleighBell(out);
        out.nextDistantBell = now + 8.5 + Math.random() * 6.5;
      }
    }
    if (!ambience) return;
    const a = ambience;
    if (gondola) {
      position(a.canal,gondola.x,0.85,gondola.z);
      if (now >= a.nextCanal) {
        play('golden_bell',0.09,0.035,0,a.canal);
        a.nextCanal = now+6.8;
      }
    }
    const p = carriage.pos;
    position(a.sleigh,p.x,p.y,p.z);
    if (a.level !== carriage.bellGain) {
      a.level = carriage.bellGain;
      a.bells.gain.setTargetAtTime(a.level,now,0.025);
    }
    if (carriage.moving && (a.chime !== carriage.chimeAt || now >= a.nextSleigh)) {
      play('sleigh_bell',0.65,0.055,0,a.bells);
      a.chime = carriage.chimeAt;
      a.nextSleigh = now+1.34;
    }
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
    if (!musicOn) silenceMusicBoxVoices();
    return musicOn;
  }

  function toggleSfx(on = !sfxOn) {
    if (silent) return false;
    if (!!on === sfxOn) return sfxOn;
    sfxOn = !!on;
    if (sfxBus) {
      const gain = sfxBus.gain, now = ctx.currentTime;
      if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
      else {
        const value = gain.value;
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(value, now);
      }
      gain.linearRampToValueAtTime(sfxOn ? 1 : 0, now + .012);
    }
    if (outdoorAmbience && ctx) {
      rampGain(outdoorAmbience.muteGain.gain, sfxOn ? 1 : 0, 0.012);
    }
    if (!sfxOn) {
      // Discard delayed starts AND pending decodes, even on a quick unmute.
      sfxGeneration++;
      for (const src of samples) src.stop(ctx.currentTime + .012);
      samples.clear();
      if (outdoorAmbience && ctx) {
        for (const osc of outdoorAmbience.activeBells) {
          try { osc.stop(ctx.currentTime + 0.012); } catch {}
        }
        outdoorAmbience.activeBells.clear();
      }
      for (const voice of voices.values()) voice.fade();
    } else {
      if (ctx && ctx.state === 'running') ensureOutdoorAmbience();
      play('ding_hi', 0.28, 0.02);
    }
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

  // One short-lived bus per prop. Retriggering releases the previous phrase,
  // including scheduled notes, without cutting off the other rooms or the music.
  const voices = new Map();
  function phrase(name, score) {
    if (silent || !sfxOn) return;
    const ac = ensureCtx();
    if (!ac) return;
    voices.get(name)?.fade();
    const bus = ac.createGain();
    bus.connect(sfxBus);
    const start = ac.currentTime + 0.012;
    const sources = new Set();
    const voice = {
      fade() {
        if (voices.get(name) !== voice) return;
        bus.gain.setTargetAtTime(0, ac.currentTime, 0.005);
        for (const src of sources) src.stop(ac.currentTime + 0.035);
        voices.delete(name);
      },
    };
    voices.set(name, voice);
    function schedule(src, when, duration) {
      sources.add(src);
      src.onended = () => {
        sources.delete(src);
        if (sources.size) return;
        bus.disconnect();
        if (voices.get(name) === voice) voices.delete(name);
      };
      src.start(when);
      src.stop(when + duration);
    }
    function tone(offset, hz, peak, decay, pan, attack = 0.012) {
      const osc = ac.createOscillator();
      const amp = ac.createGain();
      const t = start + offset;
      osc.frequency.value = hz;
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(peak, t + attack);
      amp.gain.exponentialRampToValueAtTime(0.00001, t + decay);
      osc.connect(amp);
      if (ac.createStereoPanner) {
        const stereo = ac.createStereoPanner();
        stereo.pan.value = pan;
        amp.connect(stereo).connect(bus);
      } else amp.connect(bus);
      schedule(osc, t, decay + 0.01);
    }
    score(tone, ac, bus, start, schedule);
    return voice.fade;
  }

  function pianoRecital() {
    phrase('piano', (tone) => {
      // Two bars of 3/4 and a high tonic. Short partials give way to a warm,
      // slightly detuned string pair and a soft reflection from the opposite wall.
      const notes = [261.63, 329.63, 392, 293.66, 392, 493.88, 587.33, 523.25];
      [0, 1, 2, 3, 4, 4.5, 5, 6].forEach((beat, i) => {
        const t = beat * 0.36, f = notes[i], pan = (i - 3.5) * 0.10;
        const gain = beat % 3 === 0 ? 0.155 : 0.108;
        tone(t, f, gain, 1.95, pan, 0.018);
        tone(t + 0.008, f * 1.0022, gain * 0.40, 1.60, -pan, 0.023);
        tone(t, f * 2.001, gain * 0.39, 1.12, pan);
        tone(t, f * 3.006, gain * 0.17, 0.68, pan);
        tone(t, f * 5.41, gain * 0.09, 0.46, -pan, 0.006);
        tone(t + 0.104, f, gain * 0.19, 1.85, i % 2 ? 0.68 : -0.68, 0.045);
      });
    });
  }

  function fountainBallet() {
    phrase('fountain', (tone) => {
      // Sixteen harp plucks, with a glass accent on each 480 ms water crest.
      const scale = [196, 246.94, 293.66, 329.63, 392, 493.88, 587.33, 659.26];
      for (let i = 0; i < 16; i++) {
        const t = i * 0.24, f = scale[i % 8] * (i < 8 ? 1 : 4);
        const pan = 0.52 * Math.sin(i * 0.96);
        tone(t, f, 0.115 - i * 0.003, 1.08, pan, 0.006);
        tone(t, f * 2.003, 0.032, 0.64, pan, 0.004);
        if (i % 2 === 0) {
          tone(t, f * 3.01, 0.027, 1.56, -pan);
          tone(t + 0.045, f * 3.023, 0.013, 1.32, -pan);
        }
      }
    });
  }

  function catPurr() {
    phrase('cat', (tone, ac, bus, start, schedule) => {
      // Filtered breath and a low chest resonance share a 25 Hz flutter.
      const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
      const breath = ac.createBufferSource();
      breath.buffer = noise;
      breath.loop = true;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 440;
      const chest = ac.createOscillator();
      chest.type = 'triangle';
      chest.frequency.value = 99;
      const flutter = ac.createOscillator();
      flutter.frequency.setValueAtTime(25.5, start);
      flutter.frequency.linearRampToValueAtTime(23.5, start + 3.2);
      const depth = ac.createGain(), pulse = ac.createGain(), swell = ac.createGain();
      depth.gain.value = 0.40;
      pulse.gain.value = 0.54;
      flutter.connect(depth).connect(pulse.gain);
      chest.connect(pulse);
      breath.connect(filter).connect(pulse);
      pulse.connect(swell).connect(bus);
      swell.gain.setValueAtTime(0, start);
      [0.23, 0.09, 0.26, 0.10, 0.20, 0.07, 0].forEach((v, i) =>
        swell.gain.linearRampToValueAtTime(v, start + 0.26 + 0.49 * i));
      for (const src of [chest, breath, flutter]) schedule(src, start, 3.23);
      [523.25, 659.26].forEach((f, i) => {
        const t = 0.16 + i * 0.58;
        tone(t, f, 0.082, 1.80, i ? 0.20 : -0.20, 0.024);
        tone(t, f * 2.71, 0.021, 1.06, i ? -0.23 : 0.23);
      });
    });
  }

  function organChorale() {
    phrase('organ', (tone, ac, bus, start, schedule) => {
      // Two ranks on the same wind chest. The reed speaks slightly later and
      // a few cents sharp so the sustained notes beat gently against each other.
      const wave = (partials) => ac.createPeriodicWave(
        new Float32Array(partials.length), Float32Array.from(partials));
      const diapason = wave([0, 1, 0.48, 0.21, 0.13, 0.055, 0.035, 0.018, 0.014]);
      const reed = wave([0, 0.64, 0.18, 0.53, 0.19, 0.24, 0.085, 0.12, 0.048, 0.034]);
      // D major, G major, A7, D major, with a 16-foot pedal beneath the manuals.
      const chords = [[38, 57, 62, 66], [43, 59, 62, 67], [45, 55, 61, 64], [38, 57, 62, 66]];
      chords.forEach((chord, i) => {
        const t = start + i * 0.8;
        const hold = i === 3 ? 1.1 : 0.75;
        const tail = i === 3 ? 1.0 : 0.84;
        for (const rank of [diapason, reed]) {
          const principal = rank === diapason;
          const amp = ac.createGain();
          const peak = principal ? 0.122 : 0.047;
          amp.gain.setValueAtTime(0, t);
          amp.gain.linearRampToValueAtTime(peak, t + (principal ? 0.085 : 0.16));
          amp.gain.linearRampToValueAtTime(peak * 0.91, t + hold);
          amp.gain.exponentialRampToValueAtTime(peak * 0.21, t + hold + 0.16);
          amp.gain.exponentialRampToValueAtTime(0.00001, t + hold + tail);
          amp.connect(bus);
          for (const note of chord) {
            const pipe = ac.createOscillator();
            pipe.setPeriodicWave(rank);
            pipe.frequency.value = 440 * 2 ** ((note - 69) / 12);
            pipe.detune.value = principal ? 0 : 3.8;
            pipe.connect(amp);
            schedule(pipe, t, hold + tail);
          }
        }
      });
    });
  }

  function clockChime() {
    phrase('clock', (tone) => {
      // Westminster first quarter in E. Bronze hum, prime, minor third,
      // quint and nominal decay independently after the hammer strike.
      [415.30, 369.99, 329.63, 246.94].forEach((f, i) => {
        const t = i * 0.64, pan = 0.12 - 0.08 * i;
        tone(t, f * 0.501, 0.095, 4.8, pan, 0.023);
        tone(t, f, 0.183, 4.1, pan, 0.007);
        tone(t, f * 1.196, 0.044, 2.4, -pan);
        tone(t, f * 1.506, 0.038, 1.95, pan);
        tone(t, f * 2.002, 0.074, 2.85, -pan, 0.005);
        tone(t, f * 2.009, 0.039, 2.65, pan, 0.007);
        tone(t, f * 2.71, 0.031, 0.64, -pan, 0.003);
        tone(t, f * 4.13, 0.023, 0.32, pan, 0.003);
      });
    });
  }

  function carillonChime() {
    return phrase('carillonChime', (tone) => {
      // Westminster in E, then a rising major arpeggio and a turn over the low E.
      // Each bell has a fixed position in the tower. Beat, MIDI note, accent.
      const score = [
        [0, 68, 1], [1, 66, .88], [2, 64, .92], [3, 59, 1.06],
        [4.5, 64, .9], [5, 68, .78], [5.5, 71, .83], [6, 76, .94],
        [6.75, 75, .66], [7, 71, .72], [7.5, 52, 1.12], [7.55, 76, .95],
      ];
      for (const [beat, note, accent] of score) {
        const t = beat * .58, f = 440 * 2 ** ((note - 69) / 12);
        const pan = (note - 64) * .024;
        // Leave room for tone's 10 ms release so the last voice ends at 6 s.
        const tail = Math.min(4.8, 5.99 - t);
        tone(t, f * .5005, .093 * accent, tail, pan, .021); // hum
        tone(t, f, .155 * accent, tail * .93, pan, .006);
        tone(t, f * 1.195, .049 * accent, tail * .58, pan, .009); // tierce
        tone(t, f * 1.502, .036 * accent, tail * .47, pan, .008);
        // Slightly split nominal gives a slow shimmer across the stereo field.
        tone(t, f * 2.001, .072 * accent, tail * .72, pan - .1, .004);
        tone(t, f * 2.006, .037 * accent, tail * .68, pan + .1, .005);
        // The clapper excites bright rim modes that die away first.
        tone(t, f * 2.72, .034 * accent, .74, pan, .003);
        tone(t, f * 4.16, .026 * accent, .31, pan, .0015);
        tone(t, f * 6.79, .018 * accent, .085, pan, .001);
      }
    });
  }

  function clockTick() {
    return phrase('clockTick', (tone) => {
      // The two pallets lock at different pitches, then rebound a few ms later.
      for (const [t, f, pan] of [[0, 1240, -.12], [.5, 940, .12]]) {
        tone(t, f * 3.37, .041, .016, pan, .0004);
        tone(t, f, .048, .052, pan, .0008);
        tone(t + .008, f * 1.81, .025, .025, pan, .0005);
        tone(t + .009, f * .42, .032, .076, pan, .001);
      }
    });
  }

  function angelChoir() {
    phrase('angelChoir', (tone, ac, bus, start, schedule) => {
      // D add9. Keep the "o" vowel resonances in place as the singers go up.
      [146.83, 220, 293.66, 369.99, 659.26].forEach((f, i) => {
        const harmonics = new Float32Array(20);
        for (let n = 1; n < harmonics.length; n++) {
          const formant = (center, width) => Math.exp(-0.5 * ((n * f - center) / width) ** 2);
          harmonics[n] = (1 + 3.2 * formant(520, 95) + 2.3 * formant(930, 125)
            + 0.85 * formant(2450, 180)) / (n * n);
        }
        const vowel = ac.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
        for (const cents of [-3, 3.5]) {
          const singer = ac.createOscillator(), amp = ac.createGain();
          const t = start + i * 0.032 + (cents > 0 ? 0.041 : 0);
          const peak = 0.053 - i * 0.005;
          singer.setPeriodicWave(vowel);
          singer.frequency.value = f;
          singer.detune.value = cents;
          amp.gain.setValueAtTime(0, t);
          amp.gain.linearRampToValueAtTime(peak, t + 0.52 + i * 0.05);
          amp.gain.linearRampToValueAtTime(peak * 0.82, t + 1.38);
          amp.gain.exponentialRampToValueAtTime(0.00001, start + 2.78);
          singer.connect(amp).connect(bus);
          schedule(singer, t, start + 2.8 - t);
        }
      });
      [880, 1108.73, 1174.66].forEach((f, i) => {
        const t = 1.32 + i * 0.17, pan = (i - 1) * 0.48;
        tone(t, f, 0.034, 2.79 - t, pan, 0.048);
        tone(t, f * 2.008, 0.009, 0.72, -pan, 0.025);
      });
    });
  }

  function orreryAlign() {
    phrase('orreryAlign', (tone) => {
      // Glass rims converge on the high D as a brass fifth swells underneath.
      [293.66, 440, 554.37, 659.26, 739.99, 880, 1174.66].forEach((f, i) => {
        const t = i * 0.17, pan = (i - 3) * 0.18;
        tone(t, f, 0.095, 2.59 - t, pan, 0.115);
        tone(t + 0.024, f * 1.0024, 0.041, 1.48, -pan, 0.16);
        tone(t, f * 2.71, 0.019, 0.54, pan, 0.006);
      });
      [146.83, 220].forEach((f, i) => {
        const pan = i ? 0.23 : -0.23;
        tone(0.78, f, 0.083, 1.81, pan, 0.38);
        tone(0.82, f * 2, 0.046, 1.57, pan, 0.31);
        tone(0.88, f * 3, 0.032, 1.26, pan, 0.24);
        tone(1.02, f * 6.03, 0.016, 0.65, -pan, 0.009);
      });
    });
  }

  function carolers() {
    phrase('carolers', (tone) => {
      // Dotted carol in G. Each row gives the beat and four voices, high to low.
      const verse = [
        [0,   71, 67, 62, 43], [1.5, 74, 71, 67, 43],
        [2,   76, 72, 67, 48], [3,   74, 71, 67, 47],
        [4,   72, 69, 64, 45], [5.5, 71, 67, 62, 47],
        [6,   69, 66, 60, 50], [7,   67, 62, 59, 43],
      ];
      verse.forEach(([beat, ...notes], i) => {
        const t = beat * 0.24, tail = i === 7 ? 0.71 : 0.56;
        const accent = beat % 4 === 0 || i === 7 ? 1 : 0.82;
        notes.forEach((note, part) => {
          const f = 440 * 2 ** ((note - 69) / 12);
          const pan = [0.12, -0.38, 0.35, -0.1][part];
          const gain = [0.136, 0.069, 0.062, 0.085][part] * accent;
          tone(t, f, gain, tail, pan, part ? 0.046 : 0.012);
          tone(t, f * 2.003, gain * 0.31, tail * 0.8, -pan, 0.018);
          if (!part) tone(t, f * 3.98, gain * 0.16, 0.29, pan, 0.005);
        });
      });
    });
  }

  function gondolaSerenade() {
    phrase('gondola', (tone, ac, bus, start, schedule) => {
      // Venetian barcarolle plucked mandolin/harp arpeggio in G major + gentle water chime.
      const midi = [55, 59, 62, 67, 71, 69, 66, 62, 67, 74];
      midi.forEach((n, i) => {
        const f = 440 * 2 ** ((n - 69) / 12);
        const offset = i * 0.165;
        const t = start + offset;
        const pan = 0.42 * Math.sin(i * 0.78 - 0.6);
        const decay = i === midi.length - 1 ? 1.55 : 0.78;
        const peak = i === 0 || i === midi.length - 1 ? 0.095 : 0.072;
        for (const [type, detune, gainMul] of [['triangle', 0, 1.0], ['sine', 4.5, 0.46]]) {
          const osc = ac.createOscillator();
          const amp = ac.createGain();
          osc.type = type;
          osc.frequency.value = f;
          osc.detune.value = detune;
          amp.gain.setValueAtTime(0, t);
          amp.gain.linearRampToValueAtTime(peak * gainMul, t + 0.006);
          amp.gain.exponentialRampToValueAtTime(0.00001, t + decay);
          osc.connect(amp);
          if (ac.createStereoPanner) {
            const stereo = ac.createStereoPanner();
            stereo.pan.value = pan;
            amp.connect(stereo).connect(bus);
          } else amp.connect(bus);
          schedule(osc, t, decay + 0.015);
        }
        // Subtle second harmonic string shimmer on plucked mandolin course
        tone(offset, f * 2.002, peak * 0.24, decay * 0.62, -pan * 0.6, 0.004);
      });
      // Delicate shimmering Venetian canal water-chime ripples
      [1174.66, 1567.98, 1975.53].forEach((f, i) => {
        const off = 0.56 + i * 0.46;
        const pan = (i - 1) * 0.44;
        tone(off, f, 0.036, 1.35, pan, 0.008);
        tone(off + 0.03, f * 2.006, 0.012, 0.72, -pan, 0.005);
      });
    });
  }

  function waltzTheme() {
    return phrase('waltzTheme', (tone) => {
      // Four bars in G, one half-second per quarter. A plucked bass on
      // the downbeat and two lightly rolled harp chords under the celesta.
      const hz = n => 440 * 2 ** ((n - 69) / 12);
      const bars = [
        [43, 59, 62, 67], [40, 55, 59, 64],
        [38, 54, 60, 69], [43, 55, 59, 62],
      ];
      bars.forEach(([bass, ...chord], bar) => {
        const t = bar * 1.5;
        tone(t, hz(bass), .124, .72, -.12, .014);
        tone(t, hz(bass + 12), .05, .33, -.12, .006);
        for (const beat of [.5, 1]) chord.forEach((note, i) => {
          const at = t + beat + i * .023, f = hz(note);
          const pan = (i - 1) * .34;
          tone(at, f, .041, .65, pan, .009);
          tone(at, f * 2.003, .012, .29, pan, .005);
        });
      });
      const melody = [[0,71],[1,74],[1.5,76],[2,79],[3,78],[4,76],[5,71],
        [6,69],[7,72],[7.5,74],[8,78],[9,79],[10,74],[11,67]];
      for (const [beat, note] of melody) {
        const t = beat * .5, f = hz(note), pan = .32*Math.sin(beat*.68);
        const peak = beat % 3 === 0 ? .104 : .079;
        tone(t, f, peak, 1.11, pan, .008);
        tone(t, f * 2.003, peak * .28, .54, pan, .005);
        tone(t, f * 3.98, peak * .10, .21, -pan, .004);
        tone(t + .087, f * .999, peak * .22, .96, -pan, .037);
      }
    });
  }

  function archFanfare() {
    return brassFanfare('archFanfare', [
      { off: 0.0,  notes: [57, 64],             hold: 0.22, tail: 0.38, peak: 0.056 },
      { off: 0.24, notes: [50, 57, 62, 69, 74], hold: 0.96, tail: 1.05, peak: 0.064 },
    ], .52);
  }

  function showFanfare() {
    return brassFanfare('showFanfare', [
      { off: 0,    notes: [38, 50, 57],         hold: .38, tail: .66, peak: .048 },
      { off: .47,  notes: [50, 57, 62, 66],     hold: .28, tail: .47, peak: .054 },
      { off: .83,  notes: [45, 52, 61, 69],     hold: .34, tail: .57, peak: .049 },
      { off: 1.26, notes: [38, 50, 57, 66, 74], hold: .76, tail: .96, peak: .062 },
    ], 1.31);
  }

  function brassFanfare(name, chordSteps, bellTime) {
    return phrase(name, (tone, ac, bus, start, schedule) => {
      // Stately ceremonial royal brass-like fifth chord in D + crystalline glockenspiel sparkle.
      const partials = Float32Array.from([0, 1.0, 0.62, 0.44, 0.28, 0.19, 0.11, 0.06, 0.03]);
      const brassWave = ac.createPeriodicWave(new Float32Array(partials.length), partials);
      chordSteps.forEach(({ off, notes, hold, tail, peak }) => {
        const t = start + off;
        notes.forEach((n, idx) => {
          const f = 440 * 2 ** ((n - 69) / 12);
          const pan = (idx - (notes.length - 1) * 0.5) * 0.22;
          for (const cents of [-2.8, 3.0]) {
            const osc = ac.createOscillator();
            const amp = ac.createGain();
            osc.setPeriodicWave(brassWave);
            osc.frequency.value = f;
            osc.detune.value = cents;
            const gPeak = peak * (cents < 0 ? 0.72 : 0.48) * (idx === 0 ? 1.1 : 0.92);
            amp.gain.setValueAtTime(0, t);
            amp.gain.linearRampToValueAtTime(gPeak, t + 0.055);
            amp.gain.linearRampToValueAtTime(gPeak * 0.84, t + hold);
            amp.gain.exponentialRampToValueAtTime(0.00001, t + hold + tail);
            osc.connect(amp);
            if (ac.createStereoPanner) {
              const stereo = ac.createStereoPanner();
              stereo.pan.value = pan;
              amp.connect(stereo).connect(bus);
            } else amp.connect(bus);
            schedule(osc, t, hold + tail + 0.02);
          }
        });
      });
      // Crystalline glockenspiel crown sparkle
      [1174.66, 1479.98, 1760.0, 2349.32].forEach((f, i) => {
        const off = bellTime + i * 0.115;
        const pan = -0.42 + i * 0.28;
        tone(off, f, 0.068, 1.42 - i * 0.08, pan, 0.004);
        tone(off, f * 2.756, 0.019, 0.44, -pan, 0.003);
      });
    });
  }

  function canopyChime() {
    phrase('canopyChime', (tone) => {
      // Sparkling descending celesta/starlight arpeggio across 7 crystalline tones.
      const notes = [2349.32, 1975.53, 1760.0, 1479.98, 1318.51, 1174.66, 880.0];
      notes.forEach((f, i) => {
        const off = i * 0.095;
        const pan = -0.54 + i * 0.18;
        const decay = 1.12 + i * 0.11;
        tone(off, f, 0.072 - i * 0.004, decay, pan, 0.004);
        tone(off + 0.006, f * 2.003, 0.026, decay * 0.58, -pan * 0.6, 0.003);
        tone(off, f * 3.98, 0.011, 0.34, pan, 0.002);
      });
    });
  }

  // Jeweled Fabergé music-box: crystalline celesta-harp chord arpeggio over a soft glass pad (sfxBus via phrase()).
  function fabergeMusicBox() {
    return phrase('fabergeMusicBox', (tone) => {
      // Emaj9 rising arpeggio → C#m9 shimmer → Amaj7(#11) bloom → high E crown, each with music-comb partials.
      const score = [
        [0.00, 64], [0.11, 68], [0.22, 71], [0.33, 75], [0.44, 78],
        [0.70, 73], [0.81, 76], [0.92, 80], [1.03, 83],
        [1.32, 69], [1.43, 73], [1.54, 75], [1.65, 80], [1.76, 87],
        [2.10, 88],
      ];
      score.forEach(([t, note], i) => {
        const f = 440 * 2 ** ((note - 69) / 12);
        const pan = Math.sin(i * 1.27) * 0.46;
        const crown = i === score.length - 1;
        const decay = crown ? 2.6 : 1.35 + (i % 3) * 0.12;
        const peak = crown ? 0.074 : 0.058;
        tone(t, f, peak, decay, pan, 0.004);                 // celesta tine
        tone(t + 0.004, f * 2.006, peak * 0.34, decay * 0.55, -pan * 0.7, 0.003); // octave comb
        tone(t, f * 4.02, peak * 0.12, 0.30, pan, 0.002);     // glass ping
        if (i % 4 === 0) tone(t + 0.02, f * 0.5, peak * 0.42, decay * 0.9, -pan, 0.03); // harp body
      });
      // Sustained crystal-glass pad under the sparkle (E – B – G#).
      [[329.63, -0.3], [493.88, 0.3], [830.61, 0]].forEach(([f, pan]) => {
        tone(0.05, f, 0.026, 2.85, pan, 0.42);
      });
    });
  }

  // Joyful reindeer sleigh-bell golden chord flourish for thumbs-up Santa gesture (sfxBus, mute-safe).
  function gestureThumbsUp() {
    return phrase('gestureThumbsUp', (tone) => {
      const hz = (n) => 440 * 2 ** ((n - 69) / 12);
      // Rising festive sleigh-bell pickup: A5 -> D6 -> F#6 -> A6
      [81, 86, 90, 93].forEach((midi, i) => {
        const t = i * 0.072;
        const f = hz(midi);
        const pan = -0.42 + i * 0.28;
        tone(t, f, 0.078, 0.72, pan, 0.003);
        tone(t, f * 2.004, 0.032, 0.44, -pan * 0.6, 0.002);
        tone(t, f * 2.756, 0.022, 0.28, pan, 0.002);
      });
      // Sparkling D-major golden sleigh-bell chord crown
      const chord = [74, 78, 81, 86, 93];
      chord.forEach((midi, i) => {
        const t = 0.34 + i * 0.018;
        const f = hz(midi);
        const pan = (i - 2) * 0.22;
        tone(t, f, 0.064, 1.12, pan, 0.004);
        tone(t, f * 2.003, 0.024, 0.62, -pan * 0.5, 0.003);
        tone(t, f * 4.07, 0.013, 0.24, pan, 0.002);
      });
      // Crisp metallic reindeer harness jingle shimmer bursts
      [2637.02, 3135.96, 3520.0].forEach((f, i) => {
        const t = 0.40 + i * 0.075;
        const pan = (i - 1) * 0.48;
        tone(t, f, 0.028, 0.36, pan, 0.002);
        tone(t + 0.012, f * 1.498, 0.016, 0.26, -pan, 0.002);
      });
    });
  }

  // Optional procedural Royal Celesta Music Box (OFF by default; zero external files)
  let musicBoxOn = false;
  let musicBoxTimer = null;
  let musicBoxStep = 0;
  let musicBoxBus = null;
  const musicBoxSources = new Set();

  // Serene 16-step baroque winter celesta progression (Dmaj7 -> Bm7 -> Gmaj7 -> A9sus4)
  const MUSIC_BOX_SCORE = [
    [74, 81], [78], [85], [81, 62],
    [71, 78], [74], [81], [78, 59],
    [67, 74], [71], [78], [74, 55],
    [69, 76], [74], [73], [76, 57],
  ];

  function silenceMusicBoxVoices() {
    if (musicBoxBus && ctx) {
      try {
        const now = ctx.currentTime;
        musicBoxBus.gain.cancelScheduledValues(now);
        musicBoxBus.gain.setTargetAtTime(0, now, 0.015);
      } catch {}
    }
    for (const src of musicBoxSources) {
      try { src.stop((ctx?.currentTime ?? 0) + 0.045); } catch {}
    }
    musicBoxSources.clear();
  }

  function tickMusicBox() {
    if (!musicBoxOn || silent) return;
    const musicActive = musicOn && (!bgmEl || !bgmEl.paused || !bgmStarted);
    if (!musicActive) {
      silenceMusicBoxVoices();
      return;
    }
    const ac = ensureCtx();
    if (!ac || ac.state === 'closed') return;
    if (ac.state === 'suspended') {
      ac.resume().catch(() => {});
      return;
    }
    if (!musicBoxBus) {
      musicBoxBus = ac.createGain();
      musicBoxBus.gain.value = 1;
      musicBoxBus.connect(masterGain);
    }
    const now = ac.currentTime;
    try {
      musicBoxBus.gain.cancelScheduledValues(now);
      musicBoxBus.gain.setTargetAtTime(1, now, 0.03);
    } catch {}

    const stepIdx = musicBoxStep % MUSIC_BOX_SCORE.length;
    musicBoxStep = (musicBoxStep + 1) % MUSIC_BOX_SCORE.length;
    const notes = MUSIC_BOX_SCORE[stepIdx];
    const start = now + 0.015;
    const accented = stepIdx % 4 === 0;

    notes.forEach((midi, idx) => {
      const f = 440 * 2 ** ((midi - 69) / 12);
      const t = start + idx * 0.038;
      const pan = Math.sin(stepIdx * 0.55 + idx * 1.4) * 0.34;
      const peak = (accented ? 0.052 : 0.040) * (idx === 0 ? 1.0 : 0.72);
      const decay = accented ? 1.65 : 1.28;
      const partials = [[f, peak, decay, 0.005], [f * 2.002, peak * 0.28, decay * 0.55, 0.004]];
      if (accented && idx === 0) partials.push([f * 3.98, peak * 0.11, 0.32, 0.003]);
      partials.forEach(([hz, gPeak, dur, atk]) => {
        const osc = ac.createOscillator();
        const amp = ac.createGain();
        osc.type = 'sine';
        osc.frequency.value = hz;
        amp.gain.setValueAtTime(0, t);
        amp.gain.linearRampToValueAtTime(gPeak, t + atk);
        amp.gain.exponentialRampToValueAtTime(0.00001, t + dur);
        osc.connect(amp);
        let stereo = null;
        if (ac.createStereoPanner) {
          stereo = ac.createStereoPanner();
          stereo.pan.value = pan;
          amp.connect(stereo).connect(musicBoxBus);
        } else amp.connect(musicBoxBus);
        musicBoxSources.add(osc);
        osc.onended = () => {
          musicBoxSources.delete(osc);
          try { amp.disconnect(); } catch {}
          try { stereo?.disconnect(); } catch {}
        };
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
    });
  }

  function setMusicBox(on) {
    const next = !!on;
    if (silent) {
      musicBoxOn = false;
      if (musicBoxTimer !== null) { clearInterval(musicBoxTimer); musicBoxTimer = null; }
      return false;
    }
    if (next === musicBoxOn) return musicBoxOn;
    musicBoxOn = next;
    if (musicBoxOn) {
      const ac = ensureCtx();
      if (!ac) { musicBoxOn = false; return false; }
      if (!musicBoxBus) {
        musicBoxBus = ac.createGain();
        musicBoxBus.gain.value = 1;
        musicBoxBus.connect(masterGain);
      }
      musicBoxStep = 0;
      tickMusicBox();
      musicBoxTimer = setInterval(tickMusicBox, 460);
    } else {
      if (musicBoxTimer !== null) { clearInterval(musicBoxTimer); musicBoxTimer = null; }
      silenceMusicBoxVoices();
    }
    return musicBoxOn;
  }

  // Procedural walker footsteps & movement SFX (zero external files, routed through sfxBus).
  // Surfaces/cues: 'snow' | 'ice' | 'marble' | 'wood' | 'jump' | 'land' | 'fly' | 'portal'
  let stepNoiseBuf = null;
  let stepFootSign = 1;

  function getStepNoiseBuffer(ac) {
    if (stepNoiseBuf && stepNoiseBuf.sampleRate === ac.sampleRate) return stepNoiseBuf;
    const rate = ac.sampleRate || 44100;
    const len = Math.max(1024, Math.floor(rate * 0.7));
    const buf = ac.createBuffer(1, len, rate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    stepNoiseBuf = buf;
    return buf;
  }

  function playStep(surface = 'snow', opts = null) {
    if (silent || !sfxOn) return false;
    const ac = ensureCtx();
    if (!ac || ac.state !== 'running' || !sfxBus) return false;
    if (typeof ac.createOscillator !== 'function' || typeof ac.createBiquadFilter !== 'function') return false;

    const o = opts && typeof opts === 'object' ? opts : {};
    const kind = typeof surface === 'string' ? surface.toLowerCase() : 'snow';
    const sprintBoost = o.sprint ? 1.18 : 1.0;
    const vol = Math.min(2.0, Math.max(0.05, (Number.isFinite(o.volume) ? o.volume : 1.0) * sprintBoost));
    const jitter = 1 + (Math.random() * 2 - 1) * 0.09;
    const pitchMul = Math.min(1.6, Math.max(0.6, (Number.isFinite(o.pitch) ? o.pitch : 1.0) * jitter));
    stepFootSign = -stepFootSign;
    const basePan = Number.isFinite(o.pan) ? Math.min(1, Math.max(-1, o.pan)) : stepFootSign * 0.13;
    const isIndoor = o.indoor !== undefined ? !!o.indoor : indoorAcoustic;
    const now = ac.currentTime + 0.004;
    const noiseBuf = getStepNoiseBuffer(ac);

    function connectOut(node, panVal) {
      if (ac.createStereoPanner) {
        const sp = ac.createStereoPanner();
        sp.pan.value = Math.min(1, Math.max(-1, panVal));
        node.connect(sp).connect(sfxBus);
        return sp;
      }
      node.connect(sfxBus);
      return null;
    }

    function noiseBurst(delay, dur, filterType, freq0, freq1, q, peak, panVal, attack = 0.006) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const filt = ac.createBiquadFilter();
      filt.type = filterType;
      const t0 = now + delay;
      filt.frequency.setValueAtTime(Math.max(40, freq0), t0);
      if (freq1 !== freq0) filt.frequency.exponentialRampToValueAtTime(Math.max(40, freq1), t0 + dur);
      filt.Q.value = q;
      const amp = ac.createGain();
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.linearRampToValueAtTime(peak, t0 + Math.min(attack, dur * 0.4));
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filt).connect(amp);
      const sp = connectOut(amp, panVal);
      samples.add(src);
      src.onended = () => {
        samples.delete(src);
        try { src.disconnect(); } catch {}
        try { filt.disconnect(); } catch {}
        try { amp.disconnect(); } catch {}
        try { sp?.disconnect(); } catch {}
      };
      const offset = Math.random() * Math.max(0.05, noiseBuf.duration - 0.12);
      src.start(t0, offset);
      src.stop(t0 + dur + 0.015);
    }

    function tonePulse(delay, dur, type, freq0, freq1, peak, panVal, attack = 0.004) {
      const osc = ac.createOscillator();
      osc.type = type;
      const t0 = now + delay;
      osc.frequency.setValueAtTime(Math.max(25, freq0), t0);
      if (freq1 !== freq0) osc.frequency.exponentialRampToValueAtTime(Math.max(25, freq1), t0 + dur);
      const amp = ac.createGain();
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.linearRampToValueAtTime(peak, t0 + Math.min(attack, dur * 0.35));
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(amp);
      const sp = connectOut(amp, panVal);
      samples.add(osc);
      osc.onended = () => {
        samples.delete(osc);
        try { osc.disconnect(); } catch {}
        try { amp.disconnect(); } catch {}
        try { sp?.disconnect(); } catch {}
      };
      osc.start(t0);
      osc.stop(t0 + dur + 0.015);
    }

    if (kind === 'ice') {
      // Crisp figure-skate blade glide brushing sapphire ice
      noiseBurst(0, 0.145, 'bandpass', 2550 * pitchMul, 4250 * pitchMul, 2.7, 0.105 * vol, basePan, 0.022);
      noiseBurst(0.018, 0.095, 'highpass', 3600 * pitchMul, 4800 * pitchMul, 0.9, 0.036 * vol, basePan * 0.7, 0.014);
      tonePulse(0.008, 0.085, 'sine', 3380 * pitchMul, 3120 * pitchMul, 0.013 * vol, basePan, 0.006);
    } else if (kind === 'marble') {
      // Crisp royal palace marble heel tap + subtle vaulted stone reflection
      noiseBurst(0, 0.026, 'bandpass', 2050 * pitchMul, 1650 * pitchMul, 2.2, 0.125 * vol, basePan, 0.002);
      tonePulse(0, 0.044, 'triangle', 640 * pitchMul, 450 * pitchMul, 0.046 * vol, basePan, 0.002);
      tonePulse(0, 0.036, 'sine', 175 * pitchMul, 92 * pitchMul, 0.052 * vol, basePan, 0.003);
      if (isIndoor) {
        noiseBurst(0.056, 0.042, 'bandpass', 1420 * pitchMul, 1180 * pitchMul, 1.7, 0.042 * vol, -basePan * 0.85, 0.005);
        tonePulse(0.056, 0.055, 'sine', 520 * pitchMul, 390 * pitchMul, 0.016 * vol, -basePan * 0.85, 0.004);
      }
    } else if (kind === 'wood') {
      // Warm resonant oak floorboard step (study / chapel / clocktower)
      tonePulse(0, 0.068, 'triangle', 182 * pitchMul, 106 * pitchMul, 0.092 * vol, basePan, 0.003);
      noiseBurst(0, 0.040, 'bandpass', 740 * pitchMul, 560 * pitchMul, 1.9, 0.082 * vol, basePan, 0.003);
      if (isIndoor) {
        tonePulse(0.046, 0.058, 'sine', 155 * pitchMul, 102 * pitchMul, 0.025 * vol, -basePan * 0.75, 0.005);
      }
    } else if (kind === 'jump') {
      // Light breezy takeoff whoosh + airy upward lift
      noiseBurst(0, 0.135, 'bandpass', 430 * pitchMul, 1480 * pitchMul, 1.4, 0.092 * vol, 0, 0.018);
      tonePulse(0.005, 0.115, 'sine', 280 * pitchMul, 495 * pitchMul, 0.045 * vol, 0, 0.012);
    } else if (kind === 'land') {
      // Cushioned landing thud adapted to underlying surface
      const under = typeof o.surface === 'string' ? o.surface.toLowerCase() : (isIndoor ? 'marble' : 'snow');
      const imp = Math.min(1.5, Math.max(0.55, Number.isFinite(o.impact) ? o.impact : 1.0));
      const lv = vol * imp;
      tonePulse(0, 0.105, 'sine', 86 * pitchMul, 42 * pitchMul, 0.112 * lv, 0, 0.004);
      if (under === 'ice') {
        noiseBurst(0, 0.12, 'bandpass', 2700 * pitchMul, 3700 * pitchMul, 2.3, 0.115 * lv, -0.1, 0.008);
        noiseBurst(0.022, 0.095, 'bandpass', 3200 * pitchMul, 4100 * pitchMul, 2.5, 0.085 * lv, 0.1, 0.008);
      } else if (under === 'marble') {
        noiseBurst(0, 0.032, 'bandpass', 1850 * pitchMul, 1450 * pitchMul, 2.0, 0.135 * lv, -0.12, 0.002);
        noiseBurst(0.022, 0.030, 'bandpass', 2100 * pitchMul, 1600 * pitchMul, 2.1, 0.105 * lv, 0.12, 0.002);
        tonePulse(0, 0.055, 'triangle', 540 * pitchMul, 360 * pitchMul, 0.045 * lv, 0, 0.002);
        if (isIndoor) {
          noiseBurst(0.064, 0.055, 'bandpass', 1280 * pitchMul, 980 * pitchMul, 1.5, 0.048 * lv, 0, 0.006);
        }
      } else if (under === 'wood') {
        tonePulse(0, 0.085, 'triangle', 162 * pitchMul, 88 * pitchMul, 0.115 * lv, -0.08, 0.003);
        noiseBurst(0.012, 0.055, 'bandpass', 640 * pitchMul, 480 * pitchMul, 1.8, 0.095 * lv, 0.08, 0.004);
      } else {
        // Fluffy snow landing crunch
        noiseBurst(0, 0.135, 'bandpass', 1020 * pitchMul, 740 * pitchMul, 1.25, 0.165 * lv, -0.08, 0.008);
        noiseBurst(0.024, 0.105, 'bandpass', 1680 * pitchMul, 1180 * pitchMul, 1.4, 0.092 * lv, 0.10, 0.008);
      }
    } else if (kind === 'fly') {
      // Translucent music-box rising (or descending when turning off) stardust chime
      const descending = o.off === true || o.active === false;
      const notes = descending ? [1479.98, 987.77, 659.25] : [659.25, 987.77, 1479.98, 1975.53];
      notes.forEach((f, idx) => {
        const off = idx * 0.052;
        const p = (idx / Math.max(1, notes.length - 1) - 0.5) * 0.55;
        tonePulse(off, 0.42, 'sine', f, f, 0.058 * vol, p, 0.004);
        tonePulse(off + 0.003, 0.24, 'sine', f * 2.003, f * 2.003, 0.020 * vol, -p * 0.6, 0.003);
      });
      noiseBurst(0.01, 0.16, 'highpass', 3600, 5200, 0.8, 0.024 * vol, 0, 0.025);
    } else if (kind === 'portal') {
      // Ethereal starlight portal celesta-harp chord + shimmering breeze
      const notes = [587.33, 739.99, 880.0, 1108.73, 1318.51, 1760.0];
      notes.forEach((f, idx) => {
        const off = idx * 0.048;
        const p = (idx - 2.5) * 0.18;
        const decay = idx === notes.length - 1 ? 0.82 : 0.52;
        tonePulse(off, decay, 'sine', f, f, 0.064 * vol, p, 0.005);
        tonePulse(off + 0.004, decay * 0.58, 'sine', f * 2.004, f * 2.004, 0.022 * vol, -p * 0.7, 0.004);
      });
      noiseBurst(0, 0.34, 'bandpass', 720, 2650, 1.6, 0.068 * vol, 0, 0.045);
    } else {
      // Default 'snow': soft powdery winter crunch + gentle low boot compression thump
      noiseBurst(0, 0.092, 'bandpass', 1240 * pitchMul, 920 * pitchMul, 1.38, 0.138 * vol, basePan, 0.007);
      noiseBurst(0.016, 0.062, 'highpass', 2750 * pitchMul, 2400 * pitchMul, 0.85, 0.042 * vol, basePan, 0.006);
      tonePulse(0, 0.056, 'sine', 104 * pitchMul, 52 * pitchMul, 0.068 * vol, basePan, 0.004);
    }

    return true;
  }

  // Semantic Christmas village sound cues
  const cue = {
    pianoRecital, fountainBallet, catPurr, organChorale, clockChime,
    carillonChime, clockTick,
    angelChoir, orreryAlign, carolers,
    gondolaSerenade, archFanfare, canopyChime, waltzTheme, showFanfare, fabergeMusicBox, gestureThumbsUp,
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
    cue, play, playStep, preloadAll, startMusic, restartMusic, setCustomMusic, toggleMusic, toggleSfx,
    setMusicBox, setIndoorAcoustic, updateListener, updateAmbience,
    isMusicOn: () => musicOn && (!bgmEl || !bgmEl.paused || !bgmStarted),
    isSfxOn: () => sfxOn,
    isIndoorAcoustic: () => indoorAcoustic,
    getOutdoorAcousticGain: () => (!sfxOn || silent) ? 0 : (outdoorAmbience ? outdoorAmbience.targetGain : 0),
    getContext: ensureCtx,
    getSfxBus: () => sfxBus,
    isMuted: () => !sfxOn,
    isMusicBoxOn: () => musicBoxOn,
  };
}
