// Sculpted 3D animated Santa's sleigh (with royal crimson-gold filigree panels, brass bow lantern, waving Santa,
// overflowing gift sack) + 4 organically sculpted galloping reindeer (with Rudolph's glowing ruby nose,
// golden reins, jingle-bell collars, and rich golden stardust comet trails).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, smooth, mix, mulberry32, GLSL_COMMON } from './util.js';

export function buildSantaSleigh(scene, textures) {
  const root = new THREE.Group();
  root.name = 'Santa 3D Sleigh';
  root.visible = false;
  scene.add(root);

  // Materials (balanced lighting so close-ups stay rich, detailed, never blown out; pure MeshStandardMaterial PBR)
  const filigreePanel = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures?.bauble || null,
    bumpMap: textures?.baubleBump || null,
    bumpScale: 0.025,
    metalness: 0.42,
    roughness: 0.16,
    envMapIntensity: 1.95,
  });
  if (textures?.bauble) {
    // Use a dedicated texture clone scaled nicely for sleigh side panels
    const st = textures.bauble.clone(); st.needsUpdate = true; st.repeat.set(0.42, 0.42); st.offset.set(0.1, 0.15);
    filigreePanel.map = st;
  }
  const crimson = new THREE.MeshStandardMaterial({ color: 0x9c0e1a, metalness: 0.30, roughness: 0.19, envMapIntensity: 1.85 });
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
  const lanternGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.15, 0.50), transparent: true, opacity: 0.68, depthWrite: false });
  const rudolphGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.12, 0.065) });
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

  // Ornate Baroque gilded scrollwork side-rails & filigree volutes
  const rearScrollCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.46, 1.38, 0), new THREE.Vector3(-1.26, 1.56, 0), new THREE.Vector3(-0.92, 1.50, 0),
    new THREE.Vector3(-0.74, 1.24, 0), new THREE.Vector3(-0.94, 1.04, 0), new THREE.Vector3(-1.16, 1.14, 0),
    new THREE.Vector3(-1.08, 1.30, 0),
  ]);
  const waistScrollCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.76, 1.12, 0), new THREE.Vector3(-0.36, 0.86, 0), new THREE.Vector3(0.24, 0.72, 0),
    new THREE.Vector3(0.86, 0.84, 0), new THREE.Vector3(1.36, 1.16, 0), new THREE.Vector3(1.56, 1.04, 0),
    new THREE.Vector3(1.36, 0.86, 0),
  ]);
  const lowerFiligreeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.25, 0.50, 0), new THREE.Vector3(-0.62, 0.68, 0), new THREE.Vector3(0.08, 0.54, 0),
    new THREE.Vector3(0.76, 0.66, 0), new THREE.Vector3(1.32, 0.56, 0),
  ]);
  const rearScrollGeo = new THREE.TubeGeometry(rearScrollCurve, 26, 0.025, 6, false);
  const waistScrollGeo = new THREE.TubeGeometry(waistScrollCurve, 28, 0.024, 6, false);
  const lowerFiligreeGeo = new THREE.TubeGeometry(lowerFiligreeCurve, 22, 0.020, 6, false);
  const rosetteGeo = new THREE.SphereGeometry(0.044, 8, 6);

  for (const sz of [-0.67, 0.67]) {
    const sideSign = sz < 0 ? -1 : 1;
    const tr = new THREE.Mesh(trimGeo, gold); tr.position.z = sz; sleigh.add(tr);
    const outZ = sz + sideSign * 0.036;
    const rs = new THREE.Mesh(rearScrollGeo, gold); rs.position.z = outZ; sleigh.add(rs);
    const ws = new THREE.Mesh(waistScrollGeo, gold); ws.position.z = outZ; sleigh.add(ws);
    const lf = new THREE.Mesh(lowerFiligreeGeo, brass); lf.position.z = outZ; sleigh.add(lf);
    // Tiny gilded scrollwork rosette medallions
    for (const [rx, ry] of [[-1.06, 1.24], [-0.28, 0.86], [0.46, 0.76], [1.34, 0.96]]) {
      const ros = new THREE.Mesh(rosetteGeo, gold);
      ros.scale.set(1, 1, 0.45);
      ros.position.set(rx, ry, outZ + sideSign * 0.01);
      sleigh.add(ros);
    }
    // Tiny warm fairy bulbs tucked along the golden rail
    for (let k = 1; k <= 11; k++) {
      const pt = trimCurve.getPointAt(k / 12);
      const b = new THREE.Mesh(bulbGeo, fairyBulb);
      b.position.set(pt.x, pt.y - 0.05, sz + sideSign * 0.025);
      sleigh.add(b);
    }
  }
  // Regal gilded backrest crest arch & prow star crest
  const backCrestCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.42, 1.48, -0.64), new THREE.Vector3(-1.48, 1.72, -0.32),
    new THREE.Vector3(-1.50, 1.82, 0), new THREE.Vector3(-1.48, 1.72, 0.32),
    new THREE.Vector3(-1.42, 1.48, 0.64),
  ]);
  sleigh.add(new THREE.Mesh(new THREE.TubeGeometry(backCrestCurve, 22, 0.030, 6, false), gold));
  const crestJewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), gold);
  crestJewel.position.set(-1.50, 1.88, 0);
  sleigh.add(crestJewel);
  // Base, front dash, backrest, velvet bench
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.12, 1.26), crimson); floor.position.set(-0.1, 0.40, 0); sleigh.add(floor);
  const frontDash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.96, 1.28), crimson); frontDash.position.set(1.42, 0.85, 0); frontDash.rotation.z = -0.32; sleigh.add(frontDash);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.24, 1.28), crimson); backWall.position.set(-1.46, 0.98, 0); backWall.rotation.z = 0.24; sleigh.add(backWall);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 1.18), new THREE.MeshStandardMaterial({ color: 0x640914, roughness: 0.85 }));
  seat.position.set(0.05, 0.62, 0); sleigh.add(seat);
  const seatTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.22, 10), gold); seatTrim.rotation.x = Math.PI / 2; seatTrim.position.set(0.52, 0.78, 0); sleigh.add(seatTrim);

  // Sweeping golden curved runners & scrolled swan-neck struts
  const runnerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.86, 0.10, 0), new THREE.Vector3(-1.35, 0.0, 0), new THREE.Vector3(0.0, 0.0, 0),
    new THREE.Vector3(1.35, 0.02, 0), new THREE.Vector3(1.90, 0.26, 0), new THREE.Vector3(2.14, 0.66, 0),
    new THREE.Vector3(1.96, 0.90, 0), new THREE.Vector3(1.75, 0.78, 0),
  ]);
  const runnerGeo = new THREE.TubeGeometry(runnerCurve, 44, 0.048, 8, false);
  const swanStrutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0.02, 0), new THREE.Vector3(0.08, 0.14, 0),
    new THREE.Vector3(-0.06, 0.28, 0), new THREE.Vector3(0.04, 0.40, 0),
  ]);
  const swanStrutGeo = new THREE.TubeGeometry(swanStrutCurve, 14, 0.028, 6, false);
  for (const sz of [-0.62, 0.62]) {
    const run = new THREE.Mesh(runnerGeo, gold); run.position.z = sz; sleigh.add(run);
    for (const sx of [-1.15, 0.0, 1.05]) {
      const strut = new THREE.Mesh(swanStrutGeo, brass);
      strut.position.set(sx, 0, sz); sleigh.add(strut);
    }
  }
  const frontBar = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 1.32, 10), gold);
  frontBar.rotation.x = Math.PI / 2; frontBar.position.set(1.90, 0.48, 0); sleigh.add(frontBar);

  // Opposed scrolls curl under the swept tail and inward from the prow.
  for (const side of [-1, 1]) {
    for (const [cx, cy, sign, radius] of [[-1.84,0.36,-1,0.27],[1.92,0.68,1,0.19]]) {
      const arc = [];
      for (let i=0; i<=24; i++) {
        const f=i/24, a=f*8.6, r=radius*(1-0.89*f);
        arc.push(new THREE.Vector3(cx+sign*r*Math.sin(a),cy-r*Math.cos(a),side*0.62));
      }
      const curl = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc),32,0.026,6);
      sleigh.add(new THREE.Mesh(curl,brass));
      const boss = new THREE.Mesh(rosetteGeo,gold);
      boss.position.copy(arc[24]);
      sleigh.add(boss);
    }
  }

  // Bake only rigid trim in sleigh space. The hanging cage and rider move separately.
  for (const material of [gold,brass,fairyBulb]) {
    const pieces = sleigh.children.filter(m => m.material === material);
    const shapes = pieces.map(m => {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      return g.applyMatrix4(m.matrix);
    });
    sleigh.remove(...pieces);
    sleigh.add(new THREE.Mesh(mergeGeometries(shapes,false),material));
    for (const g of shapes) g.dispose();
  }

  // Heirloom hanging warm brass prow lantern with cage mullions, inner flame core & glowing halo
  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.48, 1.24, 0), new THREE.Vector3(1.78, 1.62, 0),
    new THREE.Vector3(2.04, 1.56, 0), new THREE.Vector3(2.08, 1.40, 0),
  ]);
  sleigh.add(new THREE.Mesh(new THREE.TubeGeometry(hookCurve, 18, 0.024, 6, false), brass));
  const hookScroll = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.56, 1.08, 0), new THREE.Vector3(1.80, 1.26, 0), new THREE.Vector3(1.86, 1.48, 0),
  ]);
  sleigh.add(new THREE.Mesh(new THREE.TubeGeometry(hookScroll, 12, 0.016, 5, false), gold));
  const bowLantern = new THREE.Group(); bowLantern.position.set(2.08, 1.16, 0); sleigh.add(bowLantern);
  // Hanging chain ring
  const hangRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.010, 6, 12), gold);
  hangRing.position.y = 0.26; bowLantern.add(hangRing);
  // Warm translucent amber glass body + hot white-gold inner flame core
  const glassMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.105, 0.30, 6), lanternGlow);
  bowLantern.add(glassMesh);
  const flameCoreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.92, 0.96) });
  const flameCore = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 6), flameCoreMat);
  flameCore.scale.set(0.85, 1.55, 0.85);
  flameCore.position.y = -0.02;
  bowLantern.add(flameCore);
  // 6 vertical antique-brass corner mullions
  const mullionGeo = new THREE.CylinderGeometry(0.012, 0.010, 0.32, 4);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const mul = new THREE.Mesh(mullionGeo, brass);
    mul.position.set(Math.sin(a) * 0.129, 0, Math.cos(a) * 0.129);
    mul.rotation.set(0.132, a, 0, 'YXZ');
    bowLantern.add(mul);
  }
  const lCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.165, 0.04, 6), gold); lCrown.position.y = 0.155; bowLantern.add(lCrown);
  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.185, 0.15, 6), brass); lCap.position.y = 0.23; bowLantern.add(lCap);
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.145, 0.065, 6), brass); lBase.position.y = -0.175; bowLantern.add(lBase);
  const lAcorn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.10, 6), gold); lAcorn.rotation.x = Math.PI; lAcorn.position.y = -0.25; bowLantern.add(lAcorn);
  // Soft radial golden halo aura around the prow lantern
  const prowHaloU = { uFlame: { value: 1 } };
  const prowHaloGeo = new THREE.PlaneGeometry(1.15, 1.15);
  const prowHaloMat = new THREE.ShaderMaterial({
    uniforms: prowHaloU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        float s = length(modelViewMatrix[0].xyz);
        vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mvCenter.xy += position.xy * s;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uFlame;
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        if (r >= 1.0) discard;
        vec2 p = abs(vUv-0.5)*2.0;
        float rays = exp(-26.0*min(p.x,p.y)-3.8*r);
        float ring = exp(-abs(r-0.49)*42.0);
        vec3 aura = vec3(1.0,0.54,0.12)*(0.52*exp(-r*r*5.8)+0.36*rays)
                  + vec3(0.15,0.016,0.028)*ring;
        gl_FragColor = vec4(clamp(aura*uFlame*(1.0-smoothstep(0.65,1.0,r)),0.0,2.2),1.0);
      }
    `,
  });
  const prowHalo = new THREE.Mesh(prowHaloGeo, prowHaloMat);
  prowHalo.raycast = () => {};
  bowLantern.add(prowHalo);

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

  // Four curved traces share a single draw. Each end follows its own collar
  // through the gallop, including the pitch of the deer's body.
  const collars = reindeerList.map(() => new THREE.Vector3());
  const links = reindeerList.map((_,i) => {
    const g = new THREE.CylinderGeometry(0.020,0.020,1,6,18,true);
    const uv = g.attributes.uv;
    for (let j=0;j<uv.count;j++) uv.setX(j,i);
    return g;
  });
  const harness = new THREE.Mesh(mergeGeometries(links,false),new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCollar: { value: collars } },
    vertexShader: `
      uniform vec3 uCollar[4];
      uniform float uTime;
      varying float vLength;
      void main(){
        int id = int(uv.x);
        bool lead = id>=2;
        vec3 a = lead ? uCollar[3-id] : vec3(0.72,1.42,0.27);
        vec3 b = uCollar[id];
        float t = uv.y;
        vec3 p = mix(a,b,t);
        float bow = 4.0*t*(1.0-t);
        p.y -= bow*((lead ? 0.12 : 0.085)+0.025*sin(5.6*uTime+uv.x));
        p.z += bow*sign(b.z)*(lead ? 0.08 : 0.32);
        p.yz += vec2(-position.x,position.z);
        vLength = p.x;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying float vLength;
      void main(){
        float light = 0.5+0.5*cos(5.1*vLength-4.4*uTime);
        vec3 col = mix(vec3(1.16,0.035,0.06),vec3(1.98,1.18,0.26),smoothstep(0.12,0.90,light));
        col += vec3(0.21,0.54,0.42)*smoothstep(0.94,1.0,light);
        gl_FragColor = vec4(clamp(col,0.0,2.2),1.0);
      }`,
  }));
  for (const g of links) g.dispose();
  harness.frustumCulled = false;
  harness.raycast = () => {};
  root.add(harness);

  // Generous invisible click hitbox spanning Santa, sleigh, gift sack & reindeer team
  const pickBox = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.4, 3.4), new THREE.MeshBasicMaterial({ visible: false }));
  pickBox.position.set(2.0, 1.25, 0);
  root.add(pickBox);

  // =========================================================================
  // 5. IRIDESCENT AURORA-GOLD STARDUST WAKE RIBBON (World-Space 3-Strand Silk Trail)
  // =========================================================================
  const RIBBONS = 3; // 0: Left runner, 1: Right runner, 2: Reindeer hoof wake
  const SEGS = 52;
  const VERTS_PER_RIB = SEGS * 2;
  const ribPos = new Float32Array(RIBBONS * VERTS_PER_RIB * 3);
  const ribUv = new Float32Array(RIBBONS * VERTS_PER_RIB * 2);
  const ribId = new Float32Array(RIBBONS * VERTS_PER_RIB);
  const ribIdx = [];
  for (let r = 0; r < RIBBONS; r++) {
    const base = r * VERTS_PER_RIB;
    for (let i = 0; i < SEGS; i++) {
      const u = i / (SEGS - 1);
      const v0 = base + i * 2;
      ribUv[v0 * 2] = u; ribUv[v0 * 2 + 1] = 0;
      ribUv[(v0 + 1) * 2] = u; ribUv[(v0 + 1) * 2 + 1] = 1;
      ribId[v0] = r; ribId[v0 + 1] = r;
      if (i < SEGS - 1) {
        ribIdx.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2);
      }
    }
  }
  const ribGeo = new THREE.BufferGeometry();
  const ribPosAttr = new THREE.BufferAttribute(ribPos, 3).setUsage(THREE.DynamicDrawUsage);
  ribGeo.setAttribute('position', ribPosAttr);
  ribGeo.setAttribute('uv', new THREE.BufferAttribute(ribUv, 2));
  ribGeo.setAttribute('aRib', new THREE.BufferAttribute(ribId, 1));
  ribGeo.setIndex(ribIdx);

  const wakeU = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uGold: { value: new THREE.Color(1.0, 0.80, 0.42) },
    uAurora: { value: new THREE.Color(0.32, 0.92, 0.88) },
  };
  const wakeMat = new THREE.ShaderMaterial({
    uniforms: wakeU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute float aRib;
      varying vec2 vUv;
      varying float vRib;
      void main() {
        vUv = uv;
        vRib = aRib;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uTime, uOpacity;
      uniform vec3 uGold, uAurora;
      varying vec2 vUv;
      varying float vRib;
      void main() {
        float u = clamp(vUv.x, 0.0, 1.0);
        float v = clamp(vUv.y, 0.0, 1.0);
        float head = smoothstep(0.0, 0.07, u);
        float tail = safePow(1.0 - u, 1.65);
        float edge = safePow(sin(v * 3.14159265), 1.4);
        float fold = sin(u*14.0-uTime*3.2+vRib*2.1);
        float spine = v-0.5-0.14*fold;
        float silk = 0.54+0.26*cos(12.0*spine)+0.20*fold;
        float thread = exp(-abs(spine)*34.0);
        float iridWave = 0.5 + 0.5 * sin(u * 10.5 - uTime * 2.8 + v * 3.2 + vRib * 1.9);
        float edgeIrid = clamp(abs(v - 0.5) * 2.0, 0.0, 1.0);
        // Champagne-gold spine with iridescent aurora-teal & pearlescent rose-gold silk fringes
        vec3 pearlescent = mix(uAurora, vec3(1.0, 0.72, 0.86), 0.35 * sin(u * 7.0 + uTime * 1.6) + 0.35);
        vec3 col = mix(uGold * 1.35, pearlescent, edgeIrid * (0.45 + 0.40 * iridWave));
        // Twinkling micro-stardust glints woven inside the ribbon
        float n = vnoise(vec2(u * 48.0 - uTime * 2.6, v * 8.0 + vRib * 5.3));
        float glint = safePow(n, 5.5) * (0.65 + 0.35 * sin(uTime * 18.0 + u * 60.0));
        col += vec3(1.4, 1.25, 0.95) * glint * 1.8;
        col += vec3(1.0,0.81,0.42)*thread + uAurora*0.65*edgeIrid;
        float ribScale = vRib > 1.5 ? 0.68 : 1.0;
        float alpha = head * tail * edge * silk * uOpacity * ribScale * 0.52;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(clamp(col * alpha,0.0,2.2), 1.0);
      }
    `,
  });
  const wakeMesh = new THREE.Mesh(ribGeo, wakeMat);
  wakeMesh.frustumCulled = false;
  wakeMesh.visible = false;
  wakeMesh.raycast = () => {};
  wakeMesh.name = 'Santa stardust wake ribbon';
  scene.add(wakeMesh);

  const trailPts = Array.from({ length: RIBBONS }, () => Array.from({ length: SEGS }, () => new THREE.Vector3()));
  let trailInit = false;
  let trailAcc = 0;
  let wakeFade = 0, dustBudget = 0;
  const anchorLocal = [
    new THREE.Vector3(-1.86, 0.10, -0.62),
    new THREE.Vector3(-1.86, 0.10, 0.62),
    new THREE.Vector3(4.35, 0.14, 0.0),
  ];
  const anchorWorld = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const ribTan = new THREE.Vector3();
  const ribSide = new THREE.Vector3();
  const ribUp = new THREE.Vector3(0, 1, 0);
  const ribAlt = new THREE.Vector3(0, 0, 1);

  // =========================================================================
  // 6. FLIGHT PATH & ANIMATION
  // =========================================================================
  let startT = -100;
  let duration = 10.0;
  let waveT = -Infinity, waveDuration = .64;
  const rnd = mulberry32(2512);
  const pos = new THREE.Vector3();
  const dir = new THREE.Vector3(-1, 0, 0);
  const releasePose = new THREE.Object3D(), releaseDir = new THREE.Vector3();
  const runnerWorldL = new THREE.Vector3();
  const runnerWorldR = new THREE.Vector3();
  const hoofWorld = new THREE.Vector3();

  function placeSleigh(k, object, tangent) {
    const x = mix(34, -34, k);
    const z = -22 + Math.sin(k * Math.PI) * 9.5;
    const y = 14.0 + Math.sin(k * Math.PI) * 4.0 + Math.sin(k * Math.PI * 2) * 0.42;
    object.position.set(x, y, z);
    const pitchCos = Math.cos(k * Math.PI);
    tangent.set(-68, Math.PI * (4 * pitchCos + 0.84 * Math.cos(k * 2 * Math.PI)), 9.5 * Math.PI * pitchCos).normalize();
    object.rotation.set(0, Math.atan2(-tangent.z, tangent.x), Math.asin(clamp(tangent.y, -0.8, 0.8)));
    object.rotateX(-0.08 * Math.sin(k * Math.PI));
    const fade = smooth(0, 0.05, k) * (1 - smooth(0.95, 1, k));
    object.scale.setScalar(Math.max(0.001, 0.88 * fade));
    return fade;
  }

  function launch(t, dur = 10.0) {
    startT = t;
    duration = dur;
    waveT = -Infinity;
    wakeFade = 0;
    dustBudget = 0;
    trailInit = false;
    trailAcc = 0;
  }
  function triggerWave(t) {
    waveT = t;
    waveDuration = clamp(startT + duration * .98 - t, 0, .64);
    return waveDuration;
  }

  function triggerDrop(t) {
    const delay = triggerWave(t);
    const flightStart = startT, flightDuration = duration;
    // Preserve the Vector3 used by click sparkles. Sample the same moving sack
    // at release even if the renderer skips the exact release frame.
    function sampleSack(time, out) {
      placeSleigh(clamp((time - flightStart) / flightDuration), releasePose, releaseDir);
      releasePose.updateMatrix();
      return out.set(-.82, 1.68, -.55).applyMatrix4(releasePose.matrix).applyMatrix4(scene.matrixWorld);
    }
    const origin = sampleSack(t, new THREE.Vector3());
    origin.delivery = { delay, sampleSack };
    return origin;
  }

  function rebuildWakeRibbon(t) {
    const halfWidths = [0.28, 0.28, 0.36];
    for (let r = 0; r < RIBBONS; r++) {
      const pts = trailPts[r];
      const base = r * VERTS_PER_RIB;
      const hwBase = halfWidths[r];
      for (let i = 0; i < SEGS; i++) {
        const u = i / (SEGS - 1);
        const curP = pts[i];
        if (i === 0) ribTan.subVectors(pts[0], pts[1]);
        else if (i === SEGS - 1) ribTan.subVectors(pts[i - 1], pts[i]);
        else ribTan.subVectors(pts[i - 1], pts[i + 1]);
        if (ribTan.lengthSq() < 1e-8) ribTan.copy(dir);
        else ribTan.normalize();
        // Gently twisted ribbon normal so the silk sheen stays luminous from both low & aerial angles
        const twist = Math.sin(u * 7.5 - t * 2.6 + r * 1.7) * 0.52 + (r === 2 ? 0.55 : 0.0);
        ribSide.crossVectors(ribTan, ribUp);
        if (ribSide.lengthSq() < 1e-5) ribSide.crossVectors(ribTan, ribAlt);
        ribSide.normalize();
        const cT = Math.cos(twist);
        const sT = Math.sin(twist);
        const sx = ribSide.x * cT;
        const sy = sT;
        const sz = ribSide.z * cT;
        const hw = hwBase * (0.45 + 0.95 * smooth(0.0, 0.25, u)) * (1.0 - 0.55 * u * u);
        const v0 = (base + i * 2) * 3;
        ribPos[v0] = curP.x - sx * hw;
        ribPos[v0 + 1] = curP.y - sy * hw;
        ribPos[v0 + 2] = curP.z - sz * hw;
        ribPos[v0 + 3] = curP.x + sx * hw;
        ribPos[v0 + 4] = curP.y + sy * hw;
        ribPos[v0 + 5] = curP.z + sz * hw;
      }
    }
    ribPosAttr.needsUpdate = true;
  }

  function update(t, dt, emitSpark, theme) {
    const k = (t - startT) / duration;
    const active = k >= 0 && k <= 1;
    root.visible = active;
    harness.material.uniforms.uTime.value = t;
    wakeU.uTime.value = t;
    if (theme?.spark) {
      wakeU.uGold.value.setRGB(
        mix(1.0, theme.spark[0], 0.65),
        mix(0.80, theme.spark[1], 0.65),
        mix(0.42, theme.spark[2], 0.65),
      );
    }
    if (!active) {
      if (wakeFade > 0.004 && trailInit) {
        wakeFade = Math.max(0, wakeFade - dt * 0.78);
        // Gentle tail drift while dissolving after sleigh exits
        for (let r = 0; r < RIBBONS; r++) {
          const pts = trailPts[r];
          for (let i = 0; i < SEGS; i++) {
            pts[i].y -= dt * 0.16;
          }
        }
        rebuildWakeRibbon(t);
        wakeU.uOpacity.value = wakeFade;
        wakeMesh.visible = true;
      } else {
        wakeMesh.visible = false;
        wakeFade = 0;
      }
      return { active: false, k: -1, pos, dir };
    }

    const scaleFade = placeSleigh(k, root, dir);
    pos.copy(root.position);
    const wave = (t - waveT) / Math.max(.001, waveDuration);
    const raised = smooth(0, .23, wave) * (1 - smooth(.9, 1.47, wave));
    const sweep = raised ? Math.sin(4 * Math.PI * wave) : 0;
    waveArm.rotation.z = mix(-.68 + .10 * Math.sin(t * 3), .39 + .52 * sweep, raised);
    waveArm.rotation.x = mix(-.32, -.12 + .15 * sweep, raised);
    santa.rotation.y = .26 * raised;
    bowLantern.rotation.z = 0.14 + Math.sin(t * 5.0) * 0.08;
    const fire = 0.94 + 0.065*Math.sin(8.6*t) + 0.035*Math.sin(17.1*t+0.8);
    prowHaloU.uFlame.value = fire;
    lanternGlow.color.setRGB(1.88*fire,0.88*fire,0.19*fire);
    flameCore.scale.y = 1.58*fire;
    bowLight.intensity = 6.2*fire;

    for (const [i,r] of reindeerList.entries()) {
      const ph = t * 9.2 + r.phase;
      r.g.position.y = r.baseY + Math.sin(ph) * 0.16;
      r.g.rotation.z = Math.cos(ph) * 0.10;
      r.headG.rotation.z = -Math.cos(ph) * 0.08;
      collars[i].set(0.46,0.85,Math.sign(r.g.position.z)*0.20)
        .applyQuaternion(r.g.quaternion).add(r.g.position);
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

    // Update continuous world-space aurora-gold stardust wake ribbons
    root.updateMatrixWorld(true);
    for (let r = 0; r < RIBBONS; r++) {
      anchorWorld[r].copy(anchorLocal[r]).applyMatrix4(root.matrixWorld);
    }
    if (!trailInit) {
      for (let r = 0; r < RIBBONS; r++) {
        for (let i = 0; i < SEGS; i++) trailPts[r][i].copy(anchorWorld[r]);
      }
      trailInit = true;
    } else {
      trailAcc += dt;
      const sampleStep = 0.028;
      let steps = 0;
      while (trailAcc >= sampleStep && steps < 4) {
        trailAcc -= sampleStep;
        steps++;
        for (let r = 0; r < RIBBONS; r++) {
          const pts = trailPts[r];
          for (let i = SEGS - 1; i > 1; i--) {
            pts[i].copy(pts[i - 1]);
            pts[i].y -= sampleStep * (0.14 + 0.08 * (i / SEGS));
          }
          // Interpolate at the exact sample time, including multiple samples on slow frames.
          pts[1].lerpVectors(anchorWorld[r], pts[0], clamp(trailAcc / Math.max(dt, 1e-6)));
        }
      }
      // Keep head pinned smoothly to exact live runner/hoof position
      for (let r = 0; r < RIBBONS; r++) trailPts[r][0].copy(anchorWorld[r]);
    }
    wakeFade = Math.max(scaleFade, wakeFade-dt*0.78);
    wakeU.uOpacity.value = wakeFade;
    wakeMesh.visible = wakeFade > 0.005;
    rebuildWakeRibbon(t);

    // Lush twin golden stardust comet sparks behind sleigh runners + subtle hoof dust
    if (emitSpark && scaleFade > 0.2) {
      dustBudget += Math.min(dt,0.1)*72;
      const showers = Math.floor(dustBudget);
      dustBudget -= showers;
      runnerWorldL.copy(anchorWorld[0]);
      runnerWorldR.copy(anchorWorld[1]);
      const spCol = wakeU.uGold.value.toArray().map(c=>Math.min(2.2,c*1.48));
      for (let i = 0; i < showers*4; i++) {
        const src = i % 2 ? runnerWorldL : runnerWorldR;
        emitSpark(
          src.x + (rnd() - 0.5) * 0.46, src.y + (rnd() - 0.5) * 0.36, src.z + (rnd() - 0.5) * 0.46,
          -dir.x * (1.8 + rnd() * 2.4) + (rnd() - 0.5) * 1.1,
          -0.20 - rnd() * 0.75,
          -dir.z * (1.8 + rnd() * 2.4) + (rnd() - 0.5) * 1.1,
          i % 4 === 0 ? [0.46, 1.48, 1.34] : spCol,
          1.7 + rnd() * 1.6,
          0.08 + rnd() * 0.12,
          2,
        );
      }
      // Subtle twinkling magic sparks kicked up under the galloping hooves
      for (let i = 0; i < showers*2; i++) {
        hoofWorld.set(3.0 + rnd() * 3.2, -0.1 + rnd() * 0.3, (rnd() - 0.5) * 1.4).applyMatrix4(root.matrixWorld);
        emitSpark(hoofWorld.x, hoofWorld.y, hoofWorld.z, -dir.x * 0.8, -0.35 - rnd() * 0.4, -dir.z * 0.8, spCol, 1.1 + rnd() * 0.9, 0.09 + rnd() * 0.08, 2);
      }
    }
    return { active: true, k, pos, dir };
  }

  const api = { root, launch, triggerWave, triggerDrop, update, pos, dir, pickables: [pickBox] };
  pickBox.userData.santa = api;
  return api;
}
