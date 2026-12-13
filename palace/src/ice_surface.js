// Ground material extension. No extra geometry or transparent ice pass.
import * as THREE from 'three';
import { THEMES, DYNAMIC_CONTACT_LIMIT } from './util.js';

const sharedBurstUniforms = {
  uBurstPos: { value: new THREE.Vector3(0, 32, -30) },
  uBurstColor: { value: new THREE.Color(1, 0.45, 0.48) },
  uBurstEnergy: { value: 0 },
};

export function setFireworkFlash(pos, color, energy = 0) {
  if (pos) {
    if (Array.isArray(pos)) sharedBurstUniforms.uBurstPos.value.fromArray(pos);
    else if (typeof pos.x === 'number') sharedBurstUniforms.uBurstPos.value.set(pos.x, pos.y, pos.z);
  }
  if (color) {
    if (color.isColor) sharedBurstUniforms.uBurstColor.value.copy(color);
    else if (Array.isArray(color)) sharedBurstUniforms.uBurstColor.value.fromArray(color);
    else if (typeof color.r === 'number') sharedBurstUniforms.uBurstColor.value.setRGB(color.r, color.g, color.b);
  }
  sharedBurstUniforms.uBurstEnergy.value = Number.isFinite(energy) ? Math.max(0, Math.min(2.0, energy)) : 0;
}

export const iceSurface = {
  setFireworkFlash,
  uniforms: sharedBurstUniforms,
};

export function iceUniforms({ reflectionUniforms, contactUniforms } = {}) {
  const emptySlots = () => Array.from({ length: DYNAMIC_CONTACT_LIMIT }, () => new THREE.Vector4());
  return {
    uTime: { value: 0 },
    uIceTint: { value: new THREE.Color(...THEMES[0].iceTint) },
    uIceReflTint: { value: new THREE.Color(...THEMES[0].iceReflTint) },
    uBurstPos: sharedBurstUniforms.uBurstPos,
    uBurstColor: sharedBurstUniforms.uBurstColor,
    uBurstEnergy: sharedBurstUniforms.uBurstEnergy,
    ...(reflectionUniforms ?? {
      uReflTex: { value: null }, uReflMat: { value: new THREE.Matrix4() },
      uReflValid: { value: 0 }, uReflTexel: { value: new THREE.Vector2() },
    }),
    ...(contactUniforms ?? {
      uContactTex: { value: null }, uContactBounds: { value: new THREE.Vector4(0,0,1,1) },
      uDynCount: { value: 0 }, uDynPos: { value: emptySlots() }, uDynMeta: { value: emptySlots() },
    }),
    uHasContact: { value: !!contactUniforms },
  };
}

export const ICE_SURFACE = /* glsl */`
uniform sampler2D uReflTex, uContactTex;
uniform mat4 uReflMat;
uniform vec2 uReflTexel;
uniform float uReflValid, uTime, uBurstEnergy;
uniform vec3 uIceTint, uIceReflTint, uBurstPos, uBurstColor;
uniform bool uHasContact;
uniform vec4 uContactBounds, uDynPos[${DYNAMIC_CONTACT_LIMIT}], uDynMeta[${DYNAMIC_CONTACT_LIMIT}];
uniform int uDynCount;

float contactAO(vec2 p) {
  if (!uHasContact) return 0.0;
  vec2 uv = (p-uContactBounds.xy)/(uContactBounds.zw-uContactBounds.xy);
  float ao = 0.0;
  if (all(greaterThanEqual(uv,vec2(0.0))) && all(lessThanEqual(uv,vec2(1.0))))
    ao = texture2D(uContactTex,uv).r;
  for (int i=0; i<${DYNAMIC_CONTACT_LIMIT}; i++) {
    if (i >= uDynCount) break;
    vec4 shape = uDynPos[i], meta = uDynMeta[i];
    vec2 delta = p - shape.xy, halfSize = shape.zw;
    halfSize = max(halfSize,vec2(0.0001));
    float small = min(halfSize.x,halfSize.y);
    float reach = halfSize.x + halfSize.y + meta.w * (meta.y < 0.5 ? max(halfSize.x,halfSize.y)/small : 1.0);
    if (dot(delta,delta) > reach*reach) continue;
    float c=cos(meta.x), s=sin(meta.x);
    vec2 q = mat2(c,s,-s,c)*delta;
    float dist;
    if (meta.y < 0.5) {
      dist = (length(q/halfSize)-1.0)*small;
    } else {
      float radius = meta.y > 1.5 ? halfSize.y : small*0.22;
      vec2 d = abs(q)-halfSize+radius;
      dist = length(max(d,vec2(0.0)))+min(max(d.x,d.y),0.0)-radius;
    }
    ao = max(ao, meta.z * invSmooth(-0.5*meta.w,meta.w,dist));
  }
  return ao;
}

// World-space tracks with two blade edges and broken, feathered ends.
float bladeEdges(vec2 d, float radius, float footprint) {
  float groove = abs(abs(length(d)-radius)-0.013);
  float width = 0.004 + footprint*0.55;
  return invSmooth(0.0,width,groove)*(0.004/width);
}

float skateArc(vec2 p, vec2 center, float radius, float footprint) {
  vec2 d = p-center;
  float wear = smoothstep(0.28,0.68,vnoise(d*0.37+radius));
  return bladeEdges(d,radius,footprint)*wear;
}

vec2 bladeTangent(vec2 p, vec2 center) {
  vec2 d = p - center;
  return safeNormalize2(vec2(-d.y, d.x));
}

// Peak-normalized anisotropic GGX. The blade is smoother along the cut than across it.
float anisotropicBlade(vec3 N, vec3 V, vec3 L, vec2 tangentXZ, float footprint) {
  vec3 T = vec3(tangentXZ.x, 0.0, tangentXZ.y);
  T = safeNormalize3(T - N * dot(T, N));
  vec3 B = cross(N, T);
  vec3 H = safeNormalize3(V + L);
  float aa = clamp(footprint * 3.5, 0.0, 0.22);
  vec2 slope = vec2(dot(H, T), dot(H, B)) / (vec2(0.060, 0.285) + aa);
  float hn = max(dot(H, N), 0.0);
  float d = dot(slope, slope) + hn * hn;
  return smoothstep(0.0, 0.15, dot(N, L)) / max(d * d, 1.0);
}

vec3 reflectedIce(vec3 world, float rough, vec2 slope) {
  if (uReflValid < 0.5) return vec3(0.0);
  vec4 projected = uReflMat * vec4(world,1.0);
  if (!(projected.w > 1e-5)) return vec3(0.0);
  vec2 uv = projected.xy / projected.w;
  vec2 edge = min(uv,1.0-uv);
  if (min(edge.x,edge.y) <= 0.0) return vec3(0.0);
  float border = smoothstep(0.0,0.012,min(edge.x,edge.y));
  // Calibrate the transition to the black-gold and warm theme endpoints.
  float spreadK = mix(0.58,1.0,smoothstep(${THEMES[2].iceTint[2]},${THEMES[0].iceTint[2]},uIceTint.b));
  vec2 spread = (0.56 + 3.8*rough) * uReflTexel * spreadK;
  uv += slope * spread * vec2(0.75,1.6);
  vec2 dx = vec2(spread.x,0.0), dy = vec2(0.0,spread.y*2.05);
  vec3 radiance = texture2D(uReflTex,uv).rgb * 0.44;
  radiance += (texture2D(uReflTex,uv+dx).rgb + texture2D(uReflTex,uv-dx).rgb)*0.13;
  radiance += (texture2D(uReflTex,uv+dy).rgb + texture2D(uReflTex,uv-dy).rgb)*0.15;
  return radiance * border * uIceReflTint;
}

// Anti-aliased crystalline hairline with energy preservation across footprint scale.
float iceHairline(float dist, float w) {
  float safeW = max(w, 0.015);
  return invSmooth(0.0, safeW, abs(dist)) * (0.015 / safeW);
}

// Delicate Nordic snowflake/compass frost-inlay frozen deep under the sapphire glacier ice.
// Uses refracted parallax depth & Fresnel transmission attenuation so mirror reflections stay crisp.
vec3 glacierFiligree(vec2 p, vec3 V, float footprint, float fresnel, float fine) {
  float distFade = invSmooth(0.045, 0.28, footprint);
  if (distFade <= 0.001) return vec3(0.0);
  // Subtle optical refraction parallax (~14cm beneath the ice surface)
  vec2 refrP = p - V.xz * (0.14 / max(V.y + 0.35, 0.35));
  float pr = length(refrP);
  float pa = atan(refrP.y, refrP.x + (abs(refrP.x) + abs(refrP.y) < 1e-5 ? 1e-5 : 0.0));
  float fw = max(0.015, footprint * 1.15);

  // 12-fold primary Nordic compass symmetry & 24-fold secondary crystalline rays
  float a12 = mod(pa + 3.14159265, 0.52359878) - 0.26179939;
  float t12 = abs(a12) * pr;
  float a24 = mod(pa + 3.14159265 + 0.13089969, 0.26179939) - 0.13089969;
  float t24 = abs(a24) * pr;

  float pattern = 0.0;
  // Inner glacier ring (4.6..7.0): 12-fold snowflake rosette framing the tree sanctuary
  float innerZone = smoothstep(4.78, 5.06, pr) * invSmooth(6.62, 6.95, pr);
  if (innerZone > 0.001) {
    float inRings = iceHairline(pr - 5.85, fw * 1.15) * 0.70
                  + iceHairline(pr - 6.42, fw * 1.10) * 0.38;
    float inSpokes = iceHairline(t12, fw * 1.15) * 0.72;
    float inChev1 = iceHairline((pr - 5.44) - t12 * 1.32, fw * 1.25) * invSmooth(0.26, 0.56, t12);
    float inChev2 = iceHairline((pr - 6.12) + t12 * 1.32, fw * 1.25) * invSmooth(0.26, 0.56, t12);
    float inPetals = iceHairline(abs(pr - 5.85) - (0.34 - t24 * 0.85), fw * 1.25) * invSmooth(0.22, 0.44, t24) * 0.50;
    pattern += innerZone * clamp(inRings + inSpokes + (inChev1 + inChev2) * 0.65 + inPetals, 0.0, 1.35);
  }

  // Outer glacier ring (7.8..10.8): grand Nordic compass rings & crystalline snowflake chevrons
  float outerZone = smoothstep(7.92, 8.24, pr) * invSmooth(10.35, 10.72, pr);
  if (outerZone > 0.001) {
    float outRings = iceHairline(pr - 9.30, fw * 1.20) * 0.78
                   + (iceHairline(pr - 8.42, fw * 1.10) + iceHairline(pr - 10.18, fw * 1.10)) * 0.44;
    float outSpokes = iceHairline(t12, fw * 1.15) * 0.78;
    float subRays = iceHairline(t24, fw * 1.15) * invSmooth(0.45, 0.88, abs(pr - 9.30)) * 0.46;
    float chevDiamond = iceHairline(abs(pr - 9.30) - (0.76 - t12 * 0.74), fw * 1.30) * invSmooth(0.68, 1.08, t12);
    float chevIn = iceHairline((pr - 8.80) - t12 * 0.90, fw * 1.25) * invSmooth(0.32, 0.72, t12) * 0.62;
    float chevOut = iceHairline((pr - 9.80) + t12 * 0.90, fw * 1.25) * invSmooth(0.32, 0.72, t12) * 0.62;
    pattern += outerZone * clamp(outRings + outSpokes + subRays + chevDiamond * 0.82 + chevIn + chevOut, 0.0, 1.40);
  }

  // Natural crystallized frost break-up & faint deep ice veins
  float frostMask = smoothstep(0.22, 0.76, vnoise(refrP * 0.82) * 0.62 + vnoise(refrP * 2.35) * 0.38);
  float deepVein = invSmooth(0.0, 0.048, abs(vnoise(refrP * 0.95 + vec2(3.7, -2.1)) - 0.5)) * 0.14 * (innerZone + outerZone);
  float shimmer = 0.80 + 0.20 * sin(pa * 6.0 - uTime * 0.48 + pr * 1.35);
  float inlay = (pattern * (0.58 + 0.42 * frostMask) + deepVein) * (0.62 + 0.38 * fine) * shimmer;

  // Theme-responsive sapphire-silver / glacial-aurora / antique-gold obsidian frost tint
  float auroraK = smoothstep(-0.04, 0.16, uIceReflTint.b - uIceReflTint.r);
  float noirK = invSmooth(0.018, 0.036, uIceTint.b);
  vec3 warmFrost = vec3(0.18, 0.29, 0.48);
  vec3 auroraFrost = vec3(0.10, 0.42, 0.52);
  vec3 noirFrost = vec3(0.34, 0.25, 0.12);
  vec3 tint = mix(mix(warmFrost, auroraFrost, auroraK), noirFrost, noirK);

  // Fresnel transmission factor: peers deeper at steep angles, yields to mirror reflections at grazing angles
  float depthReveal = (1.0 - 0.72 * fresnel) * distFade;
  float gain = mix(0.072, 0.095, auroraK) * mix(1.0, 0.74, noirK);
  return tint * inlay * depthReveal * gain;
}

vec3 groundSurface(vec3 world, vec3 V, vec3 snow, vec3 pools, float r, float footprint) {
  vec2 p = world.xz;
  float ao = contactAO(p);
  float grain = vnoise(p*2.7);
  vec3 diffuse = snow * (0.92+0.16*grain);
  vec3 specular = vec3(0.0);
  float poolGain = 1.0;
  // Transient zero-light firework illumination bouncing off foreground snow & blade scratches
  vec3 burstL = vec3(0.0, 1.0, 0.0);
  float burstAtten = 0.0;
  vec3 burstSnowBounce = vec3(0.0);
  if (uBurstEnergy > 0.001) {
    vec3 bVec = uBurstPos - world;
    float bDist = max(length(bVec), 1.0);
    burstL = bVec / bDist;
    burstAtten = 1.0 / (1.0 + bDist * bDist * 0.00018);
    float bNdl = max(burstL.y, 0.0);
    float snowLift = 0.80 + 0.20 * clamp(dot(snow, vec3(6.0)), 0.0, 1.0);
    burstSnowBounce = uBurstColor * uBurstEnergy * burstAtten * (0.042 + 0.112 * bNdl) * (0.86 + 0.24 * grain) * snowLift;
    diffuse += burstSnowBounce;
  }
  // Snow island, inner ice, packed track, outer ice, fractured frost lip.
  if (r > 4.6 && r < 11.9) {
    float radial = abs(r-7.4);
    float bed = invSmooth(0.40,0.62,radial);
    if (bed > 0.0) {
      float ties = abs(fract(atan(p.y,p.x)*(104.0/6.2831853)+0.5)-0.5)*0.44707;
      float shadow = invSmooth(0.048,0.113,ties)*invSmooth(0.31,0.39,radial)*invSmooth(0.03,0.14,footprint);
      float rail = invSmooth(0.014,0.080,abs(radial-0.245));
      float packedSnow = (0.79+grain*0.16-0.24*invSmooth(0.27,0.40,radial))*(1.0-0.47*shadow-0.26*rail);
      diffuse *= packedSnow;
      poolGain = 0.72-0.36*shadow;
      if (radial <= 0.40) return clamp((diffuse + pools*poolGain) * (1.0-ao),0.0,1.95);
    }
    float fine = vnoise(p*13.2);
    float frost = 0.0;
    if (r > 10.52) {
      float drift = (vnoise(p*0.48)-0.5)*0.56;
      frost = smoothstep(10.8,11.6,r+drift);
      frost = clamp(frost + (grain*0.7+fine*0.3-0.5)*frost*(1.0-frost)*3.6,0.0,1.0);
    }
    float ice = smoothstep(4.6,4.79,r) * (1.0-bed) * (1.0-frost);
    // Preserve both grooves at crossings, but orient the highlight to the strongest cut.
    const vec2 c0 = vec2(2.6,-2.1), c1 = vec2(-4.7,3.8);
    const vec2 c2 = vec2(-1.6,-3.4), c3 = vec2(4.9,1.6);
    float a0 = skateArc(p,c0,7.2,footprint);
    float a1 = skateArc(p,c1,10.8,footprint);
    float a2 = skateArc(p,c2,6.2,footprint);
    float a3 = skateArc(p,c3,5.6,footprint);
    float cuts = a0 + a1 + a2 + a3;
    float strongest = max(max(a0,a1),max(a2,a3));
    vec2 chosenCenter = strongest == a0 ? c0 : strongest == a1 ? c1 : strongest == a2 ? c2 : c3;
    // A local feather already breaks each short track. Noise can erase it entirely.
    if (footprint < 0.065 && p.y > 3.6) {
      const vec2 cLeft = vec2(-2.8,3.0), cRight = vec2(3.6,1.1);
      float fade = invSmooth(0.018,0.065,footprint);
      float left = bladeEdges(p-cLeft,5.9,footprint)*invSmooth(0.45,1.85,length(p-vec2(-2.8,8.9)))*fade;
      float right = bladeEdges(p-cRight,4.1,footprint)*invSmooth(0.38,1.55,length(p-vec2(3.6,5.2)))*fade;
      cuts += left + right;
      if (max(left,right) > strongest) chosenCenter = left > right ? cLeft : cRight;
    }
    // Local polish variation separates slick mirror lanes from frosted satin patches.
    float polish = smoothstep(0.25, 0.75, grain * 0.72 + fine * 0.28);
    float rough = clamp(mix(0.085, 0.27, polish) + cuts * 0.52 + frost * 0.74 + ao * 0.22, 0.06, 1.0);
    vec2 slope = vec2(grain,fine)-0.5;
    vec3 N = safeNormalize3(vec3(slope.x*0.027,1.0,slope.y*0.018));
    float grazing = 1.0-clamp(dot(N,V),0.0,1.0);
    // Schlick for ice (n = 1.31). Reflection replaces transmitted light at grazing angles.
    float fresnel = 0.018+0.982*safePow(grazing,5.0);
    vec3 body = uIceTint*(0.90+grain*0.19+fine*0.08+grazing*0.17);
    if (ice > 0.001) {
      // Deep sapphire subsurface ice volume scattering separates glacial ice from dark wet stone.
      vec3 deepIce = vec3(0.008, 0.033, 0.072) * (1.0 - fresnel) * (0.4 + 0.6 * fine);
      body += deepIce;
      body += glacierFiligree(p, V, footprint, fresnel, fine);
      // Two depths of scattered blue light, broken up under the carved lips.
      float lip = min(abs(r-4.65),abs(r-10.75));
      float rim = exp(-lip*5.6) + 0.52*invSmooth(0.0,0.14+footprint,lip);
      body += vec3(0.002,0.045,0.154)*rim*(0.63+0.37*grain)*(1.0-0.58*fresnel);
      if (uBurstEnergy > 0.001) {
        body += burstSnowBounce * 0.22 * (1.0 - fresnel * 0.65);
      }
    }
    diffuse = mix(diffuse,body,ice);
    poolGain = mix(poolGain,0.15,ice);
    if (ice > 0.001) {
      vec3 reflection = reflectedIce(world,rough,slope);
      float mirror = (0.042 + 0.86*fresnel) * (1.0-0.63*rough);
      diffuse *= 1.0 - ice * uReflValid * mirror * 0.76;
      vec3 blade = vec3(0.38,0.56,0.86)*uIceReflTint;
      specular = ice * (reflection * mirror + blade*cuts*0.054);
      if (uBurstEnergy > 0.001) {
        vec3 hBurst = safeNormalize3(V + burstL);
        float iceBurstSpec = safePow(max(dot(N, hBurst), 0.0), mix(28.0, 92.0, 1.0 - rough));
        specular += ice * (1.0 - ao) * uBurstColor * uBurstEnergy * burstAtten
                  * (iceBurstSpec * (0.24 + 0.50 * fresnel) * (1.0 - 0.58 * rough) + 0.055 * fresnel);
      }
      if (cuts>0.001 && footprint<0.18) {
        vec2 bTan = bladeTangent(p, chosenCenter);
        float moonBlade = anisotropicBlade(N, V, uMoonDir, bTan, footprint);
        float warm = smoothstep(0.012,0.38,pools.r + max(0.0,reflection.r-reflection.b));
        vec3 tint = mix(vec3(0.46,0.67,1.0),vec3(1.0,0.62,0.26),warm);
        float coverage = min(1.0,2.6*cuts)*invSmooth(0.045,0.18,footprint);
        specular += ice*(1.0-ao)*coverage*tint*moonBlade*0.56;
        if (uBurstEnergy > 0.001) {
          float burstBlade = anisotropicBlade(N, V, burstL, bTan, footprint);
          specular += ice * (1.0 - ao) * coverage * uBurstColor * uBurstEnergy * burstAtten * (0.14 + burstBlade * 0.72);
        }
      }
    }
    // Delicate champagne frost-crystal shimmer along the outer ice-to-stone frost lip (+0 draw calls).
    if (frost > 0.004 && footprint < 0.24) {
      float frostBand = clamp(frost * (1.0 - frost) * 4.0, 0.0, 1.0);
      float outerLip = frost * invSmooth(11.28, 11.88, r);
      float rimMask = clamp(frostBand * 0.95 + outerLip * 0.62, 0.0, 1.0) * (1.0 - bed);
      float rimFade = invSmooth(0.045, 0.24, footprint);
      if (rimMask > 0.004 && rimFade > 0.001) {
        vec2 cCellA = floor(p * 24.0);
        float cSeedA = hash21(cCellA + vec2(17.3, -9.1));
        vec2 cOffA = vec2(0.22) + 0.56 * vec2(hash21(cCellA + 5.7), hash21(cCellA - 13.4));
        float cDistA = length(fract(p * 24.0) - cOffA);
        float cRadA = min(0.28, 0.085 + footprint * 4.8);
        float cPhaseA = 0.5 + 0.5 * cos(dot(V, vec3(11.0, 17.0, 9.0)) + cSeedA * 191.0 + uTime * (0.78 + 0.52 * fract(cSeedA * 13.7)));
        float glintA = step(0.84, cSeedA) * invSmooth(0.0, cRadA, cDistA) * safePow(cPhaseA, 5.0);

        vec2 cCellB = floor(p * 46.0);
        float cSeedB = hash21(cCellB + vec2(-23.9, 31.2));
        vec2 cOffB = vec2(0.24) + 0.52 * vec2(hash21(cCellB + 11.1), hash21(cCellB - 7.3));
        float cDistB = length(fract(p * 46.0) - cOffB);
        float cRadB = min(0.32, 0.095 + footprint * 7.5);
        float cPhaseB = 0.5 + 0.5 * cos(dot(V, vec3(15.0, 21.0, 13.0)) + cSeedB * 247.0 - uTime * (1.05 + 0.60 * fract(cSeedB * 19.3)));
        float glintB = step(0.90, cSeedB) * invSmooth(0.0, cRadB, cDistB) * safePow(cPhaseB, 6.0) * invSmooth(0.025, 0.12, footprint);

        float rimSheen = frostBand * (0.30 + 0.70 * fine) * (0.14 + 0.44 * fresnel);
        float poolWarm = smoothstep(0.015, 0.36, pools.r + pools.g * 0.4);
        vec3 icePearl = vec3(0.84, 0.91, 1.0);
        vec3 champFrost = vec3(1.0, 0.87, 0.62);
        vec3 frostCol = mix(icePearl, champFrost, 0.62 + 0.26 * poolWarm) + pools * 0.35;
        vec3 frostSpec = frostCol * (rimSheen * 0.34 + (glintA * 0.72 + glintB * 0.96) * rimMask) * rimFade;
        specular += clamp(frostSpec, vec3(0.0), vec3(0.88)) * (1.0 - ao);
      }
    }
  }
  return clamp((diffuse + pools*poolGain) * (1.0-ao) + specular,0.0,1.95);
}

float crystalDust(vec2 p, vec3 V, float footprint) {
  vec2 cell = floor(p*9.0);
  float seed = hash21(cell);
  vec2 center = vec2(0.24,0.24)+0.52*vec2(hash21(cell+7.0),hash21(cell-15.0));
  float radius = length(fract(p*9.0)-center);
  float width = min(0.23,0.073+footprint*3.0);
  float response = 0.5+0.5*cos(dot(V,vec3(13.0,19.0,8.0))+seed*217.0);
  return step(0.974,seed)*invSmooth(0.0,width,radius)*safePow(response,5.0)
       * invSmooth(0.035,0.16,footprint);
}
`;
