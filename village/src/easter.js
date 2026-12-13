// 3D interactive Christmas village easter eggs:
// - Santa airdrop luxury velvet-lined gift box on blooming silk parachute -> lands, opens hinged lid,
//   and reveals a GPT-sculpted Baccarat/Swarovski Champagne-Pink Crystal Eternal Rose
// - 4 bespoke 3D gift-box keepsakes: Crystal Rose, Golden Sleigh Bell, Stardust Butterflies, Star-Orrery Music Box
// - Mirror-ice skating rink 6-fold Frost Crystal Mandala shader
// - Full Moon Cluster Meteor Shower (9 luminous shooting stars)
// - Cathedral Bell town-wide golden sound-wave resonance ring
import * as THREE from 'three';
import { clamp, smooth, mix, mulberry32, GLSL_COMMON } from './util.js';
import { createCrystalRose } from './crystal_rose.js';

export function buildEasterEggs(scene) {
  const root = new THREE.Group();
  root.name = 'Christmas Easter Eggs';
  scene.add(root);

  const rnd = mulberry32(1225);

  // Shared materials (carefully tuned so glow is rich without blowing out bloom)
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf0c25c, metalness: 0.94, roughness: 0.18, emissive: 0x5c3a0a, emissiveIntensity: 0.45, envMapIntensity: 1.9 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xb31424, roughness: 0.34, metalness: 0.15, emissive: 0x3b050b, emissiveIntensity: 0.35 });
  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xf4cf78, metalness: 0.85, roughness: 0.22, emissive: 0x543608, emissiveIntensity: 0.38 });
  const silkRedMat = new THREE.MeshStandardMaterial({ color: 0xc41c2c, roughness: 0.55, metalness: 0.08, emissive: 0x450810, emissiveIntensity: 0.48, side: THREE.DoubleSide });
  const silkGoldMat = new THREE.MeshStandardMaterial({ color: 0xf6d380, roughness: 0.42, metalness: 0.35, emissive: 0x6b4510, emissiveIntensity: 0.52, side: THREE.DoubleSide });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.05, clearcoat: 1.0, emissive: 0x3e74b8, emissiveIntensity: 0.38, depthWrite: false });
  const snowWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.65, emissive: 0x486288, emissiveIntensity: 0.42 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e6b46, roughness: 0.55, emissive: 0x0d3822, emissiveIntensity: 0.55 });
  const glowGoldMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.85, 1.38, 0.62) });
  const glowIceMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.05, 1.55, 2.0) });

  // Reusable bell lathe profile
  const bellPts = [
    new THREE.Vector2(0.00, 0.34),
    new THREE.Vector2(0.08, 0.32),
    new THREE.Vector2(0.14, 0.22),
    new THREE.Vector2(0.18, 0.06),
    new THREE.Vector2(0.25, -0.14),
    new THREE.Vector2(0.30, -0.22),
    new THREE.Vector2(0.27, -0.24),
  ];
  const bellGeo = new THREE.LatheGeometry(bellPts, 20);

  // Reusable butterfly wing geometry
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.bezierCurveTo(0.10, 0.18, 0.28, 0.22, 0.26, 0.05);
  wingShape.bezierCurveTo(0.24, -0.02, 0.14, -0.02, 0.18, -0.12);
  wingShape.bezierCurveTo(0.20, -0.21, 0.07, -0.22, 0, -0.06);
  wingShape.closePath();
  const wingGeo = new THREE.ShapeGeometry(wingShape, 10);

  // Luxury couture materials for the velvet gift box & champagne satin ribbons
  const velvetBoxMat = new THREE.MeshStandardMaterial({ color: 0x4a0817, roughness: 0.90, metalness: 0.04, emissive: 0x1c0208, emissiveIntensity: 0.35 });
  const velvetInnerMat = new THREE.MeshStandardMaterial({ color: 0x1a0610, roughness: 0.96, metalness: 0.02, emissive: 0x16040d, emissiveIntensity: 0.25 });
  const champagneMat = new THREE.MeshPhysicalMaterial({ color: 0xebd1ba, metalness: 0.94, roughness: 0.16, clearcoat: 0.85, clearcoatRoughness: 0.10, envMapIntensity: 2.0, emissive: 0x442a1a, emissiveIntensity: 0.30 });
  const silkRoseRedMat = new THREE.MeshStandardMaterial({ color: 0x8d1127, roughness: 0.52, metalness: 0.10, emissive: 0x35050e, emissiveIntensity: 0.42, side: THREE.DoubleSide });
  const silkChampagneMat = new THREE.MeshStandardMaterial({ color: 0xf2dfcc, roughness: 0.40, metalness: 0.28, emissive: 0x4e3726, emissiveIntensity: 0.42, side: THREE.DoubleSide });

  // =========================================================================
  // 1. FOUR BESPOKE 3D GIFT KEEPSAKES (using Baccarat Champagne Crystal Rose!)
  // =========================================================================
  function buildRoseKeepsake() {
    const rose = createCrystalRose();
    const g = new THREE.Group();
    rose.g.scale.setScalar(0.84);
    g.add(rose.g);
    return { g, anim: (age, dt) => { rose.update(age, dt); } };
  }

  function buildGoldenBell() {
    const g = new THREE.Group();
    const bellG = new THREE.Group(); g.add(bellG);
    bellG.add(new THREE.Mesh(bellGeo, goldMat));
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), glowGoldMat);
    clapper.position.y = -0.22; bellG.add(clapper);
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 12), ribbonMat);
    eye.position.y = 0.37; bellG.add(eye);
    // Crimson velvet bow atop bell
    for (const s of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.032, 8, 16), crimsonMat);
      loop.position.set(s * 0.10, 0.38, 0); loop.rotation.z = s * 0.55; loop.scale.set(1.2, 0.78, 1); bellG.add(loop);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), crimsonMat);
    knot.position.y = 0.36; bellG.add(knot);
    // 2 expanding golden sound rings
    const rings = [0, 1].map(() => {
      const rm = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.5, 0.65), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.016, 6, 28), rm);
      m.rotation.x = Math.PI / 2; m.position.y = -0.10; g.add(m);
      return { m, rm };
    });
    return {
      g,
      anim: (age) => {
        bellG.rotation.z = Math.sin(age * 8.5) * 0.30 * Math.exp(-age * 0.32);
        rings.forEach((r, idx) => {
          const ph = (age * 0.95 + idx * 0.5) % 1;
          r.m.scale.setScalar(0.8 + ph * 2.6);
          r.rm.opacity = Math.sin(ph * Math.PI) * 0.72 * (1 - smooth(3.0, 3.8, age));
        });
      },
    };
  }

  function buildButterflies() {
    const g = new THREE.Group();
    const list = [];
    for (let i = 0; i < 7; i++) {
      const bg = new THREE.Group();
      const tint = i % 2 === 0 ? new THREE.Color(1.75, 1.38, 0.68) : new THREE.Color(0.85, 1.55, 2.0);
      const wm = new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.88, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
      const wL = new THREE.Mesh(wingGeo, wm);
      const wR = new THREE.Mesh(wingGeo, wm); wR.scale.x = -1;
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.14, 4, 6), glowGoldMat);
      bg.add(wL, wR, body);
      bg.scale.setScalar(0.85 + (i % 3) * 0.22);
      g.add(bg);
      list.push({ bg, wL, wR, a0: (i / 7) * Math.PI * 2, rSpd: 1.5 + (i % 3) * 0.35, ySpd: 0.68 + (i % 4) * 0.18, ph: i * 1.1 });
    }
    return {
      g,
      anim: (age) => {
        for (const b of list) {
          const a = b.a0 + age * b.rSpd;
          const r = 0.22 + smooth(0, 2.6, age) * (1.25 + (b.ph % 0.6));
          b.bg.position.set(Math.cos(a) * r, age * b.ySpd + Math.sin(age * 3.5 + b.ph) * 0.18, Math.sin(a) * r);
          b.bg.rotation.y = -a;
          b.bg.rotation.x = 0.35;
          const flap = Math.sin(age * 16.5 + b.ph) * 0.95;
          b.wL.rotation.y = flap;
          b.wR.rotation.y = -flap;
        }
      },
    };
  }

  function buildOrrery() {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.10, 14), goldMat);
    base.position.y = -0.32; g.add(base);
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 8, 28), ribbonMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 8, 24), goldMat);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), glowGoldMat);
    const notes = new THREE.Group();
    const nGeo = new THREE.OctahedronGeometry(0.042, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const n = new THREE.Mesh(nGeo, i % 2 ? glowIceMat : glowGoldMat);
      n.position.set(Math.cos(a) * 0.42, (i - 2.5) * 0.10, Math.sin(a) * 0.42);
      notes.add(n);
    }
    g.add(r1, r2, core, notes);
    return {
      g,
      anim: (age) => {
        r1.rotation.set(0.6 + age * 1.4, age * 1.8, 0.2);
        r2.rotation.set(-0.5 - age * 1.1, -age * 1.5, 0.5);
        core.rotation.y = age * 2.4;
        notes.rotation.y = -age * 2.0;
        notes.position.y = Math.sin(age * 2.4) * 0.08 + age * 0.08;
      },
    };
  }

  const keepsakes = [];
  function spawnGiftSurprise(pos, kindIndex, t, scaleMult = 1.0, dur = 4.0) {
    const kind = ((kindIndex % 4) + 4) % 4;
    const item = kind === 0 ? buildRoseKeepsake() : kind === 1 ? buildGoldenBell() : kind === 2 ? buildButterflies() : buildOrrery();
    item.g.position.set(pos.x, pos.y + 0.15, pos.z);
    root.add(item.g);
    keepsakes.push({ ...item, startY: pos.y + 0.15, rise: kind === 2 ? 0.5 : 1.75, t0: t, dur, scaleMult, kind });
    return kind;
  }

  // =========================================================================
  // 2. SANTA AIRDROP LUXURY VELVET GIFT BOX ON SILK PARACHUTE -> OPENS LID -> CRYSTAL ROSE!
  // =========================================================================
  const airdrops = [];
  let dropCounter = 0;
  function makeParachuteLuxuryBox() {
    const g = new THREE.Group();
    const bw = 0.88, bh = 0.62, bd = 0.88, wall = 0.055;

    // Hollow luxury burgundy-velvet gift box with brushed champagne-gold bevel inlay & dark velvet inner cushion
    const box = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.06, bd), velvetBoxMat);
    floor.position.y = 0.03; box.add(floor);
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(bw - wall * 2.1, 0.14, bd - wall * 2.1), velvetInnerMat);
    cushion.position.y = 0.13; box.add(cushion);
    // 4 velvet box walls
    const wFront = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, wall), velvetBoxMat); wFront.position.set(0, bh / 2, bd / 2 - wall / 2); box.add(wFront);
    const wBack = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, wall), velvetBoxMat); wBack.position.set(0, bh / 2, -bd / 2 + wall / 2); box.add(wBack);
    const wLeft = new THREE.Mesh(new THREE.BoxGeometry(wall, bh, bd - wall * 2), velvetBoxMat); wLeft.position.set(-bw / 2 + wall / 2, bh / 2, 0); box.add(wLeft);
    const wRight = new THREE.Mesh(new THREE.BoxGeometry(wall, bh, bd - wall * 2), velvetBoxMat); wRight.position.set(bw / 2 - wall / 2, bh / 2, 0); box.add(wRight);
    // 4 slim champagne-gold perimeter trims leaving the plush velvet box interior genuinely hollow!
    const trimH = 0.022, trimT = 0.062;
    const tF = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.016, trimH, trimT), champagneMat); tF.position.set(0, bh - trimH / 2, bd / 2 - trimT / 2 + 0.008); box.add(tF);
    const tB = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.016, trimH, trimT), champagneMat); tB.position.set(0, bh - trimH / 2, -bd / 2 + trimT / 2 - 0.008); box.add(tB);
    const tL = new THREE.Mesh(new THREE.BoxGeometry(trimT, trimH, bd - trimT * 2 + 0.02), champagneMat); tL.position.set(-bw / 2 + trimT / 2 - 0.008, bh - trimH / 2, 0); box.add(tL);
    const tR = new THREE.Mesh(new THREE.BoxGeometry(trimT, trimH, bd - trimT * 2 + 0.02), champagneMat); tR.position.set(bw / 2 - trimT / 2 + 0.008, bh - trimH / 2, 0); box.add(tR);
    const botRim = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.022, 0.026, bd + 0.022), champagneMat);
    botRim.position.y = 0.013; box.add(botRim);
    // Satin vertical ribbons wrapped only along the 4 outer walls (hollow top stays open!)
    const ribF = new THREE.Mesh(new THREE.BoxGeometry(0.10, bh, 0.012), champagneMat); ribF.position.set(0, bh / 2, bd / 2 + 0.004); box.add(ribF);
    const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.10, bh, 0.012), champagneMat); ribB.position.set(0, bh / 2, -bd / 2 - 0.004); box.add(ribB);
    const ribL = new THREE.Mesh(new THREE.BoxGeometry(0.012, bh, 0.10), champagneMat); ribL.position.set(-bw / 2 - 0.004, bh / 2, 0); box.add(ribL);
    const ribR = new THREE.Mesh(new THREE.BoxGeometry(0.012, bh, 0.10), champagneMat); ribR.position.set(bw / 2 + 0.004, bh / 2, 0); box.add(ribR);
    // Soft blush-champagne glow lining tucked low inside the velvet cushion (no harsh lid glare!)
    const innerGlow = new THREE.PointLight(0xffb8cc, 0.0, 3.6, 2);
    innerGlow.position.set(0, 0.30, 0.06); box.add(innerGlow);

    // Hinged luxury velvet lid pivoted at back top edge (z = -bd/2, y = bh)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, bh, -bd / 2);
    const lidG = new THREE.Group();
    lidG.position.set(0, 0.065, bd / 2);
    const lidCap = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.06, 0.13, bd + 0.06), velvetBoxMat); lidG.add(lidCap);
    const lidEdge = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.072, 0.022, bd + 0.072), champagneMat); lidEdge.position.y = -0.055; lidG.add(lidEdge);
    lidG.add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.138, bd + 0.074), champagneMat));
    lidG.add(new THREE.Mesh(new THREE.BoxGeometry(bw + 0.074, 0.138, 0.11), champagneMat));
    // Sculpted delicate champagne-gold silk bow on top of lid
    const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), champagneMat);
    bowCenter.scale.set(1.0, 0.72, 1.0); bowCenter.position.y = 0.095; lidG.add(bowCenter);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.028, 8, 18), champagneMat);
      loop.position.set(Math.cos(a) * 0.13, 0.125, Math.sin(a) * 0.13);
      loop.rotation.set(0, -a, 0.42);
      loop.scale.set(1.25, 0.65, 0.75);
      lidG.add(loop);
    }
    lidPivot.add(lidG);
    box.add(lidPivot);
    g.add(box);

    // Placeholder container for the surprise rising from the hollow velvet box
    // (defaults to Baccarat Crystal Rose, or dynamically swaps to any user-uploaded .glb / image gift!)
    const roseWrap = new THREE.Group();
    roseWrap.position.set(0, 0.45, 0);
    roseWrap.scale.setScalar(0.001);
    roseWrap.visible = false;
    g.add(roseWrap);

    // Blooming 8-gore deep crimson & pale champagne silk canopy parachute + 8 slim cords
    const chute = new THREE.Group();
    chute.position.y = bh + 0.14;
    const canopyY = 1.65;
    const canopyR = 1.24;
    for (let i = 0; i < 8; i++) {
      const seg = new THREE.Mesh(
        new THREE.SphereGeometry(canopyR, 6, 8, (i / 8) * Math.PI * 2, Math.PI / 4, 0, Math.PI * 0.48),
        i % 2 === 0 ? silkRoseRedMat : silkChampagneMat,
      );
      seg.position.y = canopyY - 0.12;
      chute.add(seg);
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      const pTop = new THREE.Vector3(Math.cos(a) * canopyR * 0.96, canopyY - 0.08, Math.sin(a) * canopyR * 0.96);
      const pBot = new THREE.Vector3(Math.cos(a) * 0.34, 0.0, Math.sin(a) * 0.34);
      const cordLen = pTop.distanceTo(pBot);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, cordLen, 4), champagneMat);
      cord.position.copy(pTop).add(pBot).multiplyScalar(0.5);
      cord.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pTop.clone().sub(pBot).normalize());
      chute.add(cord);
    }
    const trimRing = new THREE.Mesh(new THREE.TorusGeometry(canopyR * 0.98, 0.026, 6, 28), champagneMat);
    trimRing.rotation.x = Math.PI / 2; trimRing.position.y = canopyY - 0.08; chute.add(trimRing);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), glowGoldMat);
    finial.position.y = canopyY + canopyR - 0.10; chute.add(finial);
    chute.scale.setScalar(0.001);
    g.add(chute);

    // Gentle fill light off to upper-left so velvet bevels & rose-gold stem glint without blowing out the lid
    const dropLight = new THREE.PointLight(0xffd8e4, 1.9, 8.0, 1.8);
    dropLight.position.set(-0.9, 1.95, 1.85);
    g.add(dropLight);

    return { g, box, lidPivot, innerGlow, roseWrap, chute, dropLight };
  }

  function dropFromSanta(origin, sleighDir, t, onLand, customPromise = null, durOverride = 3.15) {
    const p = makeParachuteLuxuryBox();
    p.g.position.copy(origin);
    root.add(p.g);
    const angle = (dropCounter % 2 === 0 ? 0.22 : -0.22) + (rnd() - 0.5) * 0.12;
    const landR = 6.5 + (dropCounter % 2) * 0.35;
    const landPos = new THREE.Vector3(Math.sin(angle) * landR, 0.02, Math.cos(angle) * landR);
    dropCounter++;
    const item = {
      ...p,
      content: null,
      startPos: origin.clone(),
      vel0: new THREE.Vector3((sleighDir?.x || -1) * 4.2, -0.4, (sleighDir?.z || 0) * 1.4),
      landPos,
      t0: t,
      dur: durOverride, // glides smoothly under parachute (34.10 -> 37.25s)
      hoverDur: 6.2,    // lands, pops hinged velvet lid open, lifts & showcases rose or custom 3D gift!
      onLand,
      landed: false,
      pos: origin.clone(),
    };
    const attachContent = (c) => {
      if (!c || !c.g) return;
      item.content = c;
      p.roseWrap.clear();
      p.roseWrap.add(c.g);
    };
    if (customPromise) {
      Promise.resolve(customPromise).then(attachContent).catch(() => {
        const rose = createCrystalRose();
        attachContent({ g: rose.g, isRose: true, label: '香槟水晶永生玫瑰', update: (age, dt) => rose.update(age, dt) });
      });
    } else {
      const rose = createCrystalRose();
      attachContent({ g: rose.g, isRose: true, label: '香槟水晶永生玫瑰', update: (age, dt) => rose.update(age, dt) });
    }
    airdrops.push(item);
    return item;
  }

  // =========================================================================
  // 3. MIRROR-ICE FROST CRYSTAL MANDALA (6-fold procedural snowflake shader)
  // =========================================================================
  const frostGeo = new THREE.PlaneGeometry(7.8, 7.8);
  frostGeo.rotateX(-Math.PI / 2);
  const frosts = [];

  function spawnIceFrost(x, z, t, scale = 1.0) {
    const u = { uAge: { value: 0 }, uDur: { value: 5.0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vP; void main(){ vP = (uv - 0.5) * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`${GLSL_COMMON}
        uniform float uAge, uDur;
        varying vec2 vP;
        void main(){
          float r = length(vP);
          if (r > 1.0) discard;
          float grow = smoothstep(0.0, 0.75, uAge);
          float fade = (1.0 - smoothstep(uDur - 1.5, uDur, uAge)) * smoothstep(0.0, 0.14, uAge);
          float front = grow * 0.96;
          float inside = smoothstep(front + 0.05, front - 0.08, r);
          // 6-fold rotational symmetry (NaN-safe atan guard)
          float ang = r > 1e-4 ? atan(vP.y, vP.x) : 0.0;
          float seg = abs(mod(ang + 3.14159265 / 6.0, 3.14159265 / 3.0) - 3.14159265 / 6.0);
          vec2 q = vec2(cos(seg), sin(seg)) * r;
          // Main spine & crystalline diagonal branches
          float spine = exp(-abs(q.y) * 58.0) * smoothstep(0.95, 0.05, q.x);
          float b1 = exp(-abs(q.y - (q.x - 0.24) * 0.72) * 52.0) * step(0.22, q.x) * step(q.x, 0.62);
          float b2 = exp(-abs(q.y - (q.x - 0.48) * 0.72) * 55.0) * step(0.46, q.x) * step(q.x, 0.84);
          float b3 = exp(-abs(q.y - (q.x - 0.70) * 0.72) * 62.0) * step(0.68, q.x) * step(q.x, 0.92);
          // Hexagonal geometric rings
          float hex = max(abs(q.x), abs(q.x * 0.5 + q.y * 0.866025));
          float ring1 = exp(-abs(hex - 0.26) * 55.0);
          float ring2 = exp(-abs(hex - 0.56) * 48.0);
          float waveRing = exp(-abs(r - front) * 28.0) * (1.0 - grow * 0.65);
          float shimmer = 0.78 + 0.22 * sin(r * 24.0 - uAge * 5.0 + seg * 12.0);
          float pat = (spine + (b1 + b2 + b3) * 0.88 + ring1 * 0.85 + ring2 * 0.68) * inside + waveRing * 1.15;
          float core = exp(-r * r * 36.0) * 0.65 * inside;
          vec3 col = mix(vec3(0.32, 0.72, 1.35), vec3(1.15, 1.32, 1.55), clamp(pat * 0.7 + core, 0.0, 1.0));
          float a = clamp((pat * shimmer + core) * fade * smoothstep(1.0, 0.72, r), 0.0, 1.4);
          if (a < 0.004) discard;
          gl_FragColor = vec4(col * a * 0.85, 1.0);
        }`,
    });
    const m = new THREE.Mesh(frostGeo, mat);
    m.position.set(x, 0.04, z);
    m.rotation.y = rnd() * Math.PI * 2;
    m.scale.setScalar(scale);
    m.renderOrder = 3;
    root.add(m);
    frosts.push({ m, u, mat, t0: t, dur: 5.0 });
  }

  // =========================================================================
  // 4. FULL MOON CLUSTER METEOR SHOWER (9 luminous sky-dome shooting stars)
  // =========================================================================
  const METEOR_COUNT = 9;
  const TRAIL_PTS = 34;
  const mPos = new Float32Array(METEOR_COUNT * TRAIL_PTS * 3);
  const mCol = new Float32Array(METEOR_COUNT * TRAIL_PTS * 3);
  const mSz = new Float32Array(METEOR_COUNT * TRAIL_PTS);
  const mGeo = new THREE.BufferGeometry();
  mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  mGeo.setAttribute('color', new THREE.BufferAttribute(mCol, 3));
  mGeo.setAttribute('aSize', new THREE.BufferAttribute(mSz, 1));
  const mMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: `attribute float aSize; varying vec3 vC; void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize; }`,
    fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, r); if (a < 0.005) discard; gl_FragColor = vec4(vC * a, 1.0); }`,
  });
  const meteorPoints = new THREE.Points(mGeo, mMat);
  meteorPoints.frustumCulled = false;
  meteorPoints.renderOrder = 5;
  root.add(meteorPoints);

  const meteors = [];
  let moonPulseT = -10;
  function triggerMoonMeteor(t) {
    moonPulseT = t;
    meteors.length = 0;
    for (let i = 0; i < METEOR_COUNT; i++) {
      // Fan diagonally down-left across the sky starting near & around the Full Moon
      const sx = 0.08 + (rnd() - 0.32) * 0.72;
      const sy = 0.30 + rnd() * 0.28;
      const a = new THREE.Vector3(sx, sy, -1).normalize();
      const b = a.clone().add(new THREE.Vector3(-0.34 - rnd() * 0.24, -0.18 - rnd() * 0.14, 0.02)).normalize();
      const goldTint = i % 3 === 0 ? [1.9, 1.55, 0.95] : [1.35, 1.65, 2.1];
      meteors.push({ a, b, t0: t + i * 0.18 + rnd() * 0.08, dur: 0.92 + rnd() * 0.35, col: goldTint });
    }
  }

  // =========================================================================
  // 5. CATHEDRAL BELL TOWN-WIDE GOLDEN RESONANCE WAVE
  // =========================================================================
  const waveGeo = new THREE.PlaneGeometry(92, 92);
  waveGeo.rotateX(-Math.PI / 2);
  const waveU = { uProg: { value: -1 } };
  const waveMat = new THREE.ShaderMaterial({
    uniforms: waveU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vP; void main(){ vP = (uv - 0.5) * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`${GLSL_COMMON}
      uniform float uProg;
      varying vec2 vP;
      void main(){
        if (uProg < 0.0 || uProg > 1.0) discard;
        float r = length(vP);
        float front = mix(0.05, 0.96, uProg);
        float d1 = abs(r - front);
        float d2 = abs(r - max(0.0, front - 0.085));
        float ring = exp(-d1 * 56.0) + exp(-d2 * 44.0) * 0.52;
        float ang = r > 1e-4 ? atan(vP.y, vP.x) : 0.0;
        float shimmer = 0.75 + 0.25 * sin(ang * 18.0 + uProg * 14.0);
        float fade = smoothstep(0.0, 0.12, uProg) * (1.0 - smoothstep(0.68, 1.0, uProg));
        float a = ring * shimmer * fade * 0.95;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(1.65, 1.18, 0.48) * a, 1.0);
      }`,
  });
  const waveMesh = new THREE.Mesh(waveGeo, waveMat);
  waveMesh.position.set(-16.5, 1.8, -19.5);
  waveMesh.visible = false;
  waveMesh.renderOrder = 4;
  root.add(waveMesh);
  let waveT0 = -10;
  function triggerCathedralWave(origin, t) {
    if (origin) waveMesh.position.set(origin.x, 1.8, origin.z);
    waveT0 = t;
  }

  // =========================================================================
  // UPDATE LOOP
  // =========================================================================
  const tmpA = new THREE.Vector3();
  function update(t, dt, emitSpark, skyU, theme) {
    // 1. Update gift keepsakes
    for (let i = keepsakes.length - 1; i >= 0; i--) {
      const k = keepsakes[i];
      const age = t - k.t0;
      if (age >= k.dur) {
        if (emitSpark) {
          for (let j = 0; j < 42; j++) {
            const a = rnd() * Math.PI * 2;
            emitSpark(k.g.position.x, k.g.position.y, k.g.position.z, Math.cos(a) * (0.8 + rnd() * 1.4), 0.9 + rnd() * 1.8, Math.sin(a) * (0.8 + rnd() * 1.4), [1.9, 1.5, 0.8], 0.9 + rnd() * 0.6, 0.12, 2);
          }
        }
        root.remove(k.g);
        keepsakes.splice(i, 1);
        continue;
      }
      const appear = smooth(0, 0.42, age);
      const vanish = 1 - smooth(k.dur - 0.65, k.dur, age);
      const popScale = (appear < 1 ? 1 + Math.sin(appear * Math.PI) * 0.18 : 1) * appear * vanish * k.scaleMult;
      k.g.scale.setScalar(Math.max(0.001, popScale));
      k.g.position.y = k.startY + smooth(0, 0.9, age) * k.rise + Math.sin(age * 2.8) * 0.11;
      if (k.kind !== 2) k.g.rotation.y = age * 1.55;
      k.anim(age, dt);
      if (emitSpark && age < k.dur - 0.5 && rnd() < 0.45) {
        emitSpark(
          k.g.position.x + (rnd() - 0.5) * 0.6, k.g.position.y + (rnd() - 0.5) * 0.5, k.g.position.z + (rnd() - 0.5) * 0.6,
          (rnd() - 0.5) * 0.4, 0.5 + rnd() * 0.8, (rnd() - 0.5) * 0.4,
          k.kind === 0 ? [1.2, 1.65, 2.1] : [2.0, 1.55, 0.78], 0.7 + rnd() * 0.5, 0.09, 2,
        );
      }
    }

    // 2. Update Santa parachute velvet gift box -> lands -> opens hinged lid -> Champagne Crystal Rose blooms!
    for (let i = airdrops.length - 1; i >= 0; i--) {
      const a = airdrops[i];
      const age = t - a.t0;
      const totalLife = a.dur + a.hoverDur;
      if (age >= totalLife) {
        if (emitSpark) {
          for (let j = 0; j < 70; j++) {
            const ang = rnd() * Math.PI * 2;
            emitSpark(a.pos.x, a.pos.y + 1.35, a.pos.z, Math.cos(ang) * (0.8 + rnd() * 1.6), 1.0 + rnd() * 2.2, Math.sin(ang) * (0.8 + rnd() * 1.6), [1.95, 1.55, 1.72], 1.0 + rnd() * 0.6, 0.12, 2);
          }
        }
        root.remove(a.g);
        airdrops.splice(i, 1);
        continue;
      }
      if (age < a.dur) {
        const u = clamp(age / a.dur);
        const horiz = Math.pow(smooth(0.0, 1.0, u), 1.35);
        const driftCarry = Math.sin(clamp(u / 0.55) * Math.PI) * (1 - u);
        const swayX = Math.sin(age * 3.2) * 0.36 * smooth(0.20, 0.52, u) * (1 - smooth(0.84, 1.0, u));
        const swayZ = Math.cos(age * 2.5) * 0.22 * smooth(0.20, 0.52, u) * (1 - smooth(0.84, 1.0, u));
        a.pos.set(
          mix(a.startPos.x, a.landPos.x, horiz) + a.vel0.x * 0.55 * driftCarry + swayX,
          mix(a.startPos.y, a.landPos.y, Math.pow(u, 0.95)) - 0.75 * Math.sin(clamp(u / 0.4) * Math.PI * 0.5) * (1 - u),
          mix(a.startPos.z, a.landPos.z, horiz) + swayZ,
        );
        a.g.position.copy(a.pos);
        const bloomK = smooth(0.16, 0.46, age);
        const chutePop = bloomK * (1 + Math.sin(bloomK * Math.PI) * 0.15);
        a.chute.scale.setScalar(Math.max(0.001, chutePop));
        a.g.rotation.z = Math.cos(age * 3.2) * 0.18 * bloomK;
        a.g.rotation.x = Math.sin(age * 2.5) * 0.09 * bloomK;
        // Turn gracefully to an elegant 3/4 luxury-box display angle on landing!
        a.box.rotation.y = mix(-0.85, 0.44, smooth(0.3, 1.0, u));
        if (emitSpark) {
          const spCol = theme ? theme.spark.map((c) => c * 1.65) : [1.9, 1.5, 0.9];
          for (let j = 0; j < 2; j++) {
            emitSpark(a.pos.x + (rnd() - 0.5) * 0.35, a.pos.y + 0.15, a.pos.z + (rnd() - 0.5) * 0.35, (rnd() - 0.5) * 0.45, 0.35 + rnd() * 0.55, (rnd() - 0.5) * 0.45, spCol, 0.85 + rnd() * 0.55, 0.10, 2);
          }
        }
      } else {
        const post = age - a.dur;
        if (!a.landed) {
          a.landed = true;
          spawnIceFrost(a.landPos.x, a.landPos.z, t, 1.25);
          if (a.onLand) a.onLand(new THREE.Vector3(a.landPos.x, 0.35, a.landPos.z), 0);
        }
        // 1. Parachute lifts & dissolves rapidly upward in 0.35s
        const chuteFade = 1 - smooth(0.0, 0.35, post);
        a.chute.visible = chuteFade > 0.01;
        a.chute.scale.setScalar(Math.max(0.001, chuteFade));
        a.chute.position.y = 0.76 + (1 - chuteFade) * 1.65;
        // 2. Box sits firmly upright on the dark mirror ice & smoothly hinges open its velvet lid!
        a.pos.copy(a.landPos);
        a.g.position.copy(a.pos);
        a.g.rotation.z *= Math.exp(-10 * dt);
        a.g.rotation.x *= Math.exp(-10 * dt);
        const vanish = 1 - smooth(a.hoverDur - 0.75, a.hoverDur, post);
        a.box.scale.setScalar(Math.max(0.001, vanish));
        const openK = smooth(0.10, 0.78, post);
        a.lidPivot.rotation.x = -openK * 2.28;
        a.innerGlow.intensity = openK * 0.95 * vanish;
        // 3. Crystal Rose OR user-uploaded 3D GLB/Image gift rises gracefully from the open velvet box!
        const roseAge = Math.max(0, post - 0.20);
        const riseK = smooth(0.0, 0.92, roseAge);
        const isRose = !a.content || a.content.isRose;
        a.roseWrap.visible = roseAge > 0.01 && !!a.content;
        a.roseWrap.position.set(0, mix(0.38, isRose ? 1.48 : 1.38, riseK) + Math.sin(roseAge * 2.2) * 0.05, 0.04);
        a.roseWrap.scale.setScalar(Math.max(0.001, mix(0.18, isRose ? 1.42 : 1.30, riseK) * vanish));
        a.roseWrap.rotation.x = isRose ? mix(0.12, 0.38, riseK) : 0.05;
        a.roseWrap.rotation.y = (isRose ? -0.25 : 0.0) + roseAge * (isRose ? 0.55 : 0.72);
        a.roseWrap.rotation.z = isRose ? 0.08 * Math.sin(roseAge * 1.1 + 0.5) : 0;
        if (a.content && a.content.update) a.content.update(roseAge, dt);
        if (emitSpark && post > 0.18 && post < a.hoverDur - 0.6 && rnd() < 0.55) {
          emitSpark(
            a.pos.x + (rnd() - 0.5) * 0.75,
            a.pos.y + 0.65 + rnd() * 1.35,
            a.pos.z + (rnd() - 0.5) * 0.75,
            (rnd() - 0.5) * 0.32, 0.55 + rnd() * 0.85, (rnd() - 0.5) * 0.32,
            rnd() < 0.55 ? [2.0, 1.58, 1.72] : [1.85, 1.65, 1.32], 0.85 + rnd() * 0.55, 0.085, 2,
          );
        }
      }
    }

    // 3. Update ice frost crystal mandalas
    for (let i = frosts.length - 1; i >= 0; i--) {
      const f = frosts[i];
      const age = t - f.t0;
      f.u.uAge.value = age;
      if (age >= f.dur) { root.remove(f.m); f.mat.dispose(); frosts.splice(i, 1); }
    }

    // 4. Update Full Moon halo pulse + Cluster Meteor Shower
    if (skyU && skyU.uMoonPulse) {
      const mk = t - moonPulseT;
      skyU.uMoonPulse.value = mk >= 0 && mk < 3.0 ? Math.sin(clamp(mk / 0.45) * Math.PI * 0.5) * (1 - smooth(0.9, 3.0, mk)) : 0;
    }
    let anyMeteor = false;
    for (let i = 0; i < METEOR_COUNT; i++) {
      const mt = meteors[i];
      const base = i * TRAIL_PTS;
      if (!mt || t < mt.t0 || t > mt.t0 + mt.dur) {
        for (let j = 0; j < TRAIL_PTS; j++) mSz[base + j] = 0;
        continue;
      }
      anyMeteor = true;
      const head = (t - mt.t0) / mt.dur;
      const env = Math.sin(clamp(head) * Math.PI);
      for (let j = 0; j < TRAIL_PTS; j++) {
        const f = j / (TRAIL_PTS - 1);
        const s = head - f * 0.24;
        if (s < 0 || s > 1.05) { mSz[base + j] = 0; continue; }
        tmpA.lerpVectors(mt.a, mt.b, s).normalize().multiplyScalar(340);
        const o3 = (base + j) * 3;
        mPos[o3] = tmpA.x; mPos[o3 + 1] = tmpA.y; mPos[o3 + 2] = tmpA.z;
        const fade = Math.pow(1 - f, 1.85) * env;
        const bright = j < 2 ? 2.4 : 1.35;
        mCol[o3] = mt.col[0] * fade * bright;
        mCol[o3 + 1] = mt.col[1] * fade * bright;
        mCol[o3 + 2] = mt.col[2] * fade * bright;
        mSz[base + j] = mix(8.5, 1.5, f) * env;
      }
    }
    meteorPoints.visible = anyMeteor;
    if (anyMeteor) {
      mGeo.attributes.position.needsUpdate = true;
      mGeo.attributes.color.needsUpdate = true;
      mGeo.attributes.aSize.needsUpdate = true;
    }

    // 5. Update Cathedral golden sound-wave resonance ring
    const wk = (t - waveT0) / 2.6;
    const waveActive = wk >= 0 && wk <= 1;
    waveMesh.visible = waveActive;
    waveU.uProg.value = waveActive ? wk : -1;
  }

  function getCathedralResonance(t) {
    const wk = (t - waveT0) / 2.6;
    return wk >= 0 && wk <= 1 ? Math.sin(wk * Math.PI) : 0;
  }

  return {
    root,
    airdrops,
    keepsakes,
    spawnGiftSurprise,
    dropFromSanta,
    spawnIceFrost,
    triggerMoonMeteor,
    triggerCathedralWave,
    getCathedralResonance,
    update,
  };
}
