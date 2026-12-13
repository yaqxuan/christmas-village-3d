// Full-island precision terrain height, seamless ground-portal collision,
// room bounds, teleport portal pads, and anti-clipping 3rd-person camera collider.
// Zero external dependencies; designed for < 0.05ms/frame in palace_v21.

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------
// Verified Source Constants (matched 1:1 against palace.js, palace_interiors.js,
// palace_moat.js, royal_gateway.js, chapel_interior.js, architecture.js,
// observatory.js, clocktower_interior.js, treasury_interior.js, env.js,
// ice_surface.js, props.js, deco.js, wonders.js, plaza_art.js, royal_gardens.js,
// royal_life.js, util.js)
// ---------------------------------------------------------------------------

const DEFAULT_CATHEDRAL_POS = { x: -18.5, y: 0, z: -21.5 };
const DEFAULT_CATHEDRAL_YAW = 0.60;

// Frozen Starlight Moat & Venetian Marble Arrival Bridge (palace_moat.js)
const MOAT_R_IN = 36.5;
const MOAT_R_OUT = 44.5;
const MOAT_R_MID = 40.5;
const MOAT_BANK_IN = 36.20;   // inner stone quay wall (MOAT_R_IN - 0.28)
const MOAT_BANK_OUT = 44.80;  // outer stone quay wall (MOAT_R_OUT + 0.28)
const MOAT_MAX_ANG = 73.2 * DEG;
const BRIDGE_Z0 = 40.5;
const BRIDGE_HALF_L = 5.7;
const BRIDGE_Z_MIN = 34.8;
const BRIDGE_Z_MAX = 46.2;

// Island outer boundary
const WALK_OUTER_R = 56.0;
const FLY_OUTER_R = 64.0;
const FLY_OUTER_MAX_Y = 42.0;

// Sapphire mirror-ice rink band (ice_surface.js / env.js / skaters.js)
const ICE_R_IN = 4.65;
const ICE_R_OUT = 11.25;

// Tree Sanctuary Octagonal Plinth (deco.js A_OUT=4.78, util.js RB=5.3)
const DEFAULT_TREE_FENCE_R = 4.85;

// Observatory dome geometry (observatory.js)
const OBS_X = 0.0;
const OBS_Z = -43.6;
const OBS_FLOOR_Y = 17.24;
const OBS_WALK_MAX_R = 4.35;
const OBS_ORRERY_R = 0.90; // +0.38 playerR => 1.28m (matches ORRERY_KEEP_R=1.24)

// Clocktower chamber (clocktower_interior.js)
const CLOCK_FLOOR_Y = 12.60;

// Underground Faberge Treasury (treasury_interior.js)
const TREASURY_FLOOR_Y = -6.00;

// Palace ground interiors floor elevation (palace.js / palace_interiors.js)
const PALACE_FLOOR_Y = 0.04;

// Gothic Chapel nave floor & sanctuary dais (chapel_interior.js)
const CHAPEL_FLOOR_Y = 0.295;
const CHAPEL_WALK_LOCAL = { minX: -2.14, maxX: 2.14, minZ: -2.22, maxZ: 2.78 };

// Room metadata (verified exact floor, ceiling, and walkBounds from source)
const DEFAULT_ROOM_SPECS = {
  ballroom: {
    id: 'ballroom',
    label: '👑 冬宫水晶宴会厅',
    floorY: PALACE_FLOOR_Y,
    ceilingY: 11.90,
    maxFlyY: 10.20,
    groundEnterable: true,
    walkBounds: { minX: -15.5, maxX: 15.5, minZ: -46.2, maxZ: -37.5, minY: 1.5, maxY: 8.5 },
  },
  conservatory: {
    id: 'conservatory',
    label: '🌿 皇家冰雪花房',
    floorY: PALACE_FLOOR_Y,
    ceilingY: 8.40,
    maxFlyY: 7.20,
    groundEnterable: true,
    walkBounds: { minX: -42.5, maxX: -31.8, minZ: -9.5, maxZ: 5.5, minY: 1.4, maxY: 6.5 },
  },
  salon: {
    id: 'salon',
    label: '🔥 皇家壁炉书房',
    floorY: PALACE_FLOOR_Y,
    ceilingY: 8.00,
    maxFlyY: 6.80,
    groundEnterable: true,
    walkBounds: { minX: 31.8, maxX: 42.5, minZ: -9.5, maxZ: 5.5, minY: 1.4, maxY: 6.0 },
  },
  chapel: {
    id: 'chapel',
    label: '⛪ 皇家哥特圣殿',
    floorY: CHAPEL_FLOOR_Y,
    ceilingY: 7.60,
    maxFlyY: 5.80,
    groundEnterable: true,
    walkBounds: null, // computed dynamically from cathedralPos & cathedralYaw
  },
  observatory: {
    id: 'observatory',
    label: '🔭 穹顶星空天文台',
    floorY: OBS_FLOOR_Y,
    ceilingY: 24.40,
    maxFlyY: 22.80,
    groundEnterable: false,
    walkBounds: { minX: -4.35, maxX: 4.35, minZ: -47.95, maxZ: -39.25, minY: 18.49, maxY: 20.59 },
  },
  clocktower: {
    id: 'clocktower',
    label: '🕰️ 皇家天文钟楼机械室',
    floorY: CLOCK_FLOOR_Y,
    ceilingY: 16.40,
    maxFlyY: 15.40,
    groundEnterable: false,
    walkBounds: { minX: -5.4, maxX: 5.4, minZ: -44.8, maxZ: -38.6, minY: 13.8, maxY: 15.6 },
  },
  treasury: {
    id: 'treasury',
    label: '💎 皇家法贝热冰雪宝库',
    floorY: TREASURY_FLOOR_Y,
    ceilingY: -1.80,
    maxFlyY: -2.60,
    groundEnterable: false,
    walkBounds: { minX: -5.8, maxX: 5.8, minZ: -45.6, maxZ: -38.0, minY: -4.8, maxY: -2.9 },
  },
};

const ISOLATED_ROOMS = new Set(['observatory', 'clocktower', 'treasury']);

// ---------------------------------------------------------------------------
// Pure Math Utilities
// ---------------------------------------------------------------------------

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Exact arched Venetian marble bridge deck height from palace_moat.js.
 * Rises smoothly from 0.02m at z=34.8 / z=46.2 to 1.05m at crown z=40.5.
 */
export function bridgeDeckY(z) {
  const u = clamp((z - BRIDGE_Z0) / BRIDGE_HALF_L, -1, 1);
  return 0.02 + 1.03 * Math.pow(Math.cos(u * Math.PI * 0.5), 1.45);
}

function readXYZ(v, fallbackY = 0) {
  if (Array.isArray(v)) {
    return [
      Number.isFinite(v[0]) ? v[0] : 0,
      Number.isFinite(v[1]) ? v[1] : fallbackY,
      Number.isFinite(v[2]) ? v[2] : 0,
    ];
  }
  if (v && typeof v === 'object') {
    return [
      Number.isFinite(v.x) ? v.x : 0,
      Number.isFinite(v.y) ? v.y : fallbackY,
      Number.isFinite(v.z) ? v.z : 0,
    ];
  }
  return [0, fallbackY, 0];
}

function normalizeRoomId(roomId) {
  if (!roomId || roomId === 'outdoor' || roomId === 'courtyard') return null;
  return DEFAULT_ROOM_SPECS[roomId] ? roomId : null;
}

function resolveCathedralTransform(cathedralPos, cathedralYaw) {
  let x = DEFAULT_CATHEDRAL_POS.x;
  let y = DEFAULT_CATHEDRAL_POS.y;
  let z = DEFAULT_CATHEDRAL_POS.z;
  let yaw = DEFAULT_CATHEDRAL_YAW;
  if (Array.isArray(cathedralPos)) {
    if (Number.isFinite(cathedralPos[0])) x = cathedralPos[0];
    if (Number.isFinite(cathedralPos[1])) y = cathedralPos[1];
    if (Number.isFinite(cathedralPos[2])) z = cathedralPos[2];
  } else if (cathedralPos && typeof cathedralPos === 'object') {
    if (Number.isFinite(cathedralPos.x)) x = cathedralPos.x;
    if (Number.isFinite(cathedralPos.y)) y = cathedralPos.y;
    if (Number.isFinite(cathedralPos.z)) z = cathedralPos.z;
    if (Number.isFinite(cathedralPos.yaw)) yaw = cathedralPos.yaw;
  }
  if (Number.isFinite(cathedralYaw)) yaw = cathedralYaw;
  return { x, y, z, yaw, cos: Math.cos(yaw), sin: Math.sin(yaw) };
}

function makeCircle(x, z, r, maxY = 4.0, cameraSolid = false, tag = '') {
  return { x, z, r, maxY, cameraSolid, tag };
}

function makeOBB(x, z, hx, hz, yaw = 0, maxY = 10.0, cameraSolid = true, tag = '') {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  // Precompute conservative AABB envelope in XZ for instant O(1) broad-phase rejection
  const ac = Math.abs(cos);
  const as = Math.abs(sin);
  const ex = hx * ac + hz * as;
  const ez = hx * as + hz * ac;
  return {
    x, z, hx, hz, yaw, cos, sin,
    minX: x - ex, maxX: x + ex,
    minZ: z - ez, maxZ: z + ez,
    maxY, cameraSolid, tag,
  };
}

function makeAABB(minX, maxX, minZ, maxZ, maxY = 12.0, cameraSolid = true, tag = '') {
  return makeOBB(
    (minX + maxX) * 0.5,
    (minZ + maxZ) * 0.5,
    (maxX - minX) * 0.5,
    (maxZ - minZ) * 0.5,
    0,
    maxY,
    cameraSolid,
    tag,
  );
}

function cubicBezier2D(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return [
    a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
  ];
}

// ---------------------------------------------------------------------------
// Main Factory
// ---------------------------------------------------------------------------

export function createWorldCollider(deps = {}) {
  const cathedral = resolveCathedralTransform(deps.cathedralPos, deps.cathedralYaw);

  // Resolve tree sanctuary fence radius (supports numeric override or util.js treeRadius(y) fn)
  let treeFenceR = DEFAULT_TREE_FENCE_R;
  if (typeof deps.treeRadius === 'number' && Number.isFinite(deps.treeRadius)) {
    treeFenceR = Math.max(3.5, deps.treeRadius);
  } else if (typeof deps.treeRadius === 'function') {
    const rLow = deps.treeRadius(0.6);
    if (Number.isFinite(rLow) && rLow > 2.5) {
      treeFenceR = Math.max(DEFAULT_TREE_FENCE_R, rLow * 0.96);
    }
  }

  // Cathedral coordinate transforms (exact match to chapel_interior.js)
  function chapelLocalToWorld(lx, ly, lz) {
    return [
      cathedral.x + lx * cathedral.cos + lz * cathedral.sin,
      cathedral.y + ly,
      cathedral.z - lx * cathedral.sin + lz * cathedral.cos,
    ];
  }

  function chapelWorldToLocal(wx, wz) {
    const dx = wx - cathedral.x;
    const dz = wz - cathedral.z;
    return [
      dx * cathedral.cos - dz * cathedral.sin,
      dx * cathedral.sin + dz * cathedral.cos,
    ];
  }

  function makeChapelLocalOBB(minLX, maxLX, minLZ, maxLZ, maxY = 9.5, cameraSolid = true, tag = 'chapel') {
    const lcx = (minLX + maxLX) * 0.5;
    const lcz = (minLZ + maxLZ) * 0.5;
    const hx = (maxLX - minLX) * 0.5;
    const hz = (maxLZ - minLZ) * 0.5;
    const [wx, , wz] = chapelLocalToWorld(lcx, 0, lcz);
    return makeOBB(wx, wz, hx, hz, cathedral.yaw, maxY, cameraSolid, tag);
  }

  // Merge room specs with optional runtime deps.ALL_ROOMS walkBounds overrides
  const roomSpecs = {};
  for (const key of Object.keys(DEFAULT_ROOM_SPECS)) {
    const base = DEFAULT_ROOM_SPECS[key];
    const ext = deps.ALL_ROOMS?.[key];
    let wb = base.walkBounds ? { ...base.walkBounds } : null;
    if (key === 'chapel') {
      const corners = [
        chapelLocalToWorld(CHAPEL_WALK_LOCAL.minX, 0, CHAPEL_WALK_LOCAL.minZ),
        chapelLocalToWorld(CHAPEL_WALK_LOCAL.maxX, 0, CHAPEL_WALK_LOCAL.minZ),
        chapelLocalToWorld(CHAPEL_WALK_LOCAL.minX, 0, CHAPEL_WALK_LOCAL.maxZ),
        chapelLocalToWorld(CHAPEL_WALK_LOCAL.maxX, 0, CHAPEL_WALK_LOCAL.maxZ),
      ];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [wx, , wz] of corners) {
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wz < minZ) minZ = wz;
        if (wz > maxZ) maxZ = wz;
      }
      wb = {
        minX: +minX.toFixed(3),
        maxX: +maxX.toFixed(3),
        minZ: +minZ.toFixed(3),
        maxZ: +maxZ.toFixed(3),
        minY: 1.35,
        maxY: 4.85,
      };
    }
    if (ext?.walkBounds) {
      wb = { ...wb, ...ext.walkBounds };
    }
    roomSpecs[key] = { ...base, walkBounds: wb };
  }

  // Exact world positions of the 4 ground-enterable doors
  const chapelDoorWorld = chapelLocalToWorld(0, 0, 3.65);
  const GROUND_DOORS = [
    { roomId: 'ballroom', x: 0.0, z: -36.06 },
    { roomId: 'conservatory', x: -30.04, z: -2.0 },
    { roomId: 'salon', x: 30.04, z: -2.0 },
    { roomId: 'chapel', x: chapelDoorWorld[0], z: chapelDoorWorld[2] },
  ];

  // -------------------------------------------------------------------------
  // Build Unified Ground-Level Collision World (Outdoor + 4 Ground Interiors)
  // Walking across thresholds requires zero teleport or barrier toggling!
  // -------------------------------------------------------------------------
  const groundCircles = [];
  const groundOBBs = [];

  // 1) Central Grand Christmas Tree & Octagonal Stone Sanctuary Plinth
  groundCircles.push(makeCircle(0, 0, treeFenceR, 12.5, false, 'tree'));

  // 2) Main Imperial Palace — Ballroom (`ballroom`) Walls & Wide Open Portal (4.60m clear gap)
  //    Visual doorway: x in [-2.38, +2.38] at z=-36.06 -> collision gap [-2.30, +2.30] (4.60m >= 2.8m)
  groundOBBs.push(makeAABB(-24.2, -2.30, -37.0, -35.85, 13.5, true, 'ballroom_south_w'));
  groundOBBs.push(makeAABB(2.30, 24.2, -37.0, -35.85, 13.5, true, 'ballroom_south_e'));
  //    Ballroom west/east walls + solid corner pavilions (inner face +-16.1 => center +-15.72 ~ walkBounds +-15.5)
  groundOBBs.push(makeAABB(-24.2, -16.1, -52.2, -35.85, 13.5, true, 'ballroom_west'));
  groundOBBs.push(makeAABB(16.1, 24.2, -52.2, -35.85, 13.5, true, 'ballroom_east'));
  //    Ballroom north back wall + grand staircase apron (inner face -46.55 => center -46.17 ~ walkBounds -46.2)
  groundOBBs.push(makeAABB(-24.2, 24.2, -52.2, -46.55, 13.5, true, 'ballroom_north'));

  //    Ballroom interior furniture obstacles (piano, banquet table, velvet settees)
  groundOBBs.push(makeOBB(6.3, -44.0, 1.22, 1.32, 3.42, 1.5, false, 'ballroom_piano'));
  groundOBBs.push(makeOBB(12.2, -45.5, 1.95, 0.95, 0, 1.2, false, 'ballroom_banquet'));
  groundOBBs.push(makeOBB(-12.8, -45.4, 1.05, 0.50, 0, 1.2, false, 'ballroom_settee_n'));
  groundOBBs.push(makeOBB(-12.8, -40.2, 1.05, 0.50, 0, 1.2, false, 'ballroom_settee_s'));

  //    Main Palace North Portico columns, cheek walls, Royal Guard sentinels & avenue urn planters
  for (const s of [-1, 1]) {
    for (const cx of [3.4, 5.6, 7.8]) {
      groundCircles.push(makeCircle(s * cx, -32.35, 0.42, 7.2, false, 'portico_col'));
    }
    groundOBBs.push(makeOBB(s * 3.44, -31.25, 0.24, 0.92, 0, 2.2, false, 'portico_cheek_in'));
    groundOBBs.push(makeOBB(s * 8.70, -32.25, 0.28, 1.92, 0, 2.2, false, 'portico_cheek_out'));
    // Royal Guard Sentinels (architecture.js)
    groundOBBs.push(makeOBB(s * 11.6, -31.8, 0.62, 0.62, 0, 3.6, false, 'sentinel_obelisk'));
    groundCircles.push(makeCircle(s * 10.15, -31.46, 0.42, 2.6, false, 'nutcracker'));
    // Ceremonial North Avenue marble urn planters (palace.js L3794)
    for (const uz of [-15.2, -19.8, -24.4, -29.0]) {
      groundCircles.push(makeCircle(s * 5.05, uz, 0.50, 1.8, false, 'avenue_urn'));
    }
  }

  // 3) West Wing Conservatory (`conservatory`) Walls & Wide Open Portal (4.10m clear gap)
  //    Visual doorway: z in [-4.08, +0.08] at x=-30.04 -> collision gap [-4.05, +0.05] (4.10m >= 2.8m)
  groundOBBs.push(makeAABB(-31.0, -29.95, -12.2, -4.05, 9.5, true, 'cons_east_n'));
  groundOBBs.push(makeAABB(-31.0, -29.95, 0.05, 8.2, 9.5, true, 'cons_east_s'));
  //    Interior perimeter walls + botanical planter beds (matches walkBounds -42.5..-31.8, -9.5..5.5)
  groundOBBs.push(makeAABB(-45.2, -42.85, -12.2, 8.2, 9.5, true, 'cons_west'));
  groundOBBs.push(makeAABB(-45.2, -29.95, -12.2, -9.85, 9.5, true, 'cons_north'));
  groundOBBs.push(makeAABB(-45.2, -29.95, 5.85, 8.2, 9.5, true, 'cons_south'));
  //    Porch columns
  groundCircles.push(makeCircle(-27.85, -4.85, 0.34, 5.0, false, 'cons_porch_col'));
  groundCircles.push(makeCircle(-27.85, 0.85, 0.34, 5.0, false, 'cons_porch_col'));
  //    Central Lotus Fountain & interior furnishings
  groundCircles.push(makeCircle(-37.5, -2.0, 2.70, 2.6, false, 'cons_fountain'));
  for (const [lx, lz] of [[-34.6, -5.8], [-34.6, 1.8], [-40.4, -5.8], [-40.4, 1.8]]) {
    groundCircles.push(makeCircle(lx, lz, 0.26, 3.2, false, 'cons_lamp'));
  }
  groundCircles.push(makeCircle(-31.85, -5.0, 0.46, 2.0, false, 'cons_topiary'));
  groundCircles.push(makeCircle(-31.85, 1.0, 0.46, 2.0, false, 'cons_topiary'));
  groundCircles.push(makeCircle(-40.6, -4.65, 0.46, 1.0, false, 'cons_tea_n'));
  groundCircles.push(makeCircle(-40.6, 0.65, 0.46, 1.0, false, 'cons_tea_s'));
  groundOBBs.push(makeOBB(-37.5, -6.5, 0.92, 0.36, 0, 1.0, false, 'cons_bench_n'));
  groundOBBs.push(makeOBB(-37.5, 2.5, 0.92, 0.36, 0, 1.0, false, 'cons_bench_s'));
  groundOBBs.push(makeOBB(-41.8, -5.4, 0.88, 0.35, 0.32 * Math.PI, 1.0, false, 'cons_bench_nw'));
  groundOBBs.push(makeOBB(-41.8, 1.4, 0.88, 0.35, 0.68 * Math.PI, 1.0, false, 'cons_bench_sw'));

  // 4) East Wing Fireplace Salon (`salon`) Walls & Wide Open Portal (4.10m clear gap)
  //    Visual doorway: z in [-4.08, +0.08] at x=+30.04 -> collision gap [-4.05, +0.05] (4.10m >= 2.8m)
  groundOBBs.push(makeAABB(29.95, 31.0, -12.2, -4.05, 9.2, true, 'salon_west_n'));
  groundOBBs.push(makeAABB(29.95, 31.0, 0.05, 8.2, 9.2, true, 'salon_west_s'));
  //    Interior perimeter walls + bookcases (matches walkBounds 31.8..42.5, -9.5..5.5)
  groundOBBs.push(makeAABB(42.85, 45.2, -12.2, 8.2, 9.2, true, 'salon_east'));
  groundOBBs.push(makeAABB(29.95, 45.2, -12.2, -9.85, 9.2, true, 'salon_north'));
  groundOBBs.push(makeAABB(29.95, 45.2, 5.85, 8.2, 9.2, true, 'salon_south'));
  //    Porch columns
  groundCircles.push(makeCircle(27.85, -4.85, 0.34, 5.0, false, 'salon_porch_col'));
  groundCircles.push(makeCircle(27.85, 0.85, 0.34, 5.0, false, 'salon_porch_col'));
  //    Salon interior furniture (coffee table, sofas, armchairs, fireplace hearth, cat cushion)
  groundOBBs.push(makeOBB(37.8, -2.0, 1.20, 0.68, 0, 0.8, false, 'salon_coffee_table'));
  groundOBBs.push(makeOBB(37.8, -4.62, 1.40, 0.50, 0, 1.1, false, 'salon_sofa_n'));
  groundOBBs.push(makeOBB(37.8, 0.62, 1.40, 0.50, 0, 1.1, false, 'salon_sofa_s'));
  groundOBBs.push(makeOBB(35.10, -4.15, 0.60, 0.48, 0.45, 1.1, false, 'salon_chair_n'));
  groundOBBs.push(makeOBB(35.10, 0.15, 0.60, 0.48, -0.45, 1.1, false, 'salon_chair_s'));
  groundOBBs.push(makeOBB(42.45, -2.0, 0.42, 1.85, 0, 3.2, false, 'salon_hearth'));
  groundCircles.push(makeCircle(40.05, -4.60, 0.44, 0.9, false, 'salon_end_n'));
  groundCircles.push(makeCircle(40.05, 0.60, 0.44, 0.9, false, 'salon_end_s'));
  groundCircles.push(makeCircle(41.6, -0.35, 0.35, 0.5, false, 'salon_cat'));
  groundCircles.push(makeCircle(32.65, 3.75, 0.46, 1.3, false, 'salon_globe'));
  groundCircles.push(makeCircle(32.5, -6.5, 0.52, 1.0, false, 'salon_desk'));

  // 5) Gothic Chapel (`chapel`) Walls, Bell Tower & Wide Open Portal (2.84m clear gap >= 2.8m)
  //    Front doorway at local lx=0, lz=3.65; solid flanking jamb walls leave lx in [-1.42, +1.42] open!
  groundOBBs.push(makeChapelLocalOBB(-3.25, -1.42, 3.20, 3.85, 10.0, true, 'chapel_front_w'));
  groundOBBs.push(makeChapelLocalOBB(1.42, 3.25, 3.20, 3.85, 10.0, true, 'chapel_front_e'));
  //    Nave side walls (inner face +-2.52 => player center +-2.14 = exact WALK_LOCAL!)
  groundOBBs.push(makeChapelLocalOBB(-3.25, -2.52, -4.95, 3.85, 10.0, true, 'chapel_west'));
  groundOBBs.push(makeChapelLocalOBB(2.52, 3.25, -4.95, 3.85, 10.0, true, 'chapel_east'));
  //    North apse & sanctuary dais barrier (inner face -2.60 => player center -2.22 = exact WALK_LOCAL!)
  groundOBBs.push(makeChapelLocalOBB(-3.25, 3.25, -4.95, -2.60, 10.0, true, 'chapel_north'));
  //    Gothic Bell Tower shaft on east flank (architecture.js L913)
  groundOBBs.push(makeChapelLocalOBB(2.85, 5.62, -0.60, 2.46, 16.0, true, 'chapel_belltower'));
  //    Interior oak pews (leaves generous 2.24m central aisle + 4.28m front narthex vestibule)
  groundOBBs.push(makeChapelLocalOBB(-2.52, -1.12, -2.35, 1.70, 1.15, false, 'chapel_pews_w'));
  groundOBBs.push(makeChapelLocalOBB(1.12, 2.52, -2.35, 1.70, 1.15, false, 'chapel_pews_e'));

  // 6) Curved Colonnades connecting Main Palace to West/East Wings (palace.js L3639-3685)
  for (const s of [-1, 1]) {
    groundOBBs.push(makeOBB(s * 24.65, -35.85, 0.78, 0.78, 0, 7.5, true, 'colonnade_pier_n'));
    groundOBBs.push(makeOBB(s * 36.75, -12.60, 0.78, 0.78, 0, 7.5, true, 'colonnade_pier_s'));
    const p0 = [s * 23.6, -36.4];
    const p1 = [s * 34.8, -33.4];
    const p2 = [s * 38.4, -23.6];
    const p3 = [s * 36.8, -11.6];
    for (let i = 0; i < 10; i++) {
      const [cx, cz] = cubicBezier2D(p0, p1, p2, p3, (i + 1) / 11);
      groundCircles.push(makeCircle(cx, cz, 0.42, 6.5, false, 'colonnade_col'));
    }
  }

  // 7) Venetian Bridge Side Parapets & 4 Corner Lion Pedestals (palace_moat.js L1258-1305)
  //    Inner parapet face at |x| = 4.30 -> clear walkable bridge width 8.60m!
  groundOBBs.push(makeOBB(-4.95, 40.5, 0.65, 6.10, 0, 2.4, true, 'bridge_parapet_w'));
  groundOBBs.push(makeOBB(4.95, 40.5, 0.65, 6.10, 0, 2.4, true, 'bridge_parapet_e'));

  // 8) Southern Triumphal Arrival Arch Twin Piers & South Shore Bollards (royal_gateway.js)
  //    Central carriageway x in [-5.20, +5.20] (10.40m wide!) completely clear
  groundOBBs.push(makeAABB(-7.80, -5.20, 46.55, 49.85, 9.2, true, 'arch_pier_w'));
  groundOBBs.push(makeAABB(5.20, 7.80, 46.55, 49.85, 9.2, true, 'arch_pier_e'));
  groundCircles.push(makeCircle(-5.45, 50.6, 0.58, 1.8, false, 'arch_brazier_w'));
  groundCircles.push(makeCircle(5.45, 50.6, 0.58, 1.8, false, 'arch_brazier_e'));
  for (const [bx, bz] of [[-7.4, 52.8], [7.4, 52.8], [-12.2, 49.4], [12.2, 49.4]]) {
    groundCircles.push(makeCircle(bx, bz, 0.45, 2.2, false, 'south_bollard'));
  }

  // 9) Courtyard & Village Landmarks (architecture.js, props.js, wonders.js, plaza_art.js,
  //    royal_gardens.js, royal_life.js)
  //    Carousel
  groundCircles.push(makeCircle(18.5, -16.5, 3.45, 5.5, false, 'carousel'));
  //    Ferris Wheel support base
  groundOBBs.push(makeOBB(41.5, -32.0, 2.95, 1.25, -0.68, 12.0, false, 'ferris_wheel'));
  //    German Weihnachtspyramide (wonders.js)
  groundCircles.push(makeCircle(8.8, -13.8, 1.35, 4.4, false, 'pyramid'));
  //    3 Market Stalls (architecture.js L1524)
  groundOBBs.push(makeOBB(-15.0, 5.5, 1.65, 0.98, 0.76, 3.4, true, 'stall_w'));
  groundOBBs.push(makeOBB(15.2, 3.5, 1.65, 0.98, -1.02, 3.4, true, 'stall_e'));
  groundOBBs.push(makeOBB(-7.8, -16.5, 1.65, 0.98, 0.34, 3.4, true, 'stall_nw'));
  //    2 Courtyard Fire Braziers & 2 Benches (architecture.js L1898-1902)
  groundCircles.push(makeCircle(-6.85, 11.40, 0.62, 1.4, false, 'brazier_w'));
  groundCircles.push(makeCircle(6.38, 12.01, 0.62, 1.4, false, 'brazier_e'));
  groundOBBs.push(makeOBB(-10.91, 10.72, 1.06, 0.46, 0.80, 1.0, false, 'bench_w'));
  groundOBBs.push(makeOBB(9.25, 12.06, 1.06, 0.46, -0.40, 1.0, false, 'bench_e'));
  //    Snowman & 3 Reindeer (props.js)
  groundCircles.push(makeCircle(6.4, 8.2, 0.58, 1.8, false, 'snowman'));
  groundCircles.push(makeCircle(-7.4, 5.4, 0.62, 1.6, false, 'reindeer_1'));
  groundCircles.push(makeCircle(-9.0, 3.8, 0.52, 1.4, false, 'reindeer_2'));
  groundCircles.push(makeCircle(9.2, -4.8, 0.65, 1.6, false, 'reindeer_3'));
  //    7 Victorian Lamp Posts at r=12.6 (props.js L580, skips i=2 south axis)
  for (let i = 0; i < 8; i++) {
    if (i === 2) continue;
    const a = (i * TAU) / 8;
    groundCircles.push(makeCircle(12.6 * Math.cos(a), 12.6 * Math.sin(a), 0.28, 4.2, false, 'lamp_post'));
  }
  //    4 Candy Canes (props.js L20)
  for (const [cx, cz] of [[-8.10, 10.95], [7.60, 11.50], [-11.65, 7.05], [11.85, 5.15]]) {
    groundCircles.push(makeCircle(cx, cz, 0.22, 1.8, false, 'candy_cane'));
  }
  //    Ice Swan Sculpture ("Coeur de glace", plaza_art.js L760)
  groundCircles.push(makeCircle(-12.35, 16.65, 1.48, 2.4, false, 'ice_swan'));
  //    Victorian Winter Carolers Quartet (royal_life.js L31)
  groundCircles.push(makeCircle(-16.8, -6.3, 1.15, 2.2, false, 'carolers'));
  //    4 Versailles Winter Parterre Garden Beds (royal_gardens.js L13)
  groundOBBs.push(makeOBB(-27.0, -15.0, 2.75, 1.85, -0.48, 2.4, false, 'garden_nw'));
  groundOBBs.push(makeOBB(25.4, -10.8, 2.75, 1.85, 0.42, 2.4, false, 'garden_ne_salon'));
  groundOBBs.push(makeOBB(14.0, -26.8, 2.95, 1.95, 0.0, 2.5, false, 'garden_ne_court'));
  groundOBBs.push(makeOBB(-16.05, 12.15, 1.82, 1.28, 0.68, 2.1, false, 'garden_sw'));

  // Camera-solid OBB subset (architectural walls, piers & stalls for fast camera ray checks)
  const cameraSolidOBBs = groundOBBs.filter((b) => b.cameraSolid);

  // -------------------------------------------------------------------------
  // Isolated High / Underground Interior Obstacle Sets
  // -------------------------------------------------------------------------

  // Observatory interior obstacles (observatory.js)
  const obsDeskYaw = Math.atan2(-2.70, OBS_Z - (-42.05)) - 0.18;
  const obsCircles = [
    makeCircle(OBS_X, OBS_Z, OBS_ORRERY_R, 2.6, false, 'obs_orrery'),
    makeCircle(-3.10, -41.65, 0.56, 2.0, false, 'obs_telescope'),
  ];
  const obsOBBs = [
    makeOBB(2.70, -42.05, 0.88, 0.52, obsDeskYaw, 1.2, false, 'obs_desk'),
  ];

  // Clocktower interior obstacles (clocktower_interior.js)
  const clockCircles = [
    makeCircle(0.0, -38.85, 0.52, 3.2, false, 'clock_pendulum'),
    makeCircle(-2.35, -39.22, 0.28, 3.2, false, 'clock_frame_l1'),
    makeCircle(2.35, -39.22, 0.28, 3.2, false, 'clock_frame_r1'),
    makeCircle(-4.12, -39.22, 0.28, 3.2, false, 'clock_frame_l2'),
    makeCircle(4.12, -39.22, 0.28, 3.2, false, 'clock_frame_r2'),
  ];
  const clockOBBs = [
    makeOBB(3.07, -40.94, 0.72, 1.42, 0, 1.2, false, 'clock_workbench'),
  ];

  // Treasury interior obstacles (treasury_interior.js)
  const treasuryCircles = [
    // Central Faberge Egg + velvet stanchion ring (1.52 + 0.38 playerR = 1.90m ~ stanchion 1.88m)
    makeCircle(0.0, -42.60, 1.52, 2.8, false, 'treasury_egg'),
  ];
  const treasuryOBBs = [
    makeOBB(-4.2, -44.4, 0.56, 0.56, 0, 2.4, false, 'treasury_vitrine_nw'),
    makeOBB(4.2, -44.4, 0.56, 0.56, 0, 2.4, false, 'treasury_vitrine_ne'),
    makeOBB(-4.2, -40.8, 0.56, 0.56, 0, 2.4, false, 'treasury_vitrine_sw'),
    makeOBB(4.2, -40.8, 0.56, 0.56, 0, 2.4, false, 'treasury_vitrine_se'),
  ];

  // -------------------------------------------------------------------------
  // 1. Exact Terrain & Interior Ground Height
  // -------------------------------------------------------------------------

  function getGroundY(x, z, currentRoom = null) {
    const room = normalizeRoomId(currentRoom);

    // High / underground isolated rooms
    if (room === 'observatory') return OBS_FLOOR_Y;
    if (room === 'clocktower') return CLOCK_FLOOR_Y;
    if (room === 'treasury') return TREASURY_FLOOR_Y;

    // A) Gothic Chapel interior floor, sanctuary dais & front 3-step entrance ramp
    const [clx, clz] = chapelWorldToLocal(x, z);
    if (Math.abs(clx) <= 3.16 && clz >= -4.84 && clz <= 3.64) {
      if (clz >= -2.52) return CHAPEL_FLOOR_Y;
      if (clz >= -2.84) return CHAPEL_FLOOR_Y + smoothstep(-2.52, -2.84, clz) * (0.43 - CHAPEL_FLOOR_Y);
      if (clz >= -3.16) return 0.43 + smoothstep(-2.84, -3.16, clz) * (0.57 - 0.43);
      return 0.71;
    }
    if (Math.abs(clx) <= 1.90 && clz > 3.64 && clz <= 5.05) {
      return smoothstep(5.05, 3.64, clz) * CHAPEL_FLOOR_Y;
    }

    // B) North Palace Ballroom floor, grand portico steps & rear staircase
    if (Math.abs(x) <= 18.2 && z >= -51.5 && z <= -35.8) {
      if (z >= -46.40) return PALACE_FLOOR_Y;
      if (Math.abs(x) <= 2.45 && z >= -49.0) {
        return PALACE_FLOOR_Y + smoothstep(-46.40, -48.65, z) * (2.46 - PALACE_FLOOR_Y);
      }
      return PALACE_FLOOR_Y;
    }
    if (Math.abs(x) <= 9.2 && z > -35.8 && z <= -30.2) {
      return smoothstep(-30.2, -32.2, z) * PALACE_FLOOR_Y;
    }

    // C) West Wing Conservatory floor & east entrance porch ramp
    if (x >= -44.8 && x <= -30.0 && z >= -11.8 && z <= 7.8) {
      return PALACE_FLOOR_Y;
    }
    if (x > -30.0 && x <= -27.4 && z >= -5.2 && z <= 1.2) {
      return smoothstep(-27.4, -29.2, x) * PALACE_FLOOR_Y;
    }

    // D) East Wing Fireplace Salon floor & west entrance porch ramp
    if (x >= 30.0 && x <= 44.8 && z >= -11.8 && z <= 7.8) {
      return PALACE_FLOOR_Y;
    }
    if (x >= 27.4 && x < 30.0 && z >= -5.2 && z <= 1.2) {
      return smoothstep(27.4, 29.2, x) * PALACE_FLOOR_Y;
    }

    // E) South Moat Venetian Marble Arched Bridge (palace_moat.js exact curve)
    if (Math.abs(x) <= 4.60 && z >= 34.2 && z <= 46.8) {
      if (z >= BRIDGE_Z_MIN && z <= BRIDGE_Z_MAX) {
        return bridgeDeckY(z);
      }
      if (z < BRIDGE_Z_MIN) {
        return smoothstep(34.2, BRIDGE_Z_MIN, z) * 0.02;
      }
      return smoothstep(46.8, BRIDGE_Z_MAX, z) * 0.02;
    }

    // F) Flat Courtyard, Ice Rink, Avenues & South Shore Plaza
    const r = Math.hypot(x, z);
    if (r <= 56.02) return 0.0;
    return (r - 56.02) * 0.06;
  }

  // -------------------------------------------------------------------------
  // Room Detection (Seamless Ground Walk-In/Out + Vertical Isolated Rooms)
  // -------------------------------------------------------------------------

  function detectPhysicalRoom(x, y, z, currentRoom = null) {
    const cur = normalizeRoomId(currentRoom);

    // 1) Vertically isolated high/underground rooms
    if (cur === 'treasury' || (y < -2.0 && x >= -6.6 && x <= 6.6 && z >= -46.4 && z <= -37.2)) {
      return 'treasury';
    }
    if (cur === 'observatory' || (y >= 15.8 && Math.hypot(x - OBS_X, z - OBS_Z) <= 5.6)) {
      return 'observatory';
    }
    if (cur === 'clocktower' || (y >= 11.2 && y < 16.5 && x >= -6.2 && x <= 6.2 && z >= -45.6 && z <= -37.8)) {
      return 'clocktower';
    }

    // 2) Seamless ground-level rooms (0.20m hysteresis across doorway planes prevents edge flicker)
    if (y > -1.5 && y < 11.6) {
      // Ballroom (door plane z = -36.06)
      const ballZLimit = cur === 'ballroom' ? -35.95 : -36.35;
      if (x >= -18.2 && x <= 18.2 && z >= -51.5 && z <= ballZLimit) {
        return 'ballroom';
      }

      // Conservatory (door plane x = -30.04)
      const consXLimit = cur === 'conservatory' ? -29.95 : -30.35;
      if (x >= -44.8 && x <= consXLimit && z >= -11.8 && z <= 7.8 && y < 8.6) {
        return 'conservatory';
      }

      // Salon (door plane x = +30.04)
      const salonXLimit = cur === 'salon' ? 29.95 : 30.35;
      if (x >= salonXLimit && x <= 44.8 && z >= -11.8 && z <= 7.8 && y < 8.4) {
        return 'salon';
      }

      // Gothic Chapel (local door plane lz = 3.64)
      if (y < 8.0) {
        const [clx, clz] = chapelWorldToLocal(x, z);
        const chapelZLimit = cur === 'chapel' ? 3.72 : 3.35;
        if (Math.abs(clx) <= 2.95 && clz >= -4.75 && clz <= chapelZLimit) {
          return 'chapel';
        }
      }
    }

    return null;
  }

  // -------------------------------------------------------------------------
  // 2. Surface Material Classification
  // -------------------------------------------------------------------------

  function getSurfaceType(x, z, currentRoom = null) {
    const cur = normalizeRoomId(currentRoom);
    let room = cur;
    if (!room || !ISOLATED_ROOMS.has(room)) {
      const detected = detectPhysicalRoom(x, room ? roomSpecs[room].floorY : 0.2, z, room);
      if (detected) room = detected;
    }

    if (room === 'salon' || room === 'chapel' || room === 'clocktower') return 'wood';
    if (room === 'ballroom' || room === 'conservatory' || room === 'observatory' || room === 'treasury') return 'marble';

    const r = Math.hypot(x, z);

    // Outdoor Sapphire Mirror-Ice Skating Rink ring (r in [4.65, 11.25], includes r=7.5!)
    if (r >= ICE_R_IN && r <= ICE_R_OUT) {
      return 'ice';
    }

    // Venetian marble bridge & approach aprons
    if (Math.abs(x) <= 4.75 && z >= 34.0 && z <= 47.0) {
      return 'marble';
    }

    // South ceremonial avenue & Triumphal Arch landing
    if ((Math.abs(x) <= 4.5 && z >= ICE_R_OUT && z <= 54.0) || Math.hypot(x, z - 49.8) <= 5.8) {
      return 'marble';
    }

    // North ceremonial avenue & Imperial Palace apron / portico
    if ((Math.abs(x) <= 3.8 && z <= -ICE_R_OUT && z >= -36.5) ||
        (Math.abs(x) <= 24.5 && z <= -29.5 && z >= -36.5)) {
      return 'marble';
    }

    // East / West wing ceremonial avenues & porches
    if (Math.abs(z + 2.0) <= 2.9 && Math.abs(x) >= ICE_R_OUT && Math.abs(x) <= 30.8) {
      return 'marble';
    }

    // Gothic Chapel marble entrance steps
    const [clx, clz] = chapelWorldToLocal(x, z);
    if (Math.abs(clx) <= 2.0 && clz >= 3.64 && clz <= 5.15) {
      return 'marble';
    }

    return 'snow';
  }

  // -------------------------------------------------------------------------
  // 3. Smooth Capsule Push-Out Primitives & resolvePlayerMove
  // -------------------------------------------------------------------------

  // Reusable scratch tuple avoids GC allocations during per-frame collision passes
  const _pt = [0, 0];

  function pushOutCircle(px, pz, c, radius, moveDx, moveDz, allowSymBreak) {
    const dx = px - c.x;
    const dz = pz - c.z;
    const minD = c.r + radius;
    const d2 = dx * dx + dz * dz;
    if (d2 >= minD * minD) return false;

    const d = Math.sqrt(d2);
    let nx, nz;
    if (d > 1e-6) {
      nx = dx / d;
      nz = dz / d;
    } else {
      nx = 0;
      nz = 1;
    }

    let ox = c.x + nx * minD;
    let oz = c.z + nz * minD;

    // Tiny deterministic symmetry-breaker (only on exact dead-center circular hits)
    // so walking dead-straight toward a round tree/pillar glides smoothly around instead of stalling
    if (allowSymBreak) {
      const mLen = Math.hypot(moveDx, moveDz);
      if (mLen > 1e-4) {
        const mdx = moveDx / mLen;
        const mdz = moveDz / mLen;
        const dot = mdx * nx + mdz * nz;
        const cross = mdx * nz - mdz * nx;
        if (dot < -0.992 && Math.abs(cross) < 0.015) {
          // Tangent perpendicular to normal (+right-hand side)
          const tx = -nz;
          const tz = nx;
          const nudge = Math.min(0.035, mLen * 0.14);
          ox += tx * nudge;
          oz += tz * nudge;
          // Re-project cleanly onto circle surface so distance stays >= minD
          const rdx = ox - c.x;
          const rdz = oz - c.z;
          const rd = Math.hypot(rdx, rdz) || 1;
          ox = c.x + (rdx / rd) * minD;
          oz = c.z + (rdz / rd) * minD;
        }
      }
    }

    _pt[0] = ox;
    _pt[1] = oz;
    return true;
  }

  function pushOutOBB(px, pz, b, radius) {
    // Instant AABB broad-phase skip
    if (px < b.minX - radius || px > b.maxX + radius || pz < b.minZ - radius || pz > b.maxZ + radius) {
      return false;
    }
    const dx = px - b.x;
    const dz = pz - b.z;
    // World -> Box local
    const lx = dx * b.cos - dz * b.sin;
    const lz = dx * b.sin + dz * b.cos;

    const cx = clamp(lx, -b.hx, b.hx);
    const cz = clamp(lz, -b.hz, b.hz);
    const ex = lx - cx;
    const ez = lz - cz;
    const d2 = ex * ex + ez * ez;

    let nlx = lx;
    let nlz = lz;

    if (d2 > 1e-10) {
      if (d2 >= radius * radius) return false;
      const d = Math.sqrt(d2);
      const push = radius - d;
      nlx = lx + (ex / d) * push;
      nlz = lz + (ez / d) * push;
    } else {
      // Center is inside the box: push out along shallowest face + radius
      const penX = b.hx - Math.abs(lx);
      const penZ = b.hz - Math.abs(lz);
      if (penX < penZ) {
        nlx = (lx >= 0 ? 1 : -1) * (b.hx + radius);
      } else {
        nlz = (lz >= 0 ? 1 : -1) * (b.hz + radius);
      }
    }

    // Box local -> World
    _pt[0] = b.x + nlx * b.cos + nlz * b.sin;
    _pt[1] = b.z - nlx * b.sin + nlz * b.cos;
    return true;
  }

  function pushOutArcBand(px, pz, prevX, prevZ, rIn, rOut, angMin, angMax, radius, bridgeExempt = false) {
    // Exempt the Venetian bridge carriageway corridor from moat water blocking
    if (bridgeExempt && Math.abs(px) <= 4.30 && pz >= 34.2 && pz <= 46.8) {
      return false;
    }
    const r = Math.hypot(px, pz);
    const innerBound = rIn - radius;
    const outerBound = rOut + radius;
    if (r <= innerBound || r >= outerBound) return false;

    const ang = Math.atan2(px, pz); // 0 = +Z south
    const absAng = Math.abs(ang);
    if (absAng < angMin || absAng > angMax) return false;

    // Push back to whichever side the player came from (prevents teleporting across canal)
    const prevR = Math.hypot(prevX, prevZ);
    const midR = (rIn + rOut) * 0.5;
    const targetR = (prevR <= midR ? innerBound : outerBound);
    const invR = 1 / (r || 1);
    _pt[0] = px * invR * targetR;
    _pt[1] = pz * invR * targetR;
    return true;
  }

  function resolveIsolatedRoomMove(px0, pz0, nx0, nz0, py, roomId, radius, isFlying) {
    const moveDx = nx0 - px0;
    const moveDz = nz0 - pz0;
    const totalDist = Math.hypot(moveDx, moveDz);
    const steps = totalDist > 0.45 ? Math.min(10, Math.ceil(totalDist / 0.40)) : 1;

    const stepDx = moveDx / steps;
    const stepDz = moveDz / steps;

    let x = px0;
    let z = pz0;
    let collided = false;
    let hitWall = false;
    const spec = roomSpecs[roomId];
    const wb = spec.walkBounds;

    for (let s = 1; s <= steps; s++) {
      x += stepDx;
      z += stepDz;

      if (roomId === 'observatory') {
        for (let pass = 0; pass < 3; pass++) {
          // Circular observatory wall (tapering slightly above drum cornice if flying)
          let maxR = OBS_WALK_MAX_R;
          if (isFlying && py > 20.8) {
            maxR = OBS_WALK_MAX_R - smoothstep(20.8, 23.4, py) * 1.45;
          }
          const dx = x - OBS_X;
          const dz = z - OBS_Z;
          const r = Math.hypot(dx, dz);
          if (r > maxR) {
            x = OBS_X + (dx / r) * maxR;
            z = OBS_Z + (dz / r) * maxR;
            collided = true;
            hitWall = true;
          }
          // Central brass orrery & telescope
          for (let i = 0; i < obsCircles.length; i++) {
            if (isFlying && py > obsCircles[i].maxY + OBS_FLOOR_Y) continue;
            if (pushOutCircle(x, z, obsCircles[i], radius, stepDx, stepDz, false)) {
              x = _pt[0];
              z = _pt[1];
              collided = true;
            }
          }
          // Astronomer's desk
          for (let i = 0; i < obsOBBs.length; i++) {
            if (isFlying && py > obsOBBs[i].maxY + OBS_FLOOR_Y) continue;
            if (pushOutOBB(x, z, obsOBBs[i], radius)) {
              x = _pt[0];
              z = _pt[1];
              collided = true;
            }
          }
        }
      } else if (roomId === 'clocktower') {
        for (let pass = 0; pass < 3; pass++) {
          const cx = clamp(x, wb.minX, wb.maxX);
          const cz = clamp(z, wb.minZ, wb.maxZ);
          if (cx !== x || cz !== z) {
            x = cx;
            z = cz;
            collided = true;
            hitWall = true;
          }
          for (let i = 0; i < clockCircles.length; i++) {
            if (pushOutCircle(x, z, clockCircles[i], radius, stepDx, stepDz, false)) {
              x = _pt[0];
              z = _pt[1];
              collided = true;
            }
          }
          for (let i = 0; i < clockOBBs.length; i++) {
            if (isFlying && py > CLOCK_FLOOR_Y + clockOBBs[i].maxY) continue;
            if (pushOutOBB(x, z, clockOBBs[i], radius)) {
              x = _pt[0];
              z = _pt[1];
              collided = true;
            }
          }
        }
      } else if (roomId === 'treasury') {
        for (let pass = 0; pass < 3; pass++) {
          const cx = clamp(x, wb.minX, wb.maxX);
          const cz = clamp(z, wb.minZ, wb.maxZ);
          if (cx !== x || cz !== z) {
            x = cx;
            z = cz;
            collided = true;
            hitWall = true;
          }
          for (let i = 0; i < treasuryCircles.length; i++) {
            if (pushOutCircle(x, z, treasuryCircles[i], radius, stepDx, stepDz, false)) {
              x = _pt[0];
              z = _pt[1];
              collided = true;
            }
          }
          for (let i = 0; i < treasuryOBBs.length; i++) {
            if (pushOutOBB(x, z, treasuryOBBs[i], radius)) {
              x = _pt[0];
              z = _pt[1];
              collided = true;
            }
          }
        }
      }
    }

    const groundY = spec.floorY;
    let y = groundY;
    if (isFlying) {
      y = clamp(py, groundY + 0.35, spec.maxFlyY);
    }

    return {
      x,
      y,
      z,
      groundY,
      collided,
      hitWall,
      hitBoundary: hitWall,
      roomId,
    };
  }

  function resolvePlayerMove(pos, nextPos, opts = {}) {
    const radius = Number.isFinite(opts.radius) ? opts.radius : 0.38;
    const isFlying = Boolean(opts.isFlying);
    const hintRoom = normalizeRoomId(opts.currentRoom);

    const [px0, py0, pz0] = readXYZ(pos, 0);
    const [nx0, ny0, nz0] = readXYZ(nextPos, py0);

    // Determine whether we are locked inside one of the 3 vertically isolated rooms
    const activeIsolated = ISOLATED_ROOMS.has(hintRoom)
      ? hintRoom
      : (() => {
          const r = detectPhysicalRoom(px0, py0, pz0, hintRoom);
          return ISOLATED_ROOMS.has(r) ? r : null;
        })();

    if (activeIsolated) {
      return resolveIsolatedRoomMove(px0, pz0, nx0, nz0, ny0, activeIsolated, radius, isFlying);
    }

    // Check if flying inside a ground-enterable indoor room (keep inside room walls & ceiling!)
    const startGroundRoom = detectPhysicalRoom(px0, py0, pz0, hintRoom);

    // Pre-clamp indoor flying Y to room ceiling so vertical movement inside a ground room
    // can never punch through the roof into clocktower/observatory or floor into treasury.
    const preClampedY = isFlying && startGroundRoom
      ? clamp(ny0, roomSpecs[startGroundRoom].floorY + 0.35, roomSpecs[startGroundRoom].maxFlyY)
      : ny0;

    // Sub-step large moves (> 0.45m) incrementally from resolved position so fast sprints/lag never tunnel thin walls
    const totalMoveDx = nx0 - px0;
    const totalMoveDz = nz0 - pz0;
    const totalDist = Math.hypot(totalMoveDx, totalMoveDz);
    const steps = totalDist > 0.45 ? Math.min(10, Math.ceil(totalDist / 0.40)) : 1;
    const stepDx = totalMoveDx / steps;
    const stepDz = totalMoveDz / steps;

    let curX = px0;
    let curZ = pz0;
    const curY = preClampedY;
    let collided = false;
    let hitWall = false;
    let hitBoundary = false;

    for (let s = 1; s <= steps; s++) {
      const prevX = curX;
      const prevZ = curZ;
      let x = curX + stepDx;
      let z = curZ + stepDz;

      if (isFlying && !startGroundRoom) {
        // Free creative outdoor flight: expanded outer boundary (r <= 64m), no ground fences
        const r = Math.hypot(x, z);
        if (r > FLY_OUTER_R) {
          x = (x / r) * FLY_OUTER_R;
          z = (z / r) * FLY_OUTER_R;
          collided = true;
          hitBoundary = true;
        }
      } else {
        // Iterative capsule push-out (3 passes for rock-solid corner sliding & zero oscillation)
        for (let pass = 0; pass < 3; pass++) {
          // A) Solid architectural walls, doorways & rectangular obstacles
          for (let i = 0; i < groundOBBs.length; i++) {
            const b = groundOBBs[i];
            if (isFlying && curY > b.maxY + 0.25) continue;
            if (pushOutOBB(x, z, b, radius)) {
              x = _pt[0];
              z = _pt[1];
              collided = true;
              if (b.cameraSolid) hitWall = true;
            }
          }

          // B) Circular obstacles (tree plinth, fountain, carousel, pyramid, lamps, braziers, columns...)
          for (let i = 0; i < groundCircles.length; i++) {
            const c = groundCircles[i];
            if (isFlying && curY > c.maxY + 0.25) continue;
            if (pushOutCircle(x, z, c, radius, stepDx, stepDz, pass === 0 && !isFlying)) {
              x = _pt[0];
              z = _pt[1];
              collided = true;
            }
          }

          // C) Frozen Moat crescent canal guard (r in [36.2, 44.8], |ang| <= 73.2 deg, bridge exempt!)
          if (!isFlying) {
            if (pushOutArcBand(x, z, prevX, prevZ, MOAT_BANK_IN, MOAT_BANK_OUT, 0, MOAT_MAX_ANG, radius, true)) {
              x = _pt[0];
              z = _pt[1];
              collided = true;
              hitBoundary = true;
            }

            // D) Southern Forecourt Curved Stone Balustrade (palace.js R=27.0, |ang| in [29, 66] deg)
            if (pushOutArcBand(x, z, prevX, prevZ, 26.62, 27.38, 29 * DEG, 66 * DEG, radius, false)) {
              x = _pt[0];
              z = _pt[1];
              collided = true;
              hitWall = true;
            }

            // E) Outer Island Soft Boundary (r <= 56m)
            const r = Math.hypot(x, z);
            if (r > WALK_OUTER_R) {
              x = (x / r) * WALK_OUTER_R;
              z = (z / r) * WALK_OUTER_R;
              collided = true;
              hitBoundary = true;
            }
          }
        }
      }

      curX = x;
      curZ = z;
    }

    let endRoom = detectPhysicalRoom(curX, isFlying ? curY : 0.2, curZ, startGroundRoom ?? hintRoom);
    // Ground/outdoor flight never accidentally warps into isolated high/underground rooms (portal-only)
    if (ISOLATED_ROOMS.has(endRoom)) {
      endRoom = startGroundRoom;
    }
    const groundY = getGroundY(curX, curZ, endRoom);

    let finalY = groundY;
    if (isFlying) {
      const maxFlyY = endRoom ? roomSpecs[endRoom].maxFlyY : FLY_OUTER_MAX_Y;
      finalY = clamp(curY, groundY + 0.35, maxFlyY);
    }

    return {
      x: curX,
      y: finalY,
      z: curZ,
      groundY,
      collided,
      hitWall,
      hitBoundary,
      roomId: endRoom,
    };
  }

  // -------------------------------------------------------------------------
  // 4. Context Detection (Seamless Room ID, Door Proximity, Zone Label)
  // -------------------------------------------------------------------------

  function detectWalkContext(pos, currentRoom = null) {
    const [x, y, z] = readXYZ(pos, 0);
    const cur = normalizeRoomId(currentRoom);
    const physicalRoomId = detectPhysicalRoom(x, y, z, cur);
    const groundY = getGroundY(x, z, physicalRoomId ?? cur);
    const surface = getSurfaceType(x, z, physicalRoomId);

    // Check proximity to the 4 ground-enterable doors (< 5.0m triggers auto-open & pre-reveal)
    let nearDoorRoom = null;
    let nearDoorDist = Infinity;
    if (!ISOLATED_ROOMS.has(physicalRoomId)) {
      for (let i = 0; i < GROUND_DOORS.length; i++) {
        const d = GROUND_DOORS[i];
        const dist = Math.hypot(x - d.x, z - d.z);
        if (dist < 5.0 && dist < nearDoorDist) {
          nearDoorDist = dist;
          nearDoorRoom = d.roomId;
        }
      }
    }

    const r = Math.hypot(x, z);
    const onBridge = !physicalRoomId && Math.abs(x) <= 4.75 && z >= 34.2 && z <= 46.8;
    const onIce = !physicalRoomId && surface === 'ice';

    let zoneLabel;
    if (physicalRoomId) {
      zoneLabel = roomSpecs[physicalRoomId].label;
    } else if (onBridge) {
      zoneLabel = '🌉 护城河石拱桥';
    } else if (z > 44.5 && r > 44.2) {
      zoneLabel = '🏛️ 南岸凯旋星门';
    } else if (onIce) {
      zoneLabel = '⛸️ 蓝宝石冰场';
    } else if (Math.abs(x) <= 12.5 && z <= -29.5 && z >= -36.5) {
      zoneLabel = '🏛️ 冬宫北门廊 · 皇家台阶';
    } else if (x <= -22.5 && z >= -12.5 && z <= 8.5) {
      zoneLabel = '🌿 冰雪花房前庭';
    } else if (x >= 22.5 && z >= -12.5 && z <= 8.5) {
      zoneLabel = '🔥 壁炉书房前庭';
    } else if (Math.hypot(x - cathedral.x, z - cathedral.z) < 9.5) {
      zoneLabel = '⛪ 哥特圣殿前坪';
    } else if (Math.hypot(x - 18.5, z + 16.5) < 7.5) {
      zoneLabel = '🎠 皇家旋转木马广场';
    } else if (Math.hypot(x - 41.5, z + 32.0) < 9.5) {
      zoneLabel = '🎡 星空摩天轮观景台';
    } else {
      zoneLabel = '❄️ 皇家前院 · 圣诞树广场';
    }

    return {
      physicalRoomId,
      nearDoorRoom,
      nearDoorDist,
      zoneLabel,
      isIndoor: physicalRoomId !== null,
      surface,
      groundY,
      onBridge,
      onIce,
    };
  }

  // -------------------------------------------------------------------------
  // 5. Teleport Portal Pads (3 Outdoor Entry + 3 Indoor Return = 6 Pads)
  // -------------------------------------------------------------------------

  // Matches avatar_character.js & Three.js default camera forwardAxis = '-Z':
  // forward = (-sin(yaw), 0, -cos(yaw)), so yaw=0 faces -Z (North).
  function yawToward(from, to) {
    return Math.atan2(-(to[0] - from[0]), -(to[2] - from[2]));
  }

  const clockPadOutdoor = chapelLocalToWorld(4.55, 0, 4.15);
  clockPadOutdoor[1] = getGroundY(clockPadOutdoor[0], clockPadOutdoor[2], null);
  const clockReturnSpawn = chapelLocalToWorld(4.55, 0, 5.15);
  clockReturnSpawn[1] = getGroundY(clockReturnSpawn[0], clockReturnSpawn[2], null);

  const treasuryPadOutdoor = [-4.5, getGroundY(-4.5, -34.0, null), -34.0];
  const observatoryPadOutdoor = [4.5, getGroundY(4.5, -34.0, null), -34.0];

  const PORTAL_PADS = [
    // Outdoor -> Treasury (West bay of Main Palace North Portico, clear of columns & main doorway)
    {
      id: 'enter_treasury',
      kind: 'enter',
      fromRoom: null,
      targetRoom: 'treasury',
      pos: treasuryPadOutdoor,
      spawnPos: [0.0, TREASURY_FLOOR_Y, -39.50],
      lookTarget: [0.0, TREASURY_FLOOR_Y + 1.4, -42.60],
      spawnYaw: yawToward([0.0, TREASURY_FLOOR_Y, -39.50], [0.0, TREASURY_FLOOR_Y + 1.4, -42.60]),
      radius: 1.05,
      icon: '💎',
      shortLabel: '冰雪宝库',
      label: '💎 前往 皇家法贝热冰雪宝库',
      color: 0x6ce5ff,
    },
    // Treasury -> Outdoor (Inside treasury double bronze doors)
    {
      id: 'exit_treasury',
      kind: 'exit',
      fromRoom: 'treasury',
      targetRoom: null,
      pos: [0.0, TREASURY_FLOOR_Y, -38.25],
      spawnPos: [-4.5, getGroundY(-4.5, -33.2, null), -33.2],
      lookTarget: [0.0, 1.2, -22.0],
      spawnYaw: yawToward([-4.5, 0.04, -33.2], [0.0, 1.2, -22.0]),
      radius: 1.05,
      icon: '❄️',
      shortLabel: '返回前院',
      label: '❄️ 返回 皇家冬宫前院',
      color: 0xffd27d,
    },
    // Outdoor -> Observatory (East bay of Main Palace North Portico, symmetric & clear)
    {
      id: 'enter_observatory',
      kind: 'enter',
      fromRoom: null,
      targetRoom: 'observatory',
      pos: observatoryPadOutdoor,
      spawnPos: [0.0, OBS_FLOOR_Y, -40.75],
      lookTarget: [0.0, OBS_FLOOR_Y + 1.4, OBS_Z],
      spawnYaw: yawToward([0.0, OBS_FLOOR_Y, -40.75], [0.0, OBS_FLOOR_Y + 1.4, OBS_Z]),
      radius: 1.05,
      icon: '🔭',
      shortLabel: '星空天文台',
      label: '🔭 前往 穹顶星空天文台',
      color: 0x9cb8ff,
    },
    // Observatory -> Outdoor (Beside south panoramic gallery balustrade, clear of telescope/desk)
    {
      id: 'exit_observatory',
      kind: 'exit',
      fromRoom: 'observatory',
      targetRoom: null,
      pos: [0.0, OBS_FLOOR_Y, -39.75],
      spawnPos: [4.5, getGroundY(4.5, -33.2, null), -33.2],
      lookTarget: [0.0, 1.2, -22.0],
      spawnYaw: yawToward([4.5, 0.04, -33.2], [0.0, 1.2, -22.0]),
      radius: 1.05,
      icon: '❄️',
      shortLabel: '返回前院',
      label: '❄️ 返回 皇家冬宫前院',
      color: 0xffd27d,
    },
    // Outdoor -> Clocktower (Open stone forecourt directly in front of Gothic Bell Tower base)
    {
      id: 'enter_clocktower',
      kind: 'enter',
      fromRoom: null,
      targetRoom: 'clocktower',
      pos: clockPadOutdoor,
      spawnPos: [0.0, CLOCK_FLOOR_Y, -43.20],
      lookTarget: [0.0, CLOCK_FLOOR_Y + 1.5, -39.00],
      spawnYaw: yawToward([0.0, CLOCK_FLOOR_Y, -43.20], [0.0, CLOCK_FLOOR_Y + 1.5, -39.00]),
      radius: 1.05,
      icon: '🕰️',
      shortLabel: '钟楼机械室',
      label: '🕰️ 前往 皇家天文钟楼机械室',
      color: 0xffc864,
    },
    // Clocktower -> Outdoor (North entry door of clocktower chamber, clear of gears & workbench)
    {
      id: 'exit_clocktower',
      kind: 'exit',
      fromRoom: 'clocktower',
      targetRoom: null,
      pos: [0.0, CLOCK_FLOOR_Y, -44.25],
      spawnPos: clockReturnSpawn,
      lookTarget: [0.0, 1.8, 0.0],
      spawnYaw: yawToward(clockReturnSpawn, [0.0, 1.8, 0.0]),
      radius: 1.05,
      icon: '❄️',
      shortLabel: '返回前院',
      label: '❄️ 返回 哥特钟楼广场',
      color: 0xffd27d,
    },
  ];

  function getPortalPads() {
    return PORTAL_PADS;
  }

  function findNearestPortal(pos, currentRoom = null, maxDist = 2.4) {
    const [x, y, z] = readXYZ(pos, 0);
    const cur = normalizeRoomId(currentRoom);
    // Outdoor pads work whenever outside isolated rooms; indoor exit pads work in their room
    const activeFrom = ISOLATED_ROOMS.has(cur) ? cur : null;

    let bestPad = null;
    let bestDist = maxDist;

    for (let i = 0; i < PORTAL_PADS.length; i++) {
      const pad = PORTAL_PADS[i];
      if (pad.fromRoom !== activeFrom) continue;
      const dy = Math.abs(y - pad.pos[1]);
      if (dy > 2.6) continue;
      const dist = Math.hypot(x - pad.pos[0], z - pad.pos[2]);
      if (dist <= bestDist) {
        bestDist = dist;
        bestPad = pad;
      }
    }

    if (!bestPad) return null;
    return { ...bestPad, distance: bestDist };
  }

  // -------------------------------------------------------------------------
  // 6. Anti-Wall-Clipping 3rd-Person Camera Clamper
  // -------------------------------------------------------------------------

  function isPointInOBB(px, py, pz, b, margin) {
    if (py > b.maxY + 0.10) return false;
    if (px < b.minX - margin || px > b.maxX + margin || pz < b.minZ - margin || pz > b.maxZ + margin) {
      return false;
    }
    const dx = px - b.x;
    const dz = pz - b.z;
    const lx = dx * b.cos - dz * b.sin;
    const lz = dx * b.sin + dz * b.cos;
    return Math.abs(lx) <= b.hx + margin && Math.abs(lz) <= b.hz + margin;
  }

  function isCameraBlocked(px, py, pz, activeRoom, margin) {
    // Floor clearance check
    const gy = getGroundY(px, pz, activeRoom);
    if (py < gy + 0.35) return 2; // 2 = floor hit

    if (activeRoom === 'observatory') {
      const spec = roomSpecs.observatory;
      if (py > spec.ceilingY - 0.30) return 1;
      let maxR = OBS_WALK_MAX_R + 0.35 - margin;
      if (py > 20.6) {
        maxR -= smoothstep(20.6, 24.0, py) * 1.65;
      }
      if (Math.hypot(px - OBS_X, pz - OBS_Z) > maxR) return 1;
      return 0;
    }

    if (activeRoom === 'clocktower' || activeRoom === 'treasury') {
      const spec = roomSpecs[activeRoom];
      const wb = spec.walkBounds;
      if (py > spec.ceilingY - 0.25) return 1;
      const pad = 0.28 - margin;
      if (px < wb.minX - pad || px > wb.maxX + pad || pz < wb.minZ - pad || pz > wb.maxZ + pad) {
        return 1;
      }
      return 0;
    }

    // Ground interior ceiling check
    if (activeRoom && roomSpecs[activeRoom]) {
      if (py > roomSpecs[activeRoom].ceilingY - 0.28) return 1;
    }

    // Architectural solid wall check (blocks clipping through walls indoors & outdoors,
    // while keeping all 4 open doorways clear for seamless doorway camera view!)
    for (let i = 0; i < cameraSolidOBBs.length; i++) {
      if (isPointInOBB(px, py, pz, cameraSolidOBBs[i], margin)) {
        return 1;
      }
    }

    return 0;
  }

  function clampThirdPersonCamera(pivot, desiredCam, currentRoom = null, out = null) {
    const [px, py, pz] = readXYZ(pivot, 1.5);
    const [dx0, dy0, dz0] = readXYZ(desiredCam, py);

    const vx = dx0 - px;
    const vy = dy0 - py;
    const vz = dz0 - pz;
    const totalDist = Math.hypot(vx, vy, vz);

    const activeRoom = normalizeRoomId(currentRoom) ?? detectPhysicalRoom(px, py, pz, null);
    const wallMargin = 0.24;
    const minDist = Math.min(totalDist, 0.85);

    let cx = dx0;
    let cy = dy0;
    let cz = dz0;
    let clamped = false;
    let hitWall = false;
    let hitFloor = false;

    if (totalDist > 1e-4) {
      const steps = 20;
      let prevT = 0;
      let hitT = -1;
      let hitCode = 0;

      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const sx = px + vx * t;
        const sy = py + vy * t;
        const sz = pz + vz * t;
        const code = isCameraBlocked(sx, sy, sz, activeRoom, wallMargin);
        if (code !== 0) {
          hitT = t;
          hitCode = code;
          break;
        }
        prevT = t;
      }

      if (hitT >= 0) {
        // Binary refine contact point along [prevT, hitT] to < 1cm accuracy
        let lo = prevT;
        let hi = hitT;
        for (let iter = 0; iter < 4; iter++) {
          const mid = (lo + hi) * 0.5;
          const code = isCameraBlocked(
            px + vx * mid,
            py + vy * mid,
            pz + vz * mid,
            activeRoom,
            wallMargin,
          );
          if (code !== 0) {
            hi = mid;
            hitCode = code;
          } else {
            lo = mid;
          }
        }

        // Pull slightly inward from hit surface while respecting minDist = 0.85m
        const safeDist = Math.max(minDist, lo * totalDist - 0.08);
        const safeT = clamp(safeDist / totalDist, 0, 1);
        cx = px + vx * safeT;
        cy = py + vy * safeT;
        cz = pz + vz * safeT;
        clamped = true;
        hitWall = hitCode === 1;
        hitFloor = hitCode === 2;
      }
    }

    // Final guaranteed floor & ceiling safety guard
    const camRoom = activeRoom ?? detectPhysicalRoom(cx, cy, cz, null);
    const minCamY = getGroundY(cx, cz, camRoom) + 0.35;
    if (cy < minCamY) {
      cy = minCamY;
      clamped = true;
      hitFloor = true;
    }
    if (camRoom && roomSpecs[camRoom]) {
      const maxCamY = roomSpecs[camRoom].ceilingY - 0.25;
      if (cy > maxCamY) {
        cy = maxCamY;
        clamped = true;
        hitWall = true;
      }
    }

    if (out && typeof out === 'object') {
      out.x = cx;
      out.y = cy;
      out.z = cz;
      return out;
    }

    return {
      x: cx,
      y: cy,
      z: cz,
      clamped,
      hitWall,
      hitFloor,
      dist: Math.hypot(cx - px, cy - py, cz - pz),
    };
  }

  // -------------------------------------------------------------------------
  // Convenience Room Spawn & Metadata Helpers
  // -------------------------------------------------------------------------

  const chapelSpawnPos = chapelLocalToWorld(0, CHAPEL_FLOOR_Y, 2.45);
  const chapelLookTarget = chapelLocalToWorld(0, CHAPEL_FLOOR_Y + 1.6, -3.55);

  const ROOM_SPAWNS = {
    outdoor: {
      roomId: null,
      pos: [0.0, 0.0, 15.2],
      lookTarget: [0.0, 2.6, 0.0],
      yaw: yawToward([0.0, 0.0, 15.2], [0.0, 2.6, 0.0]),
    },
    ballroom: {
      roomId: 'ballroom',
      pos: [0.0, PALACE_FLOOR_Y, -38.8],
      lookTarget: [0.0, 2.2, -46.0],
      yaw: yawToward([0.0, PALACE_FLOOR_Y, -38.8], [0.0, 2.2, -46.0]),
    },
    conservatory: {
      roomId: 'conservatory',
      pos: [-32.6, PALACE_FLOOR_Y, -2.0],
      lookTarget: [-37.5, 1.5, -2.0],
      yaw: yawToward([-32.6, PALACE_FLOOR_Y, -2.0], [-37.5, 1.5, -2.0]),
    },
    salon: {
      roomId: 'salon',
      pos: [32.6, PALACE_FLOOR_Y, -2.0],
      lookTarget: [42.0, 1.4, -2.0],
      yaw: yawToward([32.6, PALACE_FLOOR_Y, -2.0], [42.0, 1.4, -2.0]),
    },
    chapel: {
      roomId: 'chapel',
      pos: chapelSpawnPos,
      lookTarget: chapelLookTarget,
      yaw: yawToward(chapelSpawnPos, chapelLookTarget),
    },
    observatory: {
      roomId: 'observatory',
      pos: [0.0, OBS_FLOOR_Y, -40.75],
      lookTarget: [0.0, OBS_FLOOR_Y + 1.4, OBS_Z],
      yaw: yawToward([0.0, OBS_FLOOR_Y, -40.75], [0.0, OBS_FLOOR_Y + 1.4, OBS_Z]),
    },
    clocktower: {
      roomId: 'clocktower',
      pos: [0.0, CLOCK_FLOOR_Y, -43.20],
      lookTarget: [0.0, CLOCK_FLOOR_Y + 1.5, -39.00],
      yaw: yawToward([0.0, CLOCK_FLOOR_Y, -43.20], [0.0, CLOCK_FLOOR_Y + 1.5, -39.00]),
    },
    treasury: {
      roomId: 'treasury',
      pos: [0.0, TREASURY_FLOOR_Y, -39.50],
      lookTarget: [0.0, TREASURY_FLOOR_Y + 1.4, -42.60],
      yaw: yawToward([0.0, TREASURY_FLOOR_Y, -39.50], [0.0, TREASURY_FLOOR_Y + 1.4, -42.60]),
    },
  };

  function getRoomSpawn(roomId = null) {
    const key = normalizeRoomId(roomId) ?? 'outdoor';
    const sp = ROOM_SPAWNS[key];
    return {
      roomId: sp.roomId,
      pos: [...sp.pos],
      lookTarget: [...sp.lookTarget],
      yaw: sp.yaw,
    };
  }

  function getRoomFloorY(roomId = null) {
    const key = normalizeRoomId(roomId);
    return key ? roomSpecs[key].floorY : 0.0;
  }

  function getRoomCeilingY(roomId = null) {
    const key = normalizeRoomId(roomId);
    return key ? roomSpecs[key].ceilingY : FLY_OUTER_MAX_Y;
  }

  function getRoomBounds(roomId) {
    const key = normalizeRoomId(roomId);
    if (!key) return null;
    const s = roomSpecs[key];
    return {
      id: s.id,
      label: s.label,
      floorY: s.floorY,
      ceilingY: s.ceilingY,
      maxFlyY: s.maxFlyY,
      groundEnterable: s.groundEnterable,
      walkBounds: s.walkBounds ? { ...s.walkBounds } : null,
    };
  }

  function getDoorPositions() {
    return GROUND_DOORS.map((d) => ({ ...d }));
  }

  return {
    getGroundY,
    getSurfaceType,
    resolvePlayerMove,
    detectWalkContext,
    getPortalPads,
    findNearestPortal,
    clampThirdPersonCamera,
    // Convenience helpers
    bridgeDeckY,
    getRoomSpawn,
    getRoomFloorY,
    getRoomCeilingY,
    getRoomBounds,
    getDoorPositions,
  };
}
