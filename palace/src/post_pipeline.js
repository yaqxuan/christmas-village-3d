// Winter Palace post-processing pipeline:
// pmndrs/postprocessing EffectComposer + N8AOPostPass (half-res bilateral AO) +
// merged bloom and AgX grade, followed by a dedicated SMAA pass.
import * as THREE from 'three';
import {
  Effect,
  EffectComposer,
  RenderPass,
  EffectPass,
  BlendFunction,
  BloomEffect,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
  VignetteTechnique,
  HueSaturationEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { clamp, damp, mix } from './util.js';

const OUTDOOR_AO_COLOR = new THREE.Color(0x070b1a);
const INDOOR_AO_COLOR = new THREE.Color(0x1b120b);

// Blender-4 "AgX Punchy" Filmic Look (runs in sRGB inside the merged EffectPass, 0 extra passes):
// Counters base AgX's low-end shadow lift and peak compression while preserving AgX's hue-safe roll-off,
// adding subtle champagne-gold highlight warmth + midnight-sapphire outdoor / candlelit-umber indoor split-tone.
class AgXPunchyEffect extends Effect {
  constructor({ power = 1.28, gain = 1.13, interior = 0 } = {}) {
    super(
      'AgXPunchyEffect',
      /* glsl */ `
      uniform float uPower;
      uniform float uGain;
      uniform float uInterior;

      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = pow(max(inputColor.rgb, vec3(0.0)), vec3(uPower)) * uGain;
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        float hiMask = smoothstep(0.42, 0.94, l);
        float shMask = (1.0 - smoothstep(0.02, 0.34, l)) * smoothstep(0.0, 0.03, l);
        vec3 hiTint = vec3(0.009, 0.005, -0.004);
        vec3 shTint = mix(vec3(-0.005, -0.001, 0.009), vec3(0.004, 0.002, -0.003), uInterior);
        c += hiTint * hiMask + shTint * shMask;
        // Soft champagne-gold highlight shoulder above 0.90 keeps speculars jewel-bright without hard white clipping
        vec3 excess = max(c - vec3(0.90), vec3(0.0));
        c = min(c, vec3(0.90)) + excess / (vec3(1.0) + excess * 2.8);
        outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
      }
      `,
      {
        blendFunction: BlendFunction.SET,
        uniforms: new Map([
          ['uPower', new THREE.Uniform(power)],
          ['uGain', new THREE.Uniform(gain)],
          ['uInterior', new THREE.Uniform(interior)],
        ]),
      }
    );
    this.inputColorSpace = THREE.SRGBColorSpace;
  }

  get power() {
    return this.uniforms.get('uPower').value;
  }
  set power(v) {
    this.uniforms.get('uPower').value = v;
  }

  get gain() {
    return this.uniforms.get('uGain').value;
  }
  set gain(v) {
    this.uniforms.get('uGain').value = v;
  }

  get interior() {
    return this.uniforms.get('uInterior').value;
  }
  set interior(v) {
    this.uniforms.get('uInterior').value = v;
  }
}

const SMAA_PRESET_MAP = {
  LOW: SMAAPreset.LOW,
  MEDIUM: SMAAPreset.MEDIUM,
  HIGH: SMAAPreset.HIGH,
  ULTRA: SMAAPreset.ULTRA,
};

function parseSmaaOption(smaa) {
  if (smaa === false || smaa === null || smaa === '') {
    return { enabled: false, mode: false, preset: null };
  }
  if (smaa === true) {
    return { enabled: true, mode: 'MEDIUM', preset: SMAAPreset.MEDIUM };
  }
  if (typeof smaa === 'number') {
    for (const [label, val] of Object.entries(SMAA_PRESET_MAP)) {
      if (val === smaa) return { enabled: true, mode: label, preset: val };
    }
    return { enabled: false, mode: false, preset: null };
  }
  if (typeof smaa === 'string') {
    const key = smaa.trim().toUpperCase();
    if (key in SMAA_PRESET_MAP) {
      return { enabled: true, mode: key, preset: SMAA_PRESET_MAP[key] };
    }
    if (key === 'OFF' || key === 'NONE' || key === 'FALSE') {
      return { enabled: false, mode: false, preset: null };
    }
  }
  return { enabled: true, mode: 'MEDIUM', preset: SMAAPreset.MEDIUM };
}

export function createPostPipeline(
  renderer,
  scene,
  camera,
  {
    width = typeof innerWidth === 'number' ? innerWidth : 1280,
    height = typeof innerHeight === 'number' ? innerHeight : 720,
    dpr = 1,
    n8ao = true,
    smaa = 'MEDIUM',
  } = {}
) {
  let curDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const safeW = Math.max(2, Math.round(Number.isFinite(width) ? width : 1280));
  const safeH = Math.max(2, Math.round(Number.isFinite(height) ? height : 720));
  const bufW = Math.max(2, Math.round(safeW * curDpr));
  const bufH = Math.max(2, Math.round(safeH * curDpr));

  // Half-float HDR composer with multisampling=0 so stable depth blit feeds N8AOPostPass
  // cleanly while SMAAEffect handles anti-aliasing after tone mapping.
  const composer = new EffectComposer(renderer, {
    depthBuffer: true,
    stencilBuffer: false,
    multisampling: 0,
    frameBufferType: THREE.HalfFloatType,
  });

  // 1. Main HDR scene render pass (blits depth buffer for N8AO automatically)
  const renderPass = new RenderPass(scene, camera);

  // N8AO 2.1 uses depth-aware upsampling automatically at half resolution.
  // AO reach is in world units, independent of render resolution.
  const n8aoPass = new N8AOPostPass(scene, camera, bufW, bufH);
  // Keep linear HDR and disable transparency double-render (saves 2 full scene passes/frame)
  n8aoPass.autoDetectTransparency = false;
  n8aoPass.configuration.transparencyAware = false;
  n8aoPass.configuration.gammaCorrection = false;
  n8aoPass.configuration.halfRes = true;
  n8aoPass.configuration.screenSpaceRadius = false;
  n8aoPass.configuration.distanceFalloff = 0.85;
  n8aoPass.configuration.intensity = 1.55;
  n8aoPass.configuration.aoSamples = 8;
  n8aoPass.configuration.denoiseSamples = 4;
  n8aoPass.configuration.denoiseRadius = 8;
  n8aoPass.configuration.color = OUTDOOR_AO_COLOR.clone();

  // 3. Bloom samples HDR before the grade compresses highlights.
  const bloomEffect = new BloomEffect({
    blendFunction: BlendFunction.ADD,
    mipmapBlur: true,
    luminanceThreshold: 0.82,
    luminanceSmoothing: 0.22,
    intensity: 0.55,
    radius: 0.66,
  });

  // Note: ToneMappingMode.AGX invokes Three r187 AgXToneMapping(), whose uniform
  // `toneMappingExposure` is synced automatically by WebGLRenderer from renderer.toneMappingExposure.
  const toneMappingEffect = new ToneMappingEffect({
    mode: ToneMappingMode.AGX,
  });

  const hueSatEffect = new HueSaturationEffect({
    saturation: 0.09,
  });

  const agxPunchyEffect = new AgXPunchyEffect({
    power: 1.28,
    gain: 1.13,
    interior: 0,
  });

  const vignetteEffect = new VignetteEffect({
    technique: VignetteTechnique.DEFAULT,
    offset: 0.28,
    darkness: 0.38,
  });
  // The stock DEFAULT curve in postprocessing 6.39 uses descending edges.
  // Keep the same falloff with a defined smoothstep on every GPU.
  vignetteEffect.setFragmentShader(/* glsl */ `
    uniform float offset;
    uniform float darkness;
    void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
      float d = length(uv - vec2(0.5)) * (darkness + offset);
      float shade = 1.0 - smoothstep(offset * 0.799, 0.8, d);
      outputColor = vec4(inputColor.rgb * shade, inputColor.a);
    }
  `);

  const gradePass = new EffectPass(
    camera,
    bloomEffect,
    toneMappingEffect,
    hueSatEffect,
    agxPunchyEffect,
    vignetteEffect
  );
  gradePass.dithering = false;

  // 4. SMAA detects edges in its pass input. Dither only the final screen output.
  const initialSmaa = parseSmaaOption(smaa);
  let currentSmaaPreset = initialSmaa.preset ?? SMAAPreset.MEDIUM;
  let smaaMode = initialSmaa.enabled ? initialSmaa.mode : false;
  const smaaEffect = new SMAAEffect({ preset: currentSmaaPreset });
  const smaaPass = new EffectPass(camera, smaaEffect);
  smaaPass.name = 'SMAAPass';
  gradePass.name = 'GradePass';
  n8aoPass.name = 'N8AOPostPass';
  smaaPass.dithering = Boolean(initialSmaa.enabled);
  gradePass.dithering = !initialSmaa.enabled;

  composer.addPass(renderPass);
  composer.addPass(n8aoPass);
  composer.addPass(gradePass);
  composer.addPass(smaaPass);
  composer.autoRenderToScreen = false;

  let indoorMix = 0;
  let lastBurst = 0;
  let curW = safeW;
  let curH = safeH;
  const aoColorTmp = new THREE.Color();

  function applyPunchyCurve() {
    // Calibrated v8 Pass-2 AgX Punchy curve: rich velvety midnight sky & shadows outdoors (1.28 / 1.13),
    // lush low-crush candlelit contrast indoors (1.08 / 1.08).
    // When N8AO is off, add a subtle crevice-depth compensation (+0.03 power / +0.015 gain)
    // so midtones and highlights stay seamless while shadow richness matches AO-on.
    const aoComp = n8aoPass.enabled ? 0 : 1;
    agxPunchyEffect.power = mix(1.28, 1.08, indoorMix) + 0.03 * aoComp;
    agxPunchyEffect.gain = mix(1.13, 1.08, indoorMix) + 0.015 * aoComp;
    agxPunchyEffect.interior = indoorMix;
  }

  function syncPassChain() {
    const passes = composer.passes;
    let lastEnabled = null;
    for (let i = 0; i < passes.length; i++) {
      if (passes[i].enabled) lastEnabled = passes[i];
    }
    for (let i = 0; i < passes.length; i++) {
      passes[i].renderToScreen = passes[i] === lastEnabled;
    }
    // Skip full-resolution depth FBO blit when N8AO is off (SMAA COLOR mode does not sample depth).
    renderPass.needsDepthBlit = Boolean(n8aoPass.enabled);
    // Dither only the active final screen pass so fast/off-SMAA mode avoids sky banding.
    const wantGradeDither = !smaaPass.enabled;
    if (gradePass.dithering !== wantGradeDither) {
      gradePass.dithering = wantGradeDither;
    }
    const wantSmaaDither = Boolean(smaaPass.enabled);
    if (smaaPass.dithering !== wantSmaaDither) {
      smaaPass.dithering = wantSmaaDither;
    }
  }

  function setIndoorMix(k, burstAmt = 0) {
    indoorMix = clamp(k, 0, 1);
    lastBurst = Math.max(0, burstAmt || 0);

    // Dynamically shift selective additive HDR Bloom (lamps, living windows & focal star)
    const baseIntensity = mix(0.55, 0.34, indoorMix);
    const threshold = mix(0.82, 0.94, indoorMix);
    const smoothing = mix(0.22, 0.24, indoorMix);
    const radius = mix(0.66, 0.54, indoorMix);
    bloomEffect.intensity = baseIntensity + lastBurst * (1 - indoorMix);
    bloomEffect.luminanceMaterial.threshold = threshold;
    bloomEffect.luminanceMaterial.smoothing = smoothing;
    bloomEffect.mipmapBlurPass.radius = radius;

    applyPunchyCurve();

    // Clean framing vignette (slightly softer indoors so bookcases, pews & gobos stay crisp)
    vignetteEffect.darkness = mix(0.38, 0.32, indoorMix);

    // Smoothly shift N8AO crevice tint from midnight-sapphire outdoors to warm candlelit umber indoors
    aoColorTmp.lerpColors(OUTDOOR_AO_COLOR, INDOOR_AO_COLOR, indoorMix);
    n8aoPass.configuration.color.copy(aoColorTmp);
    n8aoPass.configuration.aoRadius = mix(0.82, 0.44, indoorMix);
    n8aoPass.configuration.intensity = mix(1.55, 1.42, indoorMix);
  }

  function setMode(isIndoor, burstAmt = 0, dt = 0.016) {
    const target = isIndoor ? 1 : 0;
    const nextMix = dt > 0 ? damp(indoorMix, target, 4.0, dt) : target;
    setIndoorMix(nextMix, burstAmt);
  }

  function getQuality() {
    return {
      n8ao: Boolean(n8aoPass.enabled),
      smaa: smaaPass.enabled ? smaaMode : false,
    };
  }

  function setQuality(opts = {}) {
    if (opts && opts.n8ao !== undefined) {
      const wantN8ao = Boolean(opts.n8ao);
      const wasN8ao = Boolean(n8aoPass.enabled);
      n8aoPass.enabled = wantN8ao;
      if (wantN8ao && !wasN8ao) {
        if (composer.stableDepthTexture && n8aoPass.depthTexture !== composer.stableDepthTexture) {
          n8aoPass.setDepthTexture(composer.stableDepthTexture);
        }
        if (typeof n8aoPass.firstFrame === 'function') {
          n8aoPass.firstFrame();
        }
      }
    }

    if (opts && opts.smaa !== undefined) {
      const parsed = parseSmaaOption(opts.smaa);
      if (parsed.enabled) {
        if (parsed.preset !== null && parsed.preset !== currentSmaaPreset) {
          smaaEffect.applyPreset(parsed.preset);
          currentSmaaPreset = parsed.preset;
        }
        smaaMode = parsed.mode;
        smaaPass.enabled = true;
      } else {
        smaaMode = false;
        smaaPass.enabled = false;
      }
    }

    syncPassChain();
    applyPunchyCurve();
    return getQuality();
  }

  function setN8aoEnabled(on) {
    return setQuality({ n8ao: Boolean(on) });
  }

  function setSize(w, h, nextDpr) {
    curW = Math.max(2, Math.round(Number.isFinite(w) ? w : curW));
    curH = Math.max(2, Math.round(Number.isFinite(h) ? h : curH));
    if (Number.isFinite(nextDpr) && nextDpr > 0) {
      curDpr = nextDpr;
      if (typeof renderer.getPixelRatio === 'function' && typeof renderer.setPixelRatio === 'function') {
        if (Math.abs(renderer.getPixelRatio() - curDpr) > 1e-4) {
          renderer.setPixelRatio(curDpr);
        }
      }
    } else if (typeof renderer.getPixelRatio === 'function') {
      const rDpr = renderer.getPixelRatio();
      if (Number.isFinite(rDpr) && rDpr > 0) curDpr = rDpr;
    }
    composer.setSize(curW, curH, false);
    if (composer.stableDepthTexture && n8aoPass.depthTexture !== composer.stableDepthTexture) {
      n8aoPass.setDepthTexture(composer.stableDepthTexture);
    }
    if (typeof n8aoPass.firstFrame === 'function') {
      n8aoPass.firstFrame();
    }
    syncPassChain();
  }

  function render(dt = 0.016) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0.016;
    composer.render(safeDt);
  }

  function getStats() {
    const screenPass = composer.passes.find((p) => p.renderToScreen);
    return {
      pipeline: 'pmndrs/postprocessing + N8AOPostPass',
      toneMapping: 'AgX-Punchy',
      smaa: smaaPass.enabled ? smaaMode : false,
      smaaEnabled: !!smaaPass.enabled,
      mipmapBlur: true,
      bloomBlend: 'ADD',
      n8aoEnabled: !!n8aoPass.enabled,
      n8aoHalfRes: !!n8aoPass.configuration.halfRes,
      n8aoSamples: n8aoPass.configuration.aoSamples,
      n8aoDenoiseSamples: n8aoPass.configuration.denoiseSamples,
      n8aoDenoiseRadius: n8aoPass.configuration.denoiseRadius,
      n8aoRadius: n8aoPass.configuration.aoRadius,
      n8aoIntensity: Number(n8aoPass.configuration.intensity.toFixed(3)),
      n8aoTransparencyAware: !!n8aoPass.configuration.transparencyAware,
      renderToScreenPass: screenPass ? screenPass.name : null,
      indoorMix: Number(indoorMix.toFixed(3)),
      bloomIntensity: Number(bloomEffect.intensity.toFixed(3)),
      bloomThreshold: Number(bloomEffect.luminanceMaterial.threshold.toFixed(3)),
      bloomRadius: Number(bloomEffect.mipmapBlurPass.radius.toFixed(3)),
      punchPower: Number(agxPunchyEffect.power.toFixed(3)),
      punchGain: Number(agxPunchyEffect.gain.toFixed(3)),
      saturation: Number(hueSatEffect.saturation.toFixed(3)),
      toneMappingExposure: Number((renderer.toneMappingExposure ?? 1).toFixed(3)),
      vignetteDarkness: Number(vignetteEffect.darkness.toFixed(3)),
      width: curW,
      height: curH,
      dpr: curDpr,
    };
  }

  function dispose() {
    composer.dispose();
  }

  setIndoorMix(0, 0);
  setQuality({ n8ao, smaa });

  return {
    composer,
    renderPass,
    n8aoPass,
    gradePass,
    smaaPass,
    effectPass: smaaPass,
    bloomEffect,
    smaaEffect,
    toneMappingEffect,
    hueSatEffect,
    agxPunchyEffect,
    vignetteEffect,
    render,
    setSize,
    setQuality,
    getQuality,
    setIndoorMix,
    setInteriorMix: setIndoorMix,
    setMode,
    setN8aoEnabled,
    getStats,
    dispose,
  };
}
