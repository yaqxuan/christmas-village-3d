// 《今夜，为你点亮冬宫》 • scene time in seconds, including the final hold.
// The waltz continues into the first 3.5 seconds of the water scene.
const acts = [
  [0, 'courtyard', [
    [.12, 'courtyardBreath'],
    [.48, 'cathedralBell'],
    [1.04, 'showFanfare'],
  ]],
  [3.2, 'palace', [
    [3.2, 'clockChime'],
    [4.48, 'palaceSymphony'],
  ]],
  [8, 'waltz', [
    [8, 'waltz'],
    [8, 'waltzTheme'],
    [11, 'carriageBells'],
    [14, 'waltzTheme'],
    [15.5, 'carolers'],
  ]],
  [16.5, 'water', [
    [16.5, 'waterfallSurge'],
    [18.5, 'gondolaSerenade'],
    [21, 'archCascade'],
  ]],
  [23, 'wish', [
    [23, 'canopyWave'],
    [24.25, 'wishLantern'],
    [27.5, 'shootingStars'],
  ]],
  [29.5, 'finale', [
    [29.5, 'treeStar'],
    // Schedules Versailles rooftop brocade barrage at +2.45s (32.30s), preceded by a 0.80s visual breath.
    [29.85, 'ferrisChase'],
    // Absolute plaza coordinates, then offsets relative to the hilltop castle.
    // Each hook fires a single immediate burst. No secondary timer queues.
    [30.45, 'firework', -24, 24, -26, 5],
    [30.65, 'firework',  24, 24, -26, 5],
    [31.3, 'firework', -13, 24, -26, 3],
    [31.5, 'firework',  13, 24, -26, 3],
    // ~0.80s calm before the 32.30s rooftop barrage and hilltop castle crescendo.
    [32.45, 'castleFirework', -6.5, 9.5, 2],
    [32.72, 'castleFirework', 7.2, 10, -2],
    [32.98, 'castleFirework', .5, 13.5, 0],
    [33.24, 'castleFirework', -2, 15.5, 1],
    [33.34, 'firework', -19, 24, -26, 5],
    [33.5, 'firework', 19, 24, -26, 5],
    // ~0.78s breathing silence so the closing heart blooms cleanly ~0.82s earlier before 36s.
    [34.28, 'firework', -15.6, 25.65, -26, 4],
  ]],
];
const score = acts.flatMap(([, , cues]) => cues);

// Hooks receive (scheduledSceneTime, ...args) and may return a cancellation
// function. Map fireworks to fx.fireworkAt, since grandFinale and the old
// castle action both enqueue additional bursts outside the director.
export function createShowDirector(hooks = {}) {
  let active = null;

  function stop() {
    const run = active;
    if (!run) return;
    active = null;
    for (const cancel of run.cancellations) cancel();
  }

  function start(now) {
    stop();
    active = { start: now, act: 0, next: 0, cancellations: [] };
  }

  function update(now) {
    const run = active;
    if (!run) return;
    const elapsed = now - run.start + 1e-9;
    while (run.act + 1 < acts.length && elapsed >= acts[run.act + 1][0]) run.act++;
    while (run.next < score.length && elapsed >= score[run.next][0]) {
      const [at, name, ...args] = score[run.next++];
      const cancel = hooks[name]?.(run.start + at, ...args);
      // A hook can synchronously stop or replace this performance.
      if (active !== run) {
        if (typeof cancel === 'function') cancel();
        return;
      }
      if (typeof cancel === 'function') run.cancellations.push(cancel);
    }
    if (elapsed >= 36) stop();
  }

  return {
    start, stop, update,
    isRunning: () => active !== null,
    getPhase: () => active ? acts[active.act][1] : 'idle',
  };
}
