// Winter Palace adaptive quality presets, hardware sniffer & live FPS step-down governor.

export const QUALITY_STORAGE_KEY = 'xmas_quality_v20';
export const QUALITY_ORDER = Object.freeze(['fast', 'balanced', 'ultra']);

export const QUALITY_PRESETS = Object.freeze({
  fast: Object.freeze({
    id: 'fast',
    label: '流畅',
    maxDpr: 1.0,
    maxCanvasW: 1600,
    n8ao: false,
    smaa: false,
    shadowSize: 1024,
    shadowStride: 0,
    reflScale: 0.30,
    reflStride: 3,
    treeDetail: 0.48,
    snowScale: 0.50,
  }),
  balanced: Object.freeze({
    id: 'balanced',
    label: '均衡',
    maxDpr: 1.25,
    maxCanvasW: 1920,
    n8ao: false,
    smaa: 'LOW',
    shadowSize: 1536,
    shadowStride: 0,
    reflScale: 0.38,
    reflStride: 2,
    treeDetail: 0.72,
    snowScale: 0.78,
  }),
  ultra: Object.freeze({
    id: 'ultra',
    label: '极致',
    maxDpr: 1.5,
    maxCanvasW: 2560,
    n8ao: true,
    smaa: 'MEDIUM',
    shadowSize: 2048,
    shadowStride: 1,
    reflScale: 0.50,
    reflStride: 1,
    treeDetail: 1.0,
    snowScale: 1.0,
  }),
});

const SOFTWARE_GPU_RE =
  /SwiftShader|llvmpipe|Software|Basic\s+Render|Microsoft\s+Basic|Mesa\s+OffScreen|SVGA3D|VirtualBox|VMware/i;

const LOW_POWER_GPU_RE =
  /\bIntel\b.*\b(HD|UHD|Iris)\b|\b(HD|UHD)\s+Graphics\b|\bIris(?:\(R\))?(?:\s+(?:Plus|Pro|Xe))?\b|\bMali[-\s]?[GT]?\d|\bAdreno\s*(?:\(TM\)\s*)?[1-6]\d\d\b|\bPowerVR\b|\bApple\s+A1[0-4]\b/i;

const MOBILE_UA_RE = /Android|iPhone|iPad|iPod|Mobile|Tablet/i;

export function normalizeQualityTier(tier, fallback = 'balanced') {
  if (typeof tier === 'string') {
    const key = tier.trim().toLowerCase();
    if (key in QUALITY_PRESETS) return key;
  }
  return fallback;
}

export function getQualityPreset(tier) {
  return QUALITY_PRESETS[normalizeQualityTier(tier)];
}

function toSearchParams(urlParams) {
  if (!urlParams) {
    try {
      const search = globalThis.location?.search;
      return new URLSearchParams(typeof search === 'string' ? search : '');
    } catch {
      return new URLSearchParams();
    }
  }
  if (typeof urlParams.get === 'function' && typeof urlParams.has === 'function') {
    return urlParams;
  }
  if (typeof urlParams === 'string') {
    return new URLSearchParams(urlParams);
  }
  if (typeof urlParams === 'object') {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(urlParams)) {
      if (v !== undefined && v !== null) sp.set(k, String(v));
    }
    return sp;
  }
  return new URLSearchParams();
}

function hasEnabledFlag(params, key) {
  if (!params.has(key)) return false;
  const raw = String(params.get(key) ?? '').trim().toLowerCase();
  return raw !== '0' && raw !== 'false' && raw !== 'off';
}

function readGpuRendererString(renderer) {
  try {
    const gl = renderer?.getContext?.();
    if (!gl || typeof gl.getParameter !== 'function') return '';
    const ext = typeof gl.getExtension === 'function' ? gl.getExtension('WEBGL_debug_renderer_info') : null;
    const unmasked = ext && ext.UNMASKED_RENDERER_WEBGL !== undefined
      ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      : null;
    if (unmasked) return String(unmasked);
    const fallback = gl.RENDERER !== undefined ? gl.getParameter(gl.RENDERER) : '';
    return String(fallback || '');
  } catch {
    return '';
  }
}

export function inspectHardwareProfile(renderer, envOverrides = null) {
  const env = envOverrides || {};
  const gpu = typeof env.gpu === 'string' ? env.gpu : readGpuRendererString(renderer);

  let width = env.innerWidth;
  if (width === undefined) {
    try {
      width = typeof globalThis.innerWidth === 'number' ? globalThis.innerWidth : 1280;
    } catch {
      width = 1280;
    }
  }

  let coarsePointer = env.coarsePointer;
  if (coarsePointer === undefined) {
    try {
      coarsePointer = Boolean(globalThis.matchMedia?.('(pointer: coarse)')?.matches);
    } catch {
      coarsePointer = false;
    }
  }

  let userAgent = env.userAgent;
  if (userAgent === undefined) {
    try {
      userAgent = String(globalThis.navigator?.userAgent || '');
    } catch {
      userAgent = '';
    }
  }

  let hardwareConcurrency = env.hardwareConcurrency;
  if (hardwareConcurrency === undefined) {
    try {
      hardwareConcurrency = globalThis.navigator?.hardwareConcurrency;
    } catch {
      hardwareConcurrency = undefined;
    }
  }

  const isNarrowViewport = typeof width === 'number' && width > 0 && width < 820;
  const isMobile = Boolean(isNarrowViewport || coarsePointer || MOBILE_UA_RE.test(userAgent));
  const isSoftwareGpu = SOFTWARE_GPU_RE.test(gpu);
  const isLowPowerGpu = LOW_POWER_GPU_RE.test(gpu);
  const isLowCoreCount =
    typeof hardwareConcurrency === 'number' &&
    Number.isFinite(hardwareConcurrency) &&
    hardwareConcurrency > 0 &&
    hardwareConcurrency <= 2;

  return {
    gpu,
    innerWidth: width,
    coarsePointer: Boolean(coarsePointer),
    userAgent,
    hardwareConcurrency: Number.isFinite(hardwareConcurrency) ? hardwareConcurrency : null,
    isMobile,
    isSoftwareGpu,
    isLowPowerGpu,
    isLowCoreCount,
  };
}

export function detectInitialQuality(renderer, urlParams, envOverrides = null) {
  const params = toSearchParams(urlParams);

  // 1. Explicit URL ?quality=fast|balanced|ultra always wins
  const urlTier = normalizeQualityTier(params.get('quality'), null);
  if (urlTier) return urlTier;

  // 2. ?capture=1 or ?manual=1 forces ultra so cinema captures & QA suites stay lossless
  if (hasEnabledFlag(params, 'capture') || hasEnabledFlag(params, 'manual')) {
    return 'ultra';
  }

  // 3. Saved user preference in localStorage
  try {
    const storage = envOverrides?.localStorage ?? globalThis.localStorage;
    const saved = storage?.getItem?.(QUALITY_STORAGE_KEY);
    const savedTier = normalizeQualityTier(saved, null);
    if (savedTier) return savedTier;
  } catch {
    // Ignore restricted/private storage access errors
  }

  // 4. Automatic hardware sniffing
  const profile = inspectHardwareProfile(renderer, envOverrides);
  if (profile.isMobile || profile.isSoftwareGpu || profile.isLowPowerGpu || profile.isLowCoreCount) {
    return 'fast';
  }
  return 'balanced';
}

export function createPerfGovernor({
  initialTier = 'balanced',
  onStepDown = null,
  disabled = false,
  lowFpsThreshold = 38,
  sustainMs = 3500,
  cooldownMs = 8000,
  maxAutoStepDowns = 2,
  fastDprFactor = 0.85,
  maxValidDtMs = 250,
} = {}) {
  let tier = normalizeQualityTier(initialTier, 'balanced');
  let dprFactor = 1.0;
  let fastDprReduced = false;
  let emaFrameMs = null;
  let elapsedMs = 0;
  let lowStreakMs = 0;
  let lastStepDownAtMs = -Infinity;
  let autoStepDownCount = 0;
  let sampleCount = 0;
  let lastReason = null;

  function getFps() {
    if (emaFrameMs === null) return 60;
    const raw = 1000 / Math.max(1, emaFrameMs);
    return Number(raw.toFixed(1));
  }

  function getTier() {
    return tier;
  }

  function getDprFactor() {
    return dprFactor;
  }

  function setTier(nextTier) {
    const normalized = normalizeQualityTier(nextTier, null);
    if (!normalized) return tier;
    tier = normalized;
    dprFactor = 1.0;
    fastDprReduced = false;
    lowStreakMs = 0;
    return tier;
  }

  function sample(realDtMs, interactive = true) {
    if (!Number.isFinite(realDtMs) || realDtMs <= 0 || realDtMs > maxValidDtMs) {
      // Ignore background-tab stalls / invalid timestamps and clear stale low-FPS streaks
      lowStreakMs = 0;
      return { steppedDown: false, fps: getFps(), tier, dprFactor };
    }

    const clampedDt = Math.max(4, Math.min(maxValidDtMs, realDtMs));
    sampleCount += 1;
    if (emaFrameMs === null) {
      emaFrameMs = clampedDt;
    } else {
      const alpha = 1 - Math.exp(-clampedDt / 350);
      emaFrameMs += (clampedDt - emaFrameMs) * alpha;
    }
    elapsedMs += clampedDt;

    const currentFps = 1000 / Math.max(1, emaFrameMs);

    if (disabled || interactive === false || autoStepDownCount >= maxAutoStepDowns) {
      if (disabled || interactive === false) lowStreakMs = 0;
      return { steppedDown: false, fps: getFps(), tier, dprFactor };
    }

    if (currentFps < lowFpsThreshold) {
      lowStreakMs += clampedDt;
      const sinceLast = elapsedMs - lastStepDownAtMs;
      if (lowStreakMs >= sustainMs && sinceLast >= cooldownMs) {
        const prevTier = tier;
        let nextTier = null;
        let isDprFallback = false;

        if (tier === 'ultra') {
          nextTier = 'balanced';
        } else if (tier === 'balanced') {
          nextTier = 'fast';
        } else if (tier === 'fast' && !fastDprReduced) {
          nextTier = 'fast';
          dprFactor = fastDprFactor;
          fastDprReduced = true;
          isDprFallback = true;
        }

        if (nextTier !== null) {
          tier = nextTier;
          autoStepDownCount += 1;
          lastStepDownAtMs = elapsedMs;
          lowStreakMs = 0;
          const roundedFps = Math.round(currentFps);
          const nextLabel = QUALITY_PRESETS[nextTier].label;
          const reason = isDprFallback
            ? `检测到帧率偏低（约 ${roundedFps} FPS），已柔和调整渲染倍率至 ${Math.round(dprFactor * 100)}% 以保持流畅`
            : `检测到帧率偏低（约 ${roundedFps} FPS），已自动切换至「${nextLabel}」画质以保持流畅`;
          lastReason = reason;
          if (typeof onStepDown === 'function') {
            onStepDown(nextTier, reason, {
              prevTier,
              nextTier,
              fps: getFps(),
              dprFactor,
              stepDownCount: autoStepDownCount,
              isDprFallback,
            });
          }
          return {
            steppedDown: true,
            prevTier,
            nextTier,
            reason,
            fps: getFps(),
            tier,
            dprFactor,
            isDprFallback,
          };
        }
      }
    } else {
      lowStreakMs = 0;
    }

    return { steppedDown: false, fps: getFps(), tier, dprFactor };
  }

  function getDebugInfo() {
    return {
      tier,
      dprFactor,
      fps: getFps(),
      emaFrameMs: emaFrameMs === null ? null : Number(emaFrameMs.toFixed(2)),
      lowStreakMs: Math.round(lowStreakMs),
      elapsedMs: Math.round(elapsedMs),
      autoStepDownCount,
      maxAutoStepDowns,
      fastDprReduced,
      disabled: Boolean(disabled),
      lastReason,
      sampleCount,
    };
  }

  return {
    getFps,
    getTier,
    getDprFactor,
    setTier,
    sample,
    getDebugInfo,
  };
}
