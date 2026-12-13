// Sculpted 3D animated Santa's sleigh (with royal crimson-gold filigree panels, brass bow lantern, waving Santa,
// overflowing gift sack) + 4 organically sculpted galloping reindeer (with Rudolph's glowing ruby nose,
// golden reins, jingle-bell collars, and rich golden stardust comet trails).
import * as THREE from 'three';
import { clamp, smooth, mix, mulberry32 } from './util.js';

export function buildSantaSleigh(scene, textures) {
  const root = new THREE.Group();
  root.name = 'Santa 3D Sleigh';
  root.visible = false;
  scene.add(root);

  // Materials (balanced lighting so close-ups stay rich, detailed, never blown out)
  const filigreePanel = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures?.bauble || null,
    bumpMap: textures?.baubleBump || null,
    bumpScale: 0.025,
    metalness: 0.35,
    roughness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.7,
  });
  if (textures?.bauble) {
    // Use a dedicated texture clone scaled nicely for sleigh side panels
    const st = textures.bauble.clone(); st.needsUpdate = true; st.repeat.set(0.42, 0.42); st.offset.set(0.1, 0.15);
    filigreePanel.map = st;
  }
  const crimson = new THREE.MeshPhysicalMaterial({ color: 0x9c0e1a, metalness: 0.22, roughness: 0.26, clearcoat: 0.85, envMapIntensity: 1.6 });
  const coatRed = new THREE.MeshStandardMaterial({ color: 0xb51422, roughness: 0.72, metalness: 0.05 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xebb852, metalness: 0.96, roughness: 0.18, envMapIntensity: 1.9 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc4923b, metalness: 0.92, roughness: 0.26, envMapIntensity: 1.7 });
  const fur = new THREE.MeshStandardMaterial({ color: 0xf2e9dc, roughness: 0.90 });
  const darkLeather = new THREE.MeshStandardMaterial({ color: 0x18151a, roughness: 0.52, metalness: 0.2 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xebba96, roughness: 0.68 });
  const cheek = new THREE.MeshStandardMaterial({ color: 0xdd7070, roughness: 0.72 });
  const deerCoat = new THREE.MeshStandardMaterial({ color: 0x7a4928, roughness: 0.78 });
  const deerDark = new THREE.MeshStandardMaterial({ color: 0x543019, roughness: 0.82 });
  const deerChest = new THREE.MeshStandardMaterial({ color: 0xd9c2a0, roughness: 0.85 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0xdcc08c, roughness: 0.42, metalness: 0.25 });
  const sackMat = new THREE.MeshStandardMaterial({ color: 0x5c2418, roughness: 0.88 });
  const lanternGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.15, 0.50) });
  const rudolphGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.9, 0.24, 0.16) });
  const fairyBulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.45, 0.70) });

  // Gentle balanced local warm key lights on camera-facing side (-Z when flying +X->-X)
  const bowLight = new THREE.PointLight(0xffb866, 6.2, 18, 1.6);
  bowLight.position.set(1.8, 1.55, -1.35);
  root.add(bowLight);
  const teamLight = new THREE.PointLight(0xffcf8a, 5.4, 16, 1.5);
  teamLight.position.set(5.2, 1.65, -1.6);
  root.add(teamLight);

  // =========================================================================
  // 1. ROYAL CARVED CRIMSON & GOLD FILIGREE SLEIGH (+X forward)
  // =========================================================================
  const sleigh = new THREE.Group();
  root.add(sleigh);

  const sideShape = new THREE.Shape();
  sideShape.moveTo(-1.55, 0.35);
  sideShape.bezierCurveTo(-1.78, 1.08, -1.46, 1.68, -0.84, 1.62);
  sideShape.bezierCurveTo(-0.34, 1.56, -0.15, 0.92, 0.45, 0.92);
  sideShape.bezierCurveTo(1.06, 0.92, 1.26, 1.40, 1.60, 1.34);
  sideShape.bezierCurveTo(1.82, 1.28, 1.74, 0.65, 1.28, 0.35);
  sideShape.lineTo(-1.55, 0.35);
  const sideGeo = new THREE.ExtrudeGeometry(sideShape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 3 });

  for (const sz of [-0.66, 0.58]) {
    const panel = new THREE.Mesh(sideGeo, filigreePanel);
    panel.position.z = sz;
    sleigh.add(panel);
  }
  const trimPts = [
    new THREE.Vector3(-1.54, 1.15, 0), new THREE.Vector3(-1.26, 1.60, 0), new THREE.Vector3(-0.78, 1.60, 0),
    new THREE.Vector3(-0.22, 1.08, 0), new THREE.Vector3(0.45, 0.94, 0), new THREE.Vector3(1.16, 1.26, 0),
    new THREE.Vector3(1.60, 1.34, 0), new THREE.Vector3(1.68, 1.05, 0),
  ];
  const trimCurve = new THREE.CatmullRomCurve3(trimPts);
  const trimGeo = new THREE.TubeGeometry(trimCurve, 40, 0.044, 8, false);
  const bulbGeo = new THREE.SphereGeometry(0.032, 8, 6);
  for (const sz of [-0.67, 0.67]) {
    const tr = new THREE.Mesh(trimGeo, gold); tr.position.z = sz; sleigh.add(tr);
    // Tiny warm fairy bulbs tucked along the golden rail
    for (let k = 1; k <= 11; k++) {
      const pt = trimCurve.getPointAt(k / 12);
      const b = new THREE.Mesh(bulbGeo, fairyBulb);
      b.position.set(pt.x, pt.y - 0.05, sz + (sz < 0 ? -0.025 : 0.025));
      sleigh.add(b);
    }
  }
  // Base, front dash, backrest, velvet bench
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.12, 1.26), crimson); floor.position.set(-0.1, 0.40, 0); sleigh.add(floor);
  const frontDash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.96, 1.28), crimson); frontDash.position.set(1.42, 0.85, 0); frontDash.rotation.z = -0.32; sleigh.add(frontDash);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.24, 1.28), crimson); backWall.position.set(-1.46, 0.98, 0); backWall.rotation.z = 0.24; sleigh.add(backWall);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 1.18), new THREE.MeshStandardMaterial({ color: 0x640914, roughness: 0.85 }));
  seat.position.set(0.05, 0.62, 0); sleigh.add(seat);
  const seatTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.22, 10), gold); seatTrim.rotation.x = Math.PI / 2; seatTrim.position.set(0.52, 0.78, 0); sleigh.add(seatTrim);

  // Sweeping golden curved runners & scrolled struts
  const runnerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.86, 0.10, 0), new THREE.Vector3(-1.35, 0.0, 0), new THREE.Vector3(0.0, 0.0, 0),
    new THREE.Vector3(1.35, 0.02, 0), new THREE.Vector3(1.90, 0.26, 0), new THREE.Vector3(2.14, 0.66, 0),
    new THREE.Vector3(1.96, 0.90, 0), new THREE.Vector3(1.75, 0.78, 0),
  ]);
  const runnerGeo = new THREE.TubeGeometry(runnerCurve, 44, 0.048, 8, false);
  for (const sz of [-0.62, 0.62]) {
    const run = new THREE.Mesh(runnerGeo, gold); run.position.z = sz; sleigh.add(run);
    for (const sx of [-1.15, 0.0, 1.05]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.42, 8), brass);
      strut.position.set(sx, 0.21, sz); sleigh.add(strut);
    }
  }
  const frontBar = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 1.32, 10), gold);
  frontBar.rotation.x = Math.PI / 2; frontBar.position.set(1.90, 0.48, 0); sleigh.add(frontBar);

  // Hanging warm brass bow lantern
  const hookCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(1.52, 1.28, 0), new THREE.Vector3(1.84, 1.58, 0), new THREE.Vector3(2.04, 1.44, 0)]);
  sleigh.add(new THREE.Mesh(new THREE.TubeGeometry(hookCurve, 14, 0.024, 6, false), brass));
  const bowLantern = new THREE.Group(); bowLantern.position.set(2.04, 1.20, 0); sleigh.add(bowLantern);
  bowLantern.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.095, 0.27, 6), lanternGlow));
  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 6), brass); lCap.position.y = 0.19; bowLantern.add(lCap);
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.06, 6), brass); lBase.position.y = -0.16; bowLantern.add(lBase);

  // =========================================================================
  // 2. OVERFLOWING VELVET GIFT SACK
  // =========================================================================
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.68, 20, 14), sackMat);
  sack.scale.set(1.02, 1.15, 0.92); sack.position.set(-0.82, 1.06, 0); sleigh.add(sack);
  const sackCollar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.09, 8, 18), sackMat);
  sackCollar.rotation.x = Math.PI / 2; sackCollar.position.set(-0.80, 1.66, 0); sleigh.add(sackCollar);
  const giftColors = [[0xbd1622, 0xf2c968], [0x14633e, 0xf2c968], [0x22468a, 0xf5ebd6], [0xe6b44c, 0x9e121b], [0xf4ece0, 0xbd1622]];
  [[-0.65, 1.78, 0.18, 0.34], [-0.95, 1.82, -0.18, 0.38], [-0.88, 1.86, 0.22, 0.28], [-0.62, 1.72, -0.24, 0.30], [-0.78, 1.98, 0.0, 0.26]].forEach(([gx, gy, gz, gs], idx) => {
    const [cb, cr] = giftColors[idx];
    const gg = new THREE.Group(); gg.position.set(gx, gy, gz); gg.rotation.set(0.2 * idx - 0.3, idx * 0.7, -0.25 + 0.12 * idx);
    const bm = new THREE.MeshStandardMaterial({ color: cb, roughness: 0.45 });
    const rm = new THREE.MeshStandardMaterial({ color: cr, metalness: 0.7, roughness: 0.25 });
    gg.add(new THREE.Mesh(new THREE.BoxGeometry(gs, gs * 0.9, gs), bm));
    gg.add(new THREE.Mesh(new THREE.BoxGeometry(gs * 1.03, gs * 0.92, gs * 0.2), rm));
    gg.add(new THREE.Mesh(new THREE.BoxGeometry(gs * 0.2, gs * 0.92, gs * 1.03), rm));
    sleigh.add(gg);
  });

  // =========================================================================
  // 3. SCULPTED 3D SANTA CLAUS (seated, waving camera-facing hand)
  // =========================================================================
  const santa = new THREE.Group(); santa.position.set(0.06, 0.80, 0); sleigh.add(santa);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 16), coatRed);
  torso.scale.set(0.95, 1.18, 1.06); torso.position.set(0, 0.48, 0); santa.add(torso);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.47, 0.12, 20), darkLeather); belt.position.set(0.02, 0.36, 0); santa.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 0.18), gold); buckle.position.set(0.46, 0.36, 0); santa.add(buckle);
  const furHem = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.08, 8, 20), fur); furHem.rotation.x = Math.PI / 2; furHem.position.set(0, 0.14, 0); santa.add(furHem);
  const furCollar = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.085, 8, 18), fur); furCollar.rotation.x = Math.PI / 2; furCollar.position.set(0.02, 0.92, 0); santa.add(furCollar);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), skin); head.position.set(0.05, 1.14, 0); santa.add(head);
  for (const sz of [-0.11, 0.11]) {
    const ch = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), cheek); ch.position.set(0.23, 1.12, sz); santa.add(ch);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), darkLeather); eye.position.set(0.25, 1.19, sz * 0.72); santa.add(eye);
  }
  const sNose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), cheek); sNose.position.set(0.28, 1.13, 0); santa.add(sNose);
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 14), fur); beard.rotation.x = Math.PI; beard.rotation.z = 0.25; beard.position.set(0.21, 0.90, 0); santa.add(beard);
  const stacheL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), fur); stacheL.scale.set(0.7, 0.55, 1.25); stacheL.position.set(0.26, 1.06, 0.07); santa.add(stacheL);
  const stacheR = stacheL.clone(); stacheR.position.z = -0.07; santa.add(stacheR);
  const hatTrim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.068, 8, 20), fur); hatTrim.rotation.x = Math.PI / 2; hatTrim.rotation.y = 0.16; hatTrim.position.set(0.04, 1.30, 0); santa.add(hatTrim);
  const hatCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.04, 1.32, 0), new THREE.Vector3(-0.04, 1.62, 0.02), new THREE.Vector3(-0.26, 1.72, 0.05), new THREE.Vector3(-0.42, 1.54, 0.07)]);
  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.52, 14), coatRed); hatCone.position.set(-0.06, 1.54, 0); hatCone.rotation.z = 0.42; santa.add(hatCone);
  santa.add(new THREE.Mesh(new THREE.TubeGeometry(hatCurve, 14, 0.08, 8, false), coatRed));
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), fur); pom.position.set(-0.42, 1.54, 0.07); santa.add(pom);

  // Far arm (+Z) holding reins forward
  const leftArm = new THREE.Group(); leftArm.position.set(0.08, 0.78, 0.36); santa.add(leftArm);
  const laMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.46, 6, 10), coatRed); laMesh.rotation.z = -1.18; laMesh.position.set(0.26, -0.06, -0.04); leftArm.add(laMesh);
  const laCuff = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 6, 12), fur); laCuff.rotation.y = Math.PI / 2; laCuff.position.set(0.50, -0.14, -0.08); leftArm.add(laCuff);
  const laGlove = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), darkLeather); laGlove.position.set(0.58, -0.16, -0.09); leftArm.add(laGlove);

  // Near camera-facing arm (-Z) raised & joyfully waving!
  const waveArm = new THREE.Group(); waveArm.position.set(0.08, 0.80, -0.36); santa.add(waveArm);
  const raMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.48, 6, 10), coatRed); raMesh.rotation.z = -0.35; raMesh.rotation.x = -0.25; raMesh.position.set(0.12, 0.26, -0.08); waveArm.add(raMesh);
  const raCuff = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 6, 12), fur); raCuff.rotation.x = Math.PI / 2; raCuff.position.set(0.21, 0.52, -0.14); waveArm.add(raCuff);
  const raGlove = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 8), darkLeather); raGlove.position.set(0.24, 0.62, -0.16); waveArm.add(raGlove);

  // =========================================================================
  // 4. FOUR ORGANICALLY SCULPTED 3D GALLOPING REINDEER
  // =========================================================================
  // Organic Lathe torso (broad muscular chest -> slender waist -> rounded haunch, NO hotdog cylinder!)
  const bodyProfile = [
    new THREE.Vector2(0.00, -0.68),
    new THREE.Vector2(0.17, -0.58),
    new THREE.Vector2(0.24, -0.36), // haunch
    new THREE.Vector2(0.20, -0.04), // slender waist
    new THREE.Vector2(0.27, 0.30),  // muscular chest
    new THREE.Vector2(0.22, 0.54),
    new THREE.Vector2(0.00, 0.66),
  ];
  const deerBodyGeo = new THREE.LatheGeometry(bodyProfile, 18);
  deerBodyGeo.rotateZ(-Math.PI / 2); // +Y lathe axis -> +X forward!

  // Tapered graceful neck
  const neckGeo = new THREE.CylinderGeometry(0.105, 0.175, 0.58, 14);
  const upperLegGeo = new THREE.CylinderGeometry(0.068, 0.044, 0.38, 10); upperLegGeo.translate(0, -0.19, 0);
  const lowerLegGeo = new THREE.CylinderGeometry(0.038, 0.026, 0.36, 8); lowerLegGeo.translate(0, -0.18, 0);

  const reindeerList = [];
  function makeReindeer(rx, ry, rz, isRudolph, phase) {
    const dg = new THREE.Group(); dg.position.set(rx, ry, rz); root.add(dg);

    const body = new THREE.Mesh(deerBodyGeo, deerCoat);
    body.scale.set(1.02, 1.04, 0.86); body.position.set(0, 0.74, 0); dg.add(body);
    // Creamy winter chest ruff
    const chestRuff = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), deerChest);
    chestRuff.scale.set(0.9, 1.15, 0.82); chestRuff.position.set(0.42, 0.78, 0); dg.add(chestRuff);
    // Saddle strap over back
    const saddle = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.032, 8, 18), crimson);
    saddle.rotation.y = Math.PI / 2; saddle.scale.set(0.88, 1.05, 1.0); saddle.position.set(0.06, 0.74, 0); dg.add(saddle);

    // Arched tapered neck + sculpted head
    const neck = new THREE.Mesh(neckGeo, deerCoat);
    neck.rotation.z = -0.52; neck.position.set(0.54, 1.02, 0); dg.add(neck);
    const headG = new THREE.Group(); headG.position.set(0.75, 1.28, 0); dg.add(headG);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 10), deerCoat); skull.scale.set(1.28, 0.90, 0.85); headG.add(skull);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.098, 0.25, 10), deerChest);
    snout.rotation.z = -Math.PI / 2; snout.position.set(0.20, -0.04, 0); headG.add(snout);
    // Rudolph's bright glowing ruby-red nose vs dark nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(isRudolph ? 0.072 : 0.040, 10, 8), isRudolph ? rudolphGlow : darkLeather);
    nose.position.set(0.34, -0.02, 0); headG.add(nose);
    if (isRudolph) {
      const rnLight = new THREE.PointLight(0xff2616, 5.5, 6.5, 2); rnLight.position.set(0.42, -0.02, -0.05); headG.add(rnLight);
    }
    for (const sz of [-0.088, 0.088]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.17, 6), deerCoat);
      ear.position.set(-0.07, 0.13, sz * 1.2); ear.rotation.x = sz > 0 ? 0.45 : -0.45; ear.rotation.z = 0.28; headG.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), darkLeather); eye.position.set(0.09, 0.04, sz); headG.add(eye);
      // Graceful curved branching antlers
      const s = sz > 0 ? 1 : -1;
      const beam = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.02, 0.12, s * 0.05),
        new THREE.Vector3(-0.10, 0.38, s * 0.16),
        new THREE.Vector3(0.04, 0.64, s * 0.27),
        new THREE.Vector3(0.20, 0.80, s * 0.24),
      ]);
      headG.add(new THREE.Mesh(new THREE.TubeGeometry(beam, 12, 0.020, 6, false), antlerMat));
      const tine1 = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.06, 0.34, s * 0.14), new THREE.Vector3(0.14, 0.46, s * 0.17)]);
      const tine2 = new THREE.CatmullRomCurve3([new THREE.Vector3(0.00, 0.56, s * 0.24), new THREE.Vector3(-0.12, 0.74, s * 0.35)]);
      headG.add(new THREE.Mesh(new THREE.TubeGeometry(tine1, 6, 0.014, 5, false), antlerMat));
      headG.add(new THREE.Mesh(new THREE.TubeGeometry(tine2, 6, 0.013, 5, false), antlerMat));
    }
    // Fluffy white deer tail
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.22, 8), fur);
    tail.position.set(-0.66, 0.84, 0); tail.rotation.z = 0.95; dg.add(tail);
    // Red velvet jingle-bell collar
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.036, 8, 16), crimson);
    collar.rotation.y = Math.PI / 2; collar.rotation.z = 0.48; collar.position.set(0.45, 0.85, 0); dg.add(collar);
    for (let b = 0; b < 5; b++) {
      const ba = (b / 5) * Math.PI * 2;
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), gold);
      bell.position.set(0.47, 0.85 + Math.cos(ba) * 0.20, Math.sin(ba) * 0.20); dg.add(bell);
    }

    // 4 Tapered articulated galloping legs
    const makeLeg = (lx, lz) => {
      const hip = new THREE.Group(); hip.position.set(lx, 0.64, lz); dg.add(hip);
      hip.add(new THREE.Mesh(upperLegGeo, deerCoat));
      const knee = new THREE.Group(); knee.position.y = -0.36; hip.add(knee);
      knee.add(new THREE.Mesh(lowerLegGeo, deerDark));
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.038, 0.07, 8), darkLeather); hoof.position.y = -0.37; knee.add(hoof);
      return { hip, knee };
    };
    const legs = { fl: makeLeg(0.36, 0.13), fr: makeLeg(0.36, -0.13), bl: makeLeg(-0.36, 0.13), br: makeLeg(-0.36, -0.13) };
    reindeerList.push({ g: dg, baseY: ry, headG, legs, phase });
    return dg;
  }

  // Two tandem pairs; Rudolph leads on camera-facing near side (-Z)
  makeReindeer(3.4, 0.20, -0.58, false, 0.0);
  makeReindeer(3.4, 0.20, 0.58, false, 0.7);
  makeReindeer(5.6, 0.42, 0.56, false, 1.4);
  makeReindeer(5.6, 0.42, -0.56, true, 2.0);

  // Shimmering golden reins linking both pairs back to Santa's hands
  for (const sz of [-0.56, 0.56]) {
    const rCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.65, 1.42, sz * 0.25),
      new THREE.Vector3(1.95, 0.96, sz * 0.85),
      new THREE.Vector3(3.8, 1.08, sz),
      new THREE.Vector3(5.0, 1.04, sz),
      new THREE.Vector3(6.1, 1.30, sz),
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(rCurve, 32, 0.015, 5, false), gold));
  }

  // Generous invisible click hitbox spanning Santa, sleigh, gift sack & reindeer team
  const pickBox = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.4, 3.4), new THREE.MeshBasicMaterial({ visible: false }));
  pickBox.position.set(2.0, 1.25, 0);
  root.add(pickBox);

  // =========================================================================
  // 5. FLIGHT PATH & ANIMATION
  // =========================================================================
  let startT = -100;
  let duration = 10.0;
  let tossT = -10;
  const rnd = mulberry32(2512);
  const pos = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const dir = new THREE.Vector3(-1, 0, 0);
  const dropOrigin = new THREE.Vector3();
  const runnerWorldL = new THREE.Vector3();
  const runnerWorldR = new THREE.Vector3();
  const hoofWorld = new THREE.Vector3();

  function evalFlight(k, out) {
    const x = mix(34, -34, k);
    const z = -22 + Math.sin(k * Math.PI) * 9.5;
    const y = 14.0 + Math.sin(k * Math.PI) * 4.0 + Math.sin(k * Math.PI * 2) * 0.42;
    return out.set(x, y, z);
  }

  function launch(t, dur = 10.0) { startT = t; duration = dur; }
  function triggerDrop(t) {
    tossT = t;
    root.updateMatrixWorld(true);
    return dropOrigin.set(-0.65, 1.55, -0.35).applyMatrix4(root.matrixWorld).clone();
  }

  function update(t, dt, emitSpark, theme) {
    const k = (t - startT) / duration;
    const active = k >= 0 && k <= 1;
    root.visible = active;
    if (!active) return { active: false, k: -1, pos, dir };

    evalFlight(k, pos);
    evalFlight(Math.min(1, k + 0.008), ahead);
    dir.subVectors(ahead, pos).normalize();
    root.position.copy(pos);
    const yaw = Math.atan2(-dir.z, dir.x);
    const pitch = Math.asin(clamp(dir.y, -0.8, 0.8));
    root.rotation.set(0, yaw, pitch);
    root.rotateX(-0.08 * Math.sin(k * Math.PI));
    const scaleFade = smooth(0, 0.05, k) * (1 - smooth(0.95, 1, k));
    root.scale.setScalar(Math.max(0.001, 0.88 * scaleFade));

    const tossK = t - tossT;
    const tossBoost = tossK >= 0 && tossK < 0.75 ? Math.sin((tossK / 0.75) * Math.PI) * 0.65 : 0;
    waveArm.rotation.z = Math.sin(t * 7.0) * 0.25 + tossBoost;
    waveArm.rotation.x = Math.cos(t * 3.5) * 0.10 - tossBoost * 0.35;
    bowLantern.rotation.z = 0.14 + Math.sin(t * 5.0) * 0.08;

    for (const r of reindeerList) {
      const ph = t * 9.2 + r.phase;
      r.g.position.y = r.baseY + Math.sin(ph) * 0.16;
      r.g.rotation.z = Math.cos(ph) * 0.10;
      r.headG.rotation.z = -Math.cos(ph) * 0.08;
      const fA = Math.sin(ph);
      const bA = Math.sin(ph + Math.PI * 0.85);
      r.legs.fl.hip.rotation.z = 0.72 * fA + 0.18;
      r.legs.fl.knee.rotation.z = -0.78 * Math.max(0, -fA) - 0.18;
      r.legs.fr.hip.rotation.z = 0.72 * Math.sin(ph + 0.45) + 0.18;
      r.legs.fr.knee.rotation.z = -0.78 * Math.max(0, -Math.sin(ph + 0.45)) - 0.18;
      r.legs.bl.hip.rotation.z = 0.68 * bA - 0.20;
      r.legs.bl.knee.rotation.z = 0.60 * Math.max(0, bA) + 0.15;
      r.legs.br.hip.rotation.z = 0.68 * Math.sin(ph + Math.PI * 0.85 + 0.45) - 0.20;
      r.legs.br.knee.rotation.z = 0.60 * Math.max(0, Math.sin(ph + Math.PI * 0.85 + 0.45)) + 0.15;
    }

    // Lush twin golden stardust comet ribbons behind sleigh runners + subtle hoof dust
    if (emitSpark && scaleFade > 0.2) {
      root.updateMatrixWorld(true);
      runnerWorldL.set(-1.86, 0.10, -0.62).applyMatrix4(root.matrixWorld);
      runnerWorldR.set(-1.86, 0.10, 0.62).applyMatrix4(root.matrixWorld);
      const spCol = theme ? theme.spark.map((c) => c * 1.75) : [1.8, 1.4, 0.72];
      for (let i = 0; i < 10; i++) {
        const src = i % 2 ? runnerWorldL : runnerWorldR;
        emitSpark(
          src.x + (rnd() - 0.5) * 0.46, src.y + (rnd() - 0.5) * 0.36, src.z + (rnd() - 0.5) * 0.46,
          -dir.x * (1.8 + rnd() * 2.4) + (rnd() - 0.5) * 1.1,
          -0.20 - rnd() * 0.75,
          -dir.z * (1.8 + rnd() * 2.4) + (rnd() - 0.5) * 1.1,
          i % 4 === 0 ? [2.3, 2.0, 1.5] : spCol,
          1.7 + rnd() * 1.6,
          0.08 + rnd() * 0.12,
          2,
        );
      }
      // Subtle twinkling magic sparks kicked up under the galloping hooves
      for (let i = 0; i < 4; i++) {
        hoofWorld.set(3.0 + rnd() * 3.2, -0.1 + rnd() * 0.3, (rnd() - 0.5) * 1.4).applyMatrix4(root.matrixWorld);
        emitSpark(hoofWorld.x, hoofWorld.y, hoofWorld.z, -dir.x * 0.8, -0.35 - rnd() * 0.4, -dir.z * 0.8, spCol, 1.1 + rnd() * 0.9, 0.09 + rnd() * 0.08, 2);
      }
    }
    return { active: true, k, pos, dir };
  }

  const api = { root, launch, triggerDrop, update, pos, dir, pickables: [pickBox] };
  pickBox.userData.santa = api;
  return api;
}
