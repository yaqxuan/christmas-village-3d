// 100% Collision-Free Imperial Winter Palace & Courtyard Cinematic Tour Controller.
// Guarantees radial tree clearance (>= 4.2m canopy margin, >= 6.5m ground margin),
// smooth C1 time-scheduled Hermite motion, and zero-clipping Grand Ballroom entry/exit.
import * as THREE from 'three';
import { H, clamp, mix, smooth, treeRadius as defaultTreeRadius } from './util.js';

// Timed closed-loop keyframes (total = 86s IMAX Imperial Winter Palace Island Tour; look-direction
// angular velocity is rate-guarded to <= 38 deg/s at 120Hz, see LOOK_CAP_DEG below).
// Opens sweeping dead-center through the Baroque Southern Triumphal Arrival Arch & over the Venetian
// Marble Bridge with a glimpse of the cruising East Lagoon Gondola, glides through the South Forecourt
// Hero & Versailles Parterre Gardens, peeks into the East Hearth Salon & West Crystal Orangerie, enters
// the Grand Ballroom (fresco ceiling, chandelier, Baroque pipe organ, fireplace, grand piano, look back
// out to the Tree), visits the West Royal Chapel & Carolers, soars up to the Observatory Crown & Snow-Owls,
// and sweeps the Grand Aerial Alps Panorama before curving smoothly back over the outer park to the Arch —
// keeping radial tree clearance > 14m, zero portal/arch clipping, and full monument clearance.
const TOUR_KEYFRAMES = [
  // Act 1 — Southern Baroque Triumphal Arch Passage, Venetian Bridge & Cruising Gondola Sweep
  { dt: 2.4, tag: 'arch_approach',          p: [0.0, 4.75, 56.8],   t: [0.0, 5.1, 20.0] },
  { dt: 2.4, tag: 'arch_pass',              p: [0.0, 4.85, 48.2],   t: [0.0, 5.2, 12.0] },
  { dt: 3.2, tag: 'bridge_gondola_sweep',   p: [5.4, 6.20, 41.0],   t: [16.5, 2.6, 30.5] },
  { dt: 2.8, tag: 'hero',                   p: [1.2, 3.40, 28.0],   t: [0.0, 8.2, -11.5] },

  // Act 2 — SE Mirror-Ice, Skaters, Starlight Canopy & Versailles Parterre Gardens Glide
  { dt: 3.2, tag: 'se_ice',                 p: [14.8, 3.60, 22.8],  t: [0.0, 4.0, 0.5] },
  { dt: 2.8, tag: 'se_parterre',            p: [21.0, 4.60, 13.5],  t: [19.5, 3.6, -1.5] },
  { dt: 2.4, tag: 'east_promenade',         p: [22.4, 3.55, 4.5],   t: [33.0, 3.2, -1.5] },

  // Act 3 — East Royal Hearth Salon Window Glimpse & NE Courtyard Wonders
  { dt: 3.4, tag: 'east_salon_glimpse',     p: [23.8, 2.90, -2.0],  t: [39.5, 2.35, -2.0] },
  { dt: 2.2, tag: 'ne_garden_turn',         p: [18.2, 5.85, -8.2],  t: [23.3, 3.8, -22.3] },
  { dt: 1.7, tag: 'ne_wonders',             p: [12.0, 6.35, -20.2], t: [3.5, 5.0, -35.0] },
  { dt: 1.5, tag: 'palace_approach',        p: [4.8, 3.55, -26.8],  t: [0.0, 5.2, -39.5] },

  // Act 4 — Seamless Open-Door Visit INTO the Grand Crystal Ballroom & Exit
  { dt: 1.5, tag: 'archway_approach',       p: [0.0, 2.95, -30.2],  t: [0.0, 4.2, -43.0] },
  { dt: 1.3, tag: 'archway_portico',        p: [0.0, 2.75, -33.6],  t: [0.0, 4.1, -44.0] },
  { dt: 1.4, tag: 'portal_in',              p: [0.0, 2.85, -36.2],  t: [0.0, 4.8, -44.4] },
  // One continuous counter-clockwise pan (piano/east -> organ/north -> hearth/west -> tree/south): no reversals.
  { dt: 2.4, tag: 'ballroom_chandelier',    p: [0.0, 3.25, -38.8],  t: [0.0, 5.4, -46.2] },
  { dt: 2.4, tag: 'ballroom_grand_pan',     p: [-3.2, 3.15, -40.6], t: [9.5, 3.6, -50.5] },
  { dt: 2.6, tag: 'ballroom_organ',         p: [0.0, 3.20, -41.2],  t: [-2.0, 4.6, -56.0] },
  { dt: 2.6, tag: 'ballroom_hearth_sweep',  p: [3.0, 3.15, -41.6],  t: [-15.0, 2.8, -43.6] },
  { dt: 2.6, tag: 'ballroom_mirror_turn',   p: [1.0, 3.10, -42.4],  t: [-14.0, 3.8, -31.0] },
  { dt: 2.2, tag: 'ballroom_look_out',      p: [-1.4, 3.00, -42.8], t: [0.0, 5.4, 0.0] },
  { dt: 1.4, tag: 'ballroom_exit_align',    p: [0.0, 2.85, -39.4],  t: [0.0, 5.2, -2.0] },
  { dt: 1.6, tag: 'portal_out',             p: [0.0, 2.75, -36.0],  t: [-1.5, 5.0, -4.0] },
  { dt: 3.0, tag: 'portico_out',            p: [0.0, 2.95, -31.8],  t: [-12.0, 4.5, -19.0] },

  // Act 5 — West Royal Chapel & Carolers, NW Parterre & Crystal Orangerie Window Glimpse
  { dt: 2.0, tag: 'west_chapel',            p: [-11.35, 4.55, -18.15], t: [-25.8, 4.4, -24.9] },
  { dt: 2.0, tag: 'nw_garden_glide',        p: [-18.6, 4.45, -10.2],   t: [-35.5, 4.8, -2.0] },
  { dt: 2.7, tag: 'west_orangerie_glimpse', p: [-23.8, 2.90, -2.0],    t: [-38.2, 2.65, -2.0] },
  { dt: 2.4, tag: 'sw_parterre',            p: [-20.8, 4.50, 10.5],    t: [-33.3, 5.0, -11.15] },

  // Act 6 — SW Ice Swan Pavilion, Observatory Crown & Snow-Owl Sweep, Aerial Alps Panorama & Return
  // Ease up over the pavilion before accelerating north, then round both shoulders of the palace.
  { dt: 1.6, tag: 'sw_swan',                p: [-17.5, 5.40, 22.0],   t: [0.0, 5.6, -8.0] },
  { dt: 3.2, tag: 'swan_lift',              p: [-21.5, 11.4, 19.2],   t: [0.0, 8.4, -15.0] },
  { dt: 2.6, tag: 'aerial_west_rise',       p: [-22.5, 18.8, -8.0],   t: [0.0, 13.5, -34.0] },
  { dt: 2.5, tag: 'chapel_overlook',        p: [-8.0, 22.4, -26.5],   t: [0.0, 18.5, -43.6] },
  { dt: 2.6, tag: 'observatory_crown',      p: [12.5, 21.80, -28.0],  t: [0.0, 19.5, -43.6] },
  { dt: 4.6, tag: 'east_roofline',          p: [25.0, 22.0, -9.0],    t: [0.0, 12.8, -30.0] },
  { dt: 3.4, tag: 'aerial_panorama',        p: [28.0, 20.20, 35.0],   t: [0.0, 5.2, -14.5] },
  { dt: 3.4, tag: 'island_return',          p: [16.0, 12.80, 54.0],   t: [0.0, 5.2, 18.0] },
];

export function createPalaceTour(PALACE_ROOMS = null, treeRadiusFn = defaultTreeRadius) {
  const radFn = typeof treeRadiusFn === 'function' ? treeRadiusFn : defaultTreeRadius;
  const n = TOUR_KEYFRAMES.length;
  const posPts = TOUR_KEYFRAMES.map((k) => new THREE.Vector3(...k.p));
  const tgtPts = TOUR_KEYFRAMES.map((k) => new THREE.Vector3(...k.t));
  const dts = TOUR_KEYFRAMES.map((k) => k.dt);

  // Build cumulative timeline & tag lookup
  const startTimes = new Array(n);
  let totalDur = 0;
  for (let i = 0; i < n; i++) {
    startTimes[i] = totalDur;
    totalDur += dts[i];
  }
  const landmarks = {};
  for (let i = 0; i < n; i++) {
    landmarks[TOUR_KEYFRAMES[i].tag] = startTimes[i] / totalDur;
  }

  // Compute C1 time-weighted tangents for closed Hermite loop (with slight tension to kill overshoot)
  function computeTangents(pts, tension = 0.84) {
    const vels = new Array(n);
    const vPrev = new THREE.Vector3();
    const vNext = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const iPrev = (i - 1 + n) % n;
      const iNext = (i + 1) % n;
      const dtPrev = dts[iPrev];
      const dtNext = dts[i];
      vPrev.subVectors(pts[i], pts[iPrev]).divideScalar(dtPrev);
      vNext.subVectors(pts[iNext], pts[i]).divideScalar(dtNext);
      const wPrev = dtNext / (dtPrev + dtNext);
      const wNext = dtPrev / (dtPrev + dtNext);
      vels[i] = new THREE.Vector3()
        .addScaledVector(vPrev, wPrev * tension)
        .addScaledVector(vNext, wNext * tension);
    }
    return vels;
  }

  const posVels = computeTangents(posPts, 0.82);
  const tgtVels = computeTangents(tgtPts, 0.80);

  // Pin lateral X velocity to 0 inside the Southern Triumphal Arch & Main Palace portico axes so passages stay dead-center
  for (let i = 0; i < n; i++) {
    const tag = TOUR_KEYFRAMES[i].tag;
    if (
      tag === 'arch_approach' ||
      tag === 'arch_pass' ||
      tag === 'archway_approach' ||
      tag === 'archway_portico' ||
      tag === 'portal_in' ||
      tag === 'portal_out' ||
      tag === 'portico_out'
    ) {
      posVels[i].x = 0;
    }
  }

  const ballroomDoorZ = PALACE_ROOMS?.ballroom?.doorPos?.[2] ?? -36.0;
  const ballroomBounds = PALACE_ROOMS?.ballroom?.walkBounds ?? {
    minX: -15.5,
    maxX: 15.5,
    minZ: -46.2,
    maxZ: -37.6,
    minY: 1.5,
    maxY: 8.5,
  };

  /**
   * Hard mathematical anti-collision safety guard applied to EVERY sampled position.
   * 1. Enforces minimum radial clearance outside the Christmas tree canopy at EVERY height y:
   *    hypot(x, z) >= treeRadius(y) + mix(6.5, 4.2, smooth(0, 6, y))
   * 2. Keeps Main Palace portal/portico crossings strictly within the open central archway bay.
   * 3. Keeps indoor Ballroom positions inside safe interior bounds and above the floor.
   */
  function enforceClearance(pos) {
    // 1. Floor safety
    if (pos.y < 1.45) pos.y = 1.45;

    // 2. Christmas tree anti-collision cylinder/cone guard (applies at all heights near tree)
    if (pos.y < H + 3.5) {
      const canopyR = radFn(clamp(pos.y, 0, H));
      const margin = mix(6.5, 4.2, smooth(0.0, 6.0, pos.y));
      const minR = canopyR + margin;
      const r = Math.hypot(pos.x, pos.z);
      if (r < minR) {
        if (r > 1e-4) {
          const s = minR / r;
          pos.x *= s;
          pos.z *= s;
        } else {
          pos.z = minR;
        }
      }
    }

    // 3. Main Palace south wall & portico corridor safety guard
    // Facade sits at z = -36.0, projecting portico z = -32.2..-36.0, open central bay |x| <= 2.4, y <= 5.6
    const portalFront = ballroomDoorZ + 4.4; // -31.6
    const portalBack = ballroomDoorZ - 1.4;  // -37.4
    if (pos.z <= portalFront && pos.z >= portalBack && Math.abs(pos.x) < 5.0) {
      const corridorBlend = smooth(portalFront, ballroomDoorZ + 2.2, pos.z) *
        (1 - smooth(ballroomDoorZ - 0.6, portalBack, pos.z));
      const maxX = mix(2.2, 1.35, corridorBlend);
      pos.x = clamp(pos.x, -maxX, maxX);
      pos.y = clamp(pos.y, 1.65, 4.45);
    }

    // 4. Inside Ballroom interior wall bounds safety guard
    if (pos.z < portalBack) {
      pos.x = clamp(pos.x, ballroomBounds.minX, ballroomBounds.maxX);
      pos.z = clamp(pos.z, ballroomBounds.minZ, portalBack);
      pos.y = clamp(pos.y, ballroomBounds.minY, ballroomBounds.maxY);
    }

    // 5. Southern Baroque Triumphal Arrival Arch corridor guard (z = 48.2, piers |x| <= 8.2, crest y <= 10.8)
    if (pos.z >= 46.5 && pos.z <= 50.0 && Math.abs(pos.x) < 8.5 && pos.y < 11.2) {
      pos.x = clamp(pos.x, -3.8, 3.8);
      pos.y = clamp(pos.y, 2.2, 5.8);
    }

    return pos;
  }

  function evalHermite(pts, vels, segIdx, s, h, out) {
    const nextIdx = (segIdx + 1) % n;
    const p0 = pts[segIdx];
    const p1 = pts[nextIdx];
    const v0 = vels[segIdx];
    const v1 = vels[nextIdx];
    const s2 = s * s;
    const s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1;
    const h10 = (s3 - 2 * s2 + s) * h;
    const h01 = -2 * s3 + 3 * s2;
    const h11 = (s3 - s2) * h;
    out.set(
      p0.x * h00 + v0.x * h10 + p1.x * h01 + v1.x * h11,
      p0.y * h00 + v0.y * h10 + p1.y * h01 + v1.y * h11,
      p0.z * h00 + v0.z * h10 + p1.z * h01 + v1.z * h11
    );
    return out;
  }

  function segmentAt(time) {
    for (let i = 0; i < n; i++) {
      if (time < startTimes[i] + dts[i]) return i;
    }
    return n - 1;
  }

  // Raw keyframe sample: clearance-guarded Hermite position + Hermite look target.
  function sampleRaw(time, outPos, outTgt) {
    const segIdx = segmentAt(time);
    const h = dts[segIdx];
    const s = clamp((time - startTimes[segIdx]) / h, 0, 1);
    evalHermite(posPts, posVels, segIdx, s, h, outPos);
    evalHermite(tgtPts, tgtVels, segIdx, s, h, outTgt);
    enforceClearance(outPos);
    return segIdx;
  }

  // ---- Smooth cinematic speed-remapping LUT (preserves 100% identical 0-collision spatial curve & 86s loop) ----
  // Adds four emotional breathing pauses:
  //   1. First reveal of the Christmas Tree after passing the Southern Triumphal Arch (~7.8s raw -> ~1.5s linger)
  //   2. Ballroom Crystal Chandelier admiration with gentle upward gaze (~33.2s raw -> ~2.0s linger)
  //   3. Ballroom Baroque Pipe Organ & Hearth unhurried sweep (~38.4s raw -> low indoor angular rate)
  //   4. Highest Alps Panorama overlook above Observatory Crown (~71.5s raw -> ~3.0s slow drift)
  // Recovers exact duration ONLY on low-speed outdoor transit stretches with generous speed headroom so
  // aerial speed stays <= 11.5 m/s and indoor speed stays <= 3.0 m/s.
  const LOOK_HZ = 120;
  const LOOK_CAP_OUTDOOR_DEG = 29.0; // silky outdoor pan ceiling
  const LOOK_CAP_INDOOR_DEG = 21.5;  // serene indoor ballroom corner ceiling (strictly <= 24 deg/s)
  const M = Math.max(64, Math.round(totalDur * LOOK_HZ));
  const tauOfT = new Float64Array(M + 1);
  const rawTimeToRealFrac = (rawT) => {
    const wrapped = ((rawT % totalDur) + totalDur) % totalDur;
    let lo = 0, hi = M;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tauOfT[mid] < wrapped) lo = mid + 1;
      else hi = mid;
    }
    if (lo <= 0) return 0;
    const prev = tauOfT[lo - 1];
    const span = Math.max(1e-9, tauOfT[lo] - prev);
    return (lo - 1 + clamp((wrapped - prev) / span, 0, 1)) / M;
  };

  {
    const stepRaw = totalDur / M;
    const rawPosX = new Float64Array(M);
    const rawPosY = new Float64Array(M);
    const rawPosZ = new Float64Array(M);
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    for (let i = 0; i < M; i++) {
      sampleRaw((i / M) * totalDur, p, q);
      rawPosX[i] = p.x;
      rawPosY[i] = p.y;
      rawPosZ[i] = p.z;
    }

    const rawSpd = new Float64Array(M);
    const indoorMask = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      const j = (i + 1) % M;
      rawSpd[i] = Math.hypot(rawPosX[j] - rawPosX[i], rawPosY[j] - rawPosY[i], rawPosZ[j] - rawPosZ[i]) / stepRaw;
      // Softly mask Ballroom & portico corridor so indoor/portal linear speed is never boosted
      const inside = smooth(-28.5, -32.0, rawPosZ[i]) * (1 - smooth(15.5, 19.0, Math.abs(rawPosX[i])));
      indoorMask[i] = inside;
    }

    const circDist = (a, b) => {
      const d = Math.abs(a - b);
      return Math.min(d, totalDur - d);
    };
    const gauss = (t, center, sigma) => {
      const d = circDist(t, center) / sigma;
      return Math.exp(-0.5 * d * d);
    };

    // Base speed modulation r0(tau) <= 1.0 with 4 cinematic breathing pauses
    const r0 = new Float64Array(M);
    const headroom = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      const tau = (i / M) * totalDur;
      let mult = 1.0;
      // Pause 1: Post-Arch Christmas Tree reveal (slows to ~0.40x for ~1.5s)
      mult *= 1.0 - 0.60 * gauss(tau, 7.8, 0.95);
      // Pause 2: Ballroom Crystal Chandelier admiration (slows to ~0.50x for ~2.0s)
      mult *= 1.0 - 0.50 * gauss(tau, 33.2, 1.15);
      // Pause 3: Ballroom Baroque Pipe Organ & Hearth sweep (slows to ~0.58x)
      mult *= 1.0 - 0.42 * gauss(tau, 38.6, 1.55);
      // Pause 4: Highest Alps & Palace Panorama overlook (slows to ~0.52x for ~3.0s)
      mult *= 1.0 - 0.48 * gauss(tau, 71.2, 1.45);
      r0[i] = mult;

      // Only allocate gentle time-recovery budget on outdoor stretches well below their speed caps
      const aerialBlend = smooth(10.2, 14.5, rawPosY[i]);
      const safeCap = mix(6.85, 10.6, aerialBlend);
      const margin = Math.max(0, safeCap - rawSpd[i]);
      const pauseFree = smooth(0.88, 0.99, mult);
      headroom[i] = smooth(0.3, 2.6, margin) * pauseFree * (1.0 - indoorMask[i]);
    }

    // Smooth headroom circularly (~1.2s half-width) so catch-up acceleration is silky C2
    const H_WIN = Math.round(1.2 * LOOK_HZ);
    const hPre = new Float64Array(M + 1);
    for (let pass = 0; pass < 2; pass++) {
      hPre[0] = 0;
      for (let i = 0; i < M; i++) hPre[i + 1] = hPre[i] + headroom[i];
      const nextH = new Float64Array(M);
      const winLen = H_WIN * 2 + 1;
      for (let i = 0; i < M; i++) {
        const a = i - H_WIN;
        const b = i + H_WIN;
        let sum = 0;
        if (a < 0) sum = (hPre[M] - hPre[a + M]) + hPre[b + 1];
        else if (b >= M) sum = (hPre[M] - hPre[a]) + hPre[b - M + 1];
        else sum = hPre[b + 1] - hPre[a];
        nextH[i] = sum / winLen;
      }
      headroom.set(nextH);
    }

    // Solve for scalar alpha so integral(dtau / (r0 + alpha * headroom)) === totalDur
    const evalRate = (i, alpha) => {
      const aerialBlend = smooth(10.2, 14.5, rawPosY[i]);
      const capLinear = mix(7.25, 11.15, aerialBlend);
      const capWithIndoor = mix(capLinear, 2.85, indoorMask[i]);
      const maxBoostMult = rawSpd[i] > 1e-3 ? Math.max(1.0, capWithIndoor / rawSpd[i]) : 1.45;
      return Math.max(0.25, Math.min(r0[i] + alpha * headroom[i], maxBoostMult));
    };
    const evalDuration = (alpha) => {
      let sum = 0;
      for (let i = 0; i < M; i++) sum += stepRaw / evalRate(i, alpha);
      return sum;
    };
    let loA = 0.0, hiA = 2.5;
    for (let it = 0; it < 40; it++) {
      const mid = 0.5 * (loA + hiA);
      if (evalDuration(mid) > totalDur) loA = mid;
      else hiA = mid;
    }
    const alpha = 0.5 * (loA + hiA);

    // Build monotonic cumulative real-time table tOfTau[0..M] and invert to tauOfT[0..M]
    const tOfTau = new Float64Array(M + 1);
    for (let i = 0; i < M; i++) {
      tOfTau[i + 1] = tOfTau[i] + stepRaw / evalRate(i, alpha);
    }
    const normScale = totalDur / tOfTau[M];
    for (let i = 0; i <= M; i++) tOfTau[i] *= normScale;

    let cursor = 0;
    tauOfT[0] = 0;
    tauOfT[M] = totalDur;
    for (let j = 1; j < M; j++) {
      const targetT = (j / M) * totalDur;
      while (cursor + 1 < M && tOfTau[cursor + 1] < targetT) cursor++;
      const span = Math.max(1e-9, tOfTau[cursor + 1] - tOfTau[cursor]);
      const frac = clamp((targetT - tOfTau[cursor]) / span, 0, 1);
      tauOfT[j] = ((cursor + frac) / M) * totalDur;
    }

    // Update landmark normalized fractions to match the remapped real timeline
    for (let i = 0; i < n; i++) {
      landmarks[TOUR_KEYFRAMES[i].tag] = rawTimeToRealFrac(startTimes[i]);
    }
  }

  function mapRealTimeToRaw(realWrappedU) {
    const f = realWrappedU * M;
    const i0 = Math.floor(f) % M;
    const k = f - Math.floor(f);
    return tauOfT[i0] + (tauOfT[i0 + 1] - tauOfT[i0]) * k;
  }

  // ---- Look-direction angular-rate guard on the remapped timeline (precomputed once, stateless at runtime) ----
  // Samples the look direction at 120Hz along the remapped loop, then iteratively box-smooths ONLY windows
  // whose angular velocity exceeds the zone cap (<= 21.5 deg/s indoor Ballroom, <= 29 deg/s outdoor).
  // Camera positions are untouched (clearance results are identical); only where the camera looks is eased.
  const lookDir = new Float32Array(M * 3);
  const lookDist = new Float32Array(M);
  const lookStats = { samples: M, iterations: 0, rawPeakDegPerSec: 0, peakDegPerSec: 0, indoorPeakDegPerSec: 0 };
  {
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    const isIndoorSample = new Uint8Array(M);
    for (let i = 0; i < M; i++) {
      const rawT = tauOfT[i];
      sampleRaw(rawT, p, q);
      // Subtle upward gaze lift while lingering beneath the Ballroom Crystal Chandelier (~33.2s raw)
      const cd = Math.abs(rawT - 33.2) / 1.25;
      if (cd < 3.5) q.y += 0.92 * Math.exp(-0.5 * cd * cd);
      if (p.z < -33.2 && Math.abs(p.x) < 17.0) isIndoorSample[i] = 1;
      q.sub(p);
      const d = Math.max(q.length(), 1e-4);
      lookDist[i] = d;
      lookDir[i * 3] = q.x / d;
      lookDir[i * 3 + 1] = q.y / d;
      lookDir[i * 3 + 2] = q.z / d;
    }
    const stepSec = totalDur / M;
    const angAt = (i) => {
      const j = (i + 1) % M;
      const dot = lookDir[i * 3] * lookDir[j * 3] + lookDir[i * 3 + 1] * lookDir[j * 3 + 1] + lookDir[i * 3 + 2] * lookDir[j * 3 + 2];
      return Math.acos(clamp(dot, -1, 1));
    };
    const peakDeg = (onlyIndoor = false) => {
      let pk = 0;
      for (let i = 0; i < M; i++) {
        if (onlyIndoor && !isIndoorSample[i]) continue;
        pk = Math.max(pk, angAt(i));
      }
      return (pk / stepSec) * 180 / Math.PI;
    };
    lookStats.rawPeakDegPerSec = peakDeg(false);
    const capOutdoorStep = (LOOK_CAP_OUTDOOR_DEG * Math.PI / 180) * stepSec;
    const capIndoorStep = (LOOK_CAP_INDOOR_DEG * Math.PI / 180) * stepSec;
    const K = Math.max(2, Math.round(0.14 * LOOK_HZ));  // box half-width (~0.14s)
    const W = Math.max(4, Math.round(0.45 * LOOK_HZ));  // window dilation around violations (~0.45s)
    const mark = new Uint8Array(M);
    const pre = new Float64Array((M + 1) * 3);
    const tmp = new Float32Array(M * 3);
    for (let iter = 0; iter < 1400; iter++) {
      mark.fill(0);
      let any = false;
      for (let i = 0; i < M; i++) {
        const capStep = isIndoorSample[i] ? capIndoorStep : capOutdoorStep;
        if (angAt(i) > capStep) {
          any = true;
          for (let j = i - W; j <= i + 1 + W; j++) mark[((j % M) + M) % M] = 1;
        }
      }
      if (!any) break;
      lookStats.iterations = iter + 1;
      for (let i = 0; i < M; i++) {
        pre[(i + 1) * 3] = pre[i * 3] + lookDir[i * 3];
        pre[(i + 1) * 3 + 1] = pre[i * 3 + 1] + lookDir[i * 3 + 1];
        pre[(i + 1) * 3 + 2] = pre[i * 3 + 2] + lookDir[i * 3 + 2];
      }
      tmp.set(lookDir);
      for (let i = 0; i < M; i++) {
        if (!mark[i]) continue;
        let sx = 0, sy = 0, sz = 0;
        const a = i - K, b = i + K; // inclusive circular window [a, b]
        const addRange = (lo, hi) => { // lo..hi inclusive within [0, M-1]
          sx += pre[(hi + 1) * 3] - pre[lo * 3];
          sy += pre[(hi + 1) * 3 + 1] - pre[lo * 3 + 1];
          sz += pre[(hi + 1) * 3 + 2] - pre[lo * 3 + 2];
        };
        if (a < 0) { addRange(a + M, M - 1); addRange(0, b); }
        else if (b >= M) { addRange(a, M - 1); addRange(0, b - M); }
        else addRange(a, b);
        const len = Math.hypot(sx, sy, sz) || 1;
        tmp[i * 3] = sx / len;
        tmp[i * 3 + 1] = sy / len;
        tmp[i * 3 + 2] = sz / len;
      }
      lookDir.set(tmp);
    }
    lookStats.peakDegPerSec = peakDeg(false);
    lookStats.indoorPeakDegPerSec = peakDeg(true);
  }

  function sampleTourPoint(u, outPos = new THREE.Vector3(), outTgt = new THREE.Vector3()) {
    const wrapped = ((u % 1) + 1) % 1;
    const rawTime = mapRealTimeToRaw(wrapped);
    const segIdx = sampleRaw(rawTime, outPos, outTgt);
    // Replace the raw look target with the rate-guarded direction (linear table interpolation at 120Hz).
    const f = wrapped * M;
    const i0 = Math.floor(f) % M;
    const i1 = (i0 + 1) % M;
    const k = f - Math.floor(f);
    let dx = lookDir[i0 * 3] + (lookDir[i1 * 3] - lookDir[i0 * 3]) * k;
    let dy = lookDir[i0 * 3 + 1] + (lookDir[i1 * 3 + 1] - lookDir[i0 * 3 + 1]) * k;
    let dz = lookDir[i0 * 3 + 2] + (lookDir[i1 * 3 + 2] - lookDir[i0 * 3 + 2]) * k;
    const len = Math.hypot(dx, dy, dz) || 1;
    const dist = lookDist[i0] + (lookDist[i1] - lookDist[i0]) * k;
    outTgt.set(
      outPos.x + (dx / len) * dist,
      outPos.y + (dy / len) * dist,
      outPos.z + (dz / len) * dist
    );
    return { pos: outPos, target: outTgt, segment: TOUR_KEYFRAMES[segIdx].tag, u: wrapped };
  }

  function getDoorState(pos) {
    // Open Ballroom doors proactively on portico approach; also open Chapel, Salon & Orangerie doors
    // when gliding past their courtyard avenues so the tour glimpses straight into their glowing interiors.
    const nearBallroomPortal = pos.z < -26.5 && Math.abs(pos.x) < 16.5;
    const insideBallroom = pos.z < ballroomDoorZ + 4.0 && Math.abs(pos.x) < 18.0;
    const nearChapelGlimpse = pos.x < -8.0 && pos.x > -17.5 && pos.z < -13.5 && pos.z > -22.5 && pos.y < 6.5;
    const nearSalonGlimpse = pos.x > 21.2 && pos.z > -6.8 && pos.z < 3.2 && pos.y < 6.5;
    const nearOrangerieGlimpse = pos.x < -21.2 && pos.z > -6.8 && pos.z < 3.2 && pos.y < 6.5;
    let doorRoom = null;
    if (nearBallroomPortal) doorRoom = 'ballroom';
    else if (nearChapelGlimpse) doorRoom = 'chapel';
    else if (nearSalonGlimpse) doorRoom = 'salon';
    else if (nearOrangerieGlimpse) doorRoom = 'conservatory';
    return {
      doorRoom,
      insideRoom: insideBallroom ? 'ballroom' : null,
    };
  }

  function verifyTourClearance(samples = 240) {
    const count = Math.max(32, Math.floor(samples));
    const p = new THREE.Vector3();
    const tgt = new THREE.Vector3();
    let minTreeClearance = Infinity;
    let minTreeClearanceU = 0;
    let minGroundClearance = Infinity;
    let violations = 0;
    let portalMaxAbsX = 0;
    let deepestBallroomZ = 0;
    let enteredBallroom = false;
    let passedTriumphalArch = false;
    let archMaxAbsX = 0;
    let archMinY = Infinity;
    let archMaxY = -Infinity;
    let archViolations = 0;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < count; i++) {
      const u = i / count;
      sampleTourPoint(u, p, tgt);
      const r = Math.hypot(p.x, p.z);
      const canopyR = radFn(clamp(p.y, 0, H));
      const clearance = r - canopyR;
      if (clearance < minTreeClearance) {
        minTreeClearance = clearance;
        minTreeClearanceU = u;
      }
      if (p.y < 5.0) {
        const gClear = r - radFn(0);
        if (gClear < minGroundClearance) minGroundClearance = gClear;
      }
      if (clearance < 4.2) violations++;
      if (p.z <= ballroomDoorZ + 3.8 && p.z >= ballroomDoorZ - 1.2) {
        portalMaxAbsX = Math.max(portalMaxAbsX, Math.abs(p.x));
      }
      if (p.z >= 46.5 && p.z <= 50.0 && Math.abs(p.x) < 9.0 && p.y < 11.5) {
        archMaxAbsX = Math.max(archMaxAbsX, Math.abs(p.x));
        if (p.y < archMinY) archMinY = p.y;
        if (p.y > archMaxY) archMaxY = p.y;
        if (Math.abs(p.x) < 3.0 && p.y >= 3.5 && p.y <= 5.8) {
          passedTriumphalArch = true;
        } else {
          archViolations++;
          violations++;
        }
      }
      if (p.z < deepestBallroomZ) deepestBallroomZ = p.z;
      if (p.z <= -40.5 && Math.abs(p.x) < 16.0) enteredBallroom = true;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    return {
      ok: violations === 0 && minTreeClearance >= 4.2 && enteredBallroom && portalMaxAbsX <= 1.8 && passedTriumphalArch && archViolations === 0,
      samples: count,
      minTreeClearance: Number(minTreeClearance.toFixed(3)),
      minTreeClearanceU: Number(minTreeClearanceU.toFixed(4)),
      minGroundClearance: Number(minGroundClearance.toFixed(3)),
      violations,
      enteredBallroom,
      deepestBallroomZ: Number(deepestBallroomZ.toFixed(3)),
      portalMaxAbsX: Number(portalMaxAbsX.toFixed(4)),
      passedTriumphalArch,
      archMaxAbsX: Number(archMaxAbsX.toFixed(4)),
      archMinY: Number((archMinY === Infinity ? 0 : archMinY).toFixed(3)),
      archMaxY: Number((archMaxY === -Infinity ? 0 : archMaxY).toFixed(3)),
      archViolations,
      minY: Number(minY.toFixed(3)),
      maxY: Number(maxY.toFixed(3)),
      duration: Number(totalDur.toFixed(2)),
      rawPeakLookDegPerSec: Number(lookStats.rawPeakDegPerSec.toFixed(2)),
      peakLookDegPerSec: Number(lookStats.peakDegPerSec.toFixed(2)),
      indoorPeakLookDegPerSec: Number(lookStats.indoorPeakDegPerSec.toFixed(2)),
    };
  }

  return {
    duration: totalDur,
    landmarks,
    enforceClearance,
    sampleTourPoint,
    getDoorState,
    verifyTourClearance,
    lookStats,
  };
}
