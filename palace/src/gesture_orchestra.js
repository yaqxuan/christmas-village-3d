// Ratio, relative amplitude, relative decay, attack in seconds. The short,
// slightly stretched upper modes disappear well before the body of each note.
const HARP = [[1, 1, 1, .007], [2.003, .25, .55, .004], [3.012, .09, .32, .003]];
const TINE = [[1, 1, 1, .005], [2.008, .23, .54, .004], [4.08, .09, .23, .003], [1.004, .07, .94, .038]];
const ICE = [[1, 1, 1, .016], [2.01, .14, .62, .008], [2.71, .065, .37, .005], [1.003, .13, .91, .044]];
const STRINGS = [[1, 1, 1, .11], [.997, .36, .94, .14], [2.003, .16, .81, .09]];
const ORBIT = [78, 81, 76, 80, 81, 85, 81, 74];

// One bus per gesture. Its lifetime includes delayed starts and the last
// partial's release. Nothing here owns the host's context or output node.
function phrase(ctx, output, finished) {
  const bus = ctx.createGain();
  const start = ctx.currentTime + .012;
  const sources = new Set();
  const nodes = [bus];
  let scheduling = true;
  let released = false;

  function cleanup() {
    if (!nodes.length) return;
    ctx.removeEventListener?.('statechange', onStateChange);
    for (const osc of sources) osc.onended = null;
    sources.clear();
    for (const node of nodes) node.disconnect();
    nodes.length = 0;
    finished();
  }

  // A suspended clock may never deliver ended, e.g. after closing the scene.
  function abort() {
    for (const osc of sources) {
      try { osc.stop(); } catch { /* start() may itself have failed */ }
    }
    cleanup();
  }

  function onStateChange() {
    if (ctx.state !== 'running') abort();
  }

  function release() {
    if (ctx.state !== 'running') return abort();
    if (released) return;
    released = true;
    const now = ctx.currentTime;
    bus.gain.setValueAtTime(1, now);
    bus.gain.linearRampToValueAtTime(0, now + .010);
    // stop() also cancels notes whose start time is still in the future.
    for (const osc of sources) osc.stop(now + .011);
  }

  function note(modes, offset, midi, level, length, pan, from = midi) {
    const t = start + offset;
    const fundamental = 440 * 2 ** ((midi - 69) / 12);
    const stereo = ctx.createStereoPanner?.();
    if (stereo) {
      nodes.push(stereo);
      stereo.pan.value = pan;
      stereo.connect(bus);
    }
    for (const [ratio, weight, decay, attack] of modes) {
      const hz = fundamental * ratio;
      if (hz > Math.min(5200, (ctx.sampleRate || 44100) * .45)) continue;
      const osc = ctx.createOscillator();
      nodes.push(osc);
      const amp = ctx.createGain();
      nodes.push(amp);
      const end = t + length * decay;
      const peak = level * weight;
      osc.type = 'sine';
      if (from === midi) osc.frequency.value = hz;
      else {
        osc.frequency.setValueAtTime(hz * 2 ** ((from - midi) / 12), t);
        osc.frequency.exponentialRampToValueAtTime(hz, t + Math.min(.145, length * decay * .55));
      }
      const gain = amp.gain;
      gain.setValueAtTime(0, t);
      gain.linearRampToValueAtTime(peak, t + attack);
      // A broad bow swell for the pad, a falling shoulder for plucked modes.
      gain.linearRampToValueAtTime(peak * (modes === STRINGS ? .82 : .58),
        t + attack + (end - t - attack) * (modes === STRINGS ? .36 : .12));
      gain.exponentialRampToValueAtTime(peak * .001, end - .008);
      gain.linearRampToValueAtTime(0, end);
      osc.connect(amp);
      amp.connect(stereo || bus);
      sources.add(osc);
      osc.onended = () => {
        osc.onended = null;
        sources.delete(osc);
        if (!scheduling && !sources.size) cleanup();
      };
      osc.start(t);
      osc.stop(end + .002);
    }
  }

  function play(score) {
    try {
      ctx.addEventListener?.('statechange', onStateChange);
      bus.connect(output);
      score(note);
      scheduling = false;
      if (!sources.size) cleanup();
    } catch (error) {
      abort();
      throw error;
    }
  }
  return { play, release };
}

/**
 * Supply lazy getAudioContext/getOutputBus/isMuted, or { ctx, bus }.
 * An optional audio host can supply ctx, sfxBus and isSfxOn(). Never unlock
 * audio here. An explicitly supplied bus getter returning null means wait.
 */
export function createGestureOrchestra(options = {}) {
  const active = new Map();
  const next = new Map();
  let enabled = true;
  let disposed = false;
  let clock;
  let step = 0;

  function silence() {
    for (const voice of active.values()) voice.release();
  }

  function trigger(key, score, interval = .075) {
    if (!enabled || disposed) return;
    try {
      const host = options.audio ?? options;
      const muted = typeof options.isMuted === 'function' ? options.isMuted() : options.isMuted;
      if (muted || host.isSfxOn?.() === false) return silence();
      const ctx = options.getAudioContext ? options.getAudioContext() : options.ctx ?? host.ctx;
      if (!ctx || ctx.state !== 'running') return;
      if (clock !== ctx) {
        silence();
        clock = ctx;
        next.clear();
      }
      // Ignore sub-nanosecond roundoff at exact boundaries (e.g. .26 + .32).
      const now = ctx.currentTime;
      if (now + 1e-9 < (next.get(key) ?? 0)) return;
      const bus = options.getOutputBus ? options.getOutputBus() :
        'bus' in options ? options.bus : 'sfxBus' in host ? host.sfxBus : ctx.destination;
      if (!bus || (bus.context && bus.context !== ctx) || bus.gain?.value === 0) return;

      // A retrigger fades out before the next 12 ms lead-in ends. Even summing
      // every partial of all seven scores at its peak leaves headroom.
      active.get(key)?.release();
      const voice = phrase(ctx, bus, () => {
        if (active.get(key) === voice) active.delete(key);
      });
      active.set(key, voice);
      voice.play(score);
      next.set(key, now + interval);
    } catch {
      // A host may revoke its audio graph between camera frames.
    }
  }

  return {
    playOpenPalm() {
      trigger('open', note => {
        // Dmaj9, accelerating outwards into three stereo glints.
        [50, 57, 62, 66, 73, 76].forEach((pitch, i) =>
          note(HARP, [0, .085, .16, .225, .28, .325][i], pitch, .026 - i * .0015, .72, -.48 + i * .16));
        [78, 81, 86].forEach((pitch, i) =>
          note(ICE, .37 + i * .044, pitch, .012 - i * .002, .64, [.53, -.57, .12][i]));
      });
    },
    playClosedFist() {
      trigger('close', note => {
        [73, 69, 66, 50].forEach((pitch, i) =>
          note(STRINGS, i * .068, pitch, .018 + i * .004, .59, [.36, -.22, .1, 0][i]));
      });
    },
    playPinchPhoto() {
      trigger('photo', note => {
        note(TINE, 0, 81, .045, .49, -.19);
        note(TINE, .092, 86, .035, .56, .19);
      });
    },
    playVictoryConfess() {
      trigger('crown', note => {
        [50, 57, 66, 73].forEach((pitch, i) =>
          note(STRINGS, .018 * i, pitch, .015, 1.34, (i - 1.5) * .21));
        // G# catches the light just before resolving up to A.
        [69, 74, 78, 80, 81, 86].forEach((pitch, i) =>
          note(TINE, [0, .12, .21, .29, .37, .55][i], pitch,
            [.023, .022, .021, .011, .021, .018][i], i === 3 ? .29 : .84, .42 * Math.sin(i * 1.6)));
      });
    },
    playPointWish() {
      trigger('wish', note => {
        note(ICE, 0, 76, .038, .74, -.29);
        note(ICE, .18, 81, .031, .72, .31);
      });
    },
    playOrbitShimmer(speedNorm) {
      if (!Number.isFinite(speedNorm) || speedNorm <= 0) return;
      trigger('orbit', note => {
        const i = step++ % ORBIT.length;
        note(ICE, 0, ORBIT[i], .013 * Math.sqrt(Math.min(1, speedNorm)), .44, .48 * Math.sin(i * Math.PI / 4));
      }, .260);
    },
    playZoomGlide(direction) {
      const down = direction < 0 || direction === 'out' || direction === 'down' || direction === 'zoomOut';
      const up = direction > 0 || direction === 'in' || direction === 'up' || direction === 'zoomIn';
      if (!down && !up) return;
      trigger('zoom', note => {
        const sign = down ? -1 : 1;
        const first = down ? 78 : 69;
        const last = down ? 69 : 78;
        note(ICE, 0, first, .024, .41, -.24 * sign, first - sign * 2);
        note(ICE, .094, last, .018, .47, .24 * sign, 74);
      }, .320);
    },
    setEnabled(value) {
      enabled = !disposed && !!value;
      if (!enabled) silence();
    },
    dispose() {
      disposed = true;
      silence();
      active.clear();
      next.clear();
      clock = null;
    },
  };
}
