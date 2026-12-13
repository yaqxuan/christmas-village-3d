// Bundled offline textures & storybook greeting card artwork (inlined as data URLs by esbuild --loader:.jpg=dataurl).
import * as THREE from 'three';
import chaletUrl from '../assets/tex/chalet.jpg';
import clockUrl from '../assets/tex/clock.jpg';
import roseUrl from '../assets/tex/rose.jpg';
import lancetUrl from '../assets/tex/lancet.jpg';
import marketUrl from '../assets/tex/market.jpg';
import baubleUrl from '../assets/tex/bauble.jpg';
import cobbleUrl from '../assets/tex/cobble.jpg';
import card01Url from '../assets/tex/card_01.jpg';
import card02Url from '../assets/tex/card_02.jpg';
import card03Url from '../assets/tex/card_03.jpg';
import card04Url from '../assets/tex/card_04.jpg';
import card05Url from '../assets/tex/card_05.jpg';
import card06Url from '../assets/tex/card_06.jpg';

function loadTex(url, { repeat = null, srgb = true } = {}) {
  const tex = new THREE.Texture();
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  const img = new Image();
  img.onload = () => { tex.image = img; tex.needsUpdate = true; };
  img.src = url;
  return { tex, img, promise: new Promise((res) => { if (img.complete && img.naturalWidth) res(img); else img.addEventListener('load', () => res(img), { once: true }); }) };
}

export function loadAllTextures() {
  const chalet = loadTex(chaletUrl, { repeat: [1, 1] });
  const clock = loadTex(clockUrl);
  const rose = loadTex(roseUrl);
  const lancet = loadTex(lancetUrl);
  const market = loadTex(marketUrl);
  const bauble = loadTex(baubleUrl, { repeat: [2, 1] });
  const baubleBump = loadTex(baubleUrl, { repeat: [2, 1], srgb: false });
  const cobble = loadTex(cobbleUrl, { repeat: [1, 1] });
  const cards = [card01Url, card02Url, card03Url, card04Url, card05Url, card06Url].map((u) => loadTex(u));
  const ready = Promise.all([chalet, clock, rose, lancet, market, bauble, baubleBump, cobble, ...cards].map((x) => x.promise));
  return {
    chalet: chalet.tex,
    clock: clock.tex,
    rose: rose.tex,
    lancet: lancet.tex,
    market: market.tex,
    bauble: bauble.tex,
    baubleBump: baubleBump.tex,
    cobble: cobble.tex,
    cardImgs: cards.map((c) => c.img),
    ready,
  };
}
