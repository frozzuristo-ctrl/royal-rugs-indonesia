/* ==========================================================
   ROYAL RUGS — Cinematic 3D experience
   Three.js rug (procedural tufted shader, roll/unroll, shape
   morph) choreographed by GSAP ScrollTrigger + Lenis.
   ========================================================== */
import * as THREE from 'three';
import { CATALOG } from './catalog-data.js';

const { gsap, ScrollTrigger, Lenis } = window;
gsap.registerPlugin(ScrollTrigger);
THREE.ColorManagement.enabled = false;

/* ---------------------------------------------------------- */
/* Catalogue data on the homepage (real prices + tiles)        */
/* ---------------------------------------------------------- */
(() => {
  const fmt = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
  const info = CATALOG.map((c) => {
    const products = c.categories.flatMap((k) => k.products);
    const prices = products.flatMap((p) => p.sizes.map((s) => s.price)).filter((x) => typeof x === 'number');
    return { key: c.key, title: c.title, count: products.length, from: Math.min(...prices), image: products.find((p) => p.image)?.image };
  });
  const total = info.reduce((a, c) => a + c.count, 0);
  document.querySelectorAll('[data-from]').forEach((el) => { const c = info.find((i) => i.key === el.dataset.from); if (c) el.textContent = fmt.format(c.from); });
  document.querySelectorAll('[data-count-of]').forEach((el) => { const c = info.find((i) => i.key === el.dataset.countOf); if (c) el.textContent = c.count; });
  document.querySelectorAll('[data-total-pieces]').forEach((el) => (el.textContent = total));
  const grid = document.getElementById('allcollGrid');
  if (grid) {
    grid.innerHTML = info.map((c) => `
      <a class="tile" href="catalogue.html#${c.key}" data-cursor="Browse">
        <img src="${c.image}" alt="${c.title}" loading="lazy">
        <div class="tile__body"><p class="tile__count">${c.count} pieces</p><h3 class="tile__name">${c.title.replace(/ Collection$/, '')}</h3><p class="tile__from">From ${fmt.format(c.from)}</p></div>
      </a>`).join('') + `
      <a class="tile tile--all" href="catalogue.html" data-cursor="Open"><div><span>All ${total} rugs</span><h3 class="tile__name">Open the<br><em>catalogue</em></h3><span>Sizes · prices · order</span></div></a>`;
  }
})();

const params = new URLSearchParams(location.search);
const DEBUG_SCENE = params.get('scene');            // e.g. ?scene=round (for screenshots)
const isMobile = () => innerWidth < 820;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ---------------------------------------------------------- */
/* Smooth scroll                                               */
/* ---------------------------------------------------------- */
const lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
lenis.stop();

document.querySelectorAll('[data-scroll]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    if (!id || !id.startsWith('#')) return;
    e.preventDefault();
    lenis.scrollTo(id === '#top' ? 0 : id, { duration: 2.2, easing: (t) => 1 - Math.pow(1 - t, 4) });
  });
});

/* ---------------------------------------------------------- */
/* Three.js                                                    */
/* ---------------------------------------------------------- */
const canvas = document.getElementById('webgl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 0, 11);

const RUG_W = 3.0;
const RUG_L = 4.4;

const PALETTES = {
  royal:  ['#2b2420', '#4b3f34', '#d2b47a', '#efd9a6'],   // espresso + gold veins
  spring: ['#e8e6e1', '#b4b8bd', '#7c838c', '#2f5bb0'],   // ivory marble + cobalt
  autumn: ['#efe6d5', '#d6c09a', '#97856b', '#c79a45'],   // cream + champagne gold
  winter: ['#23272f', '#454c59', '#c8ccd3', '#7d98cc'],   // charcoal + silver frost
};

const NOISE = /* glsl */`
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < 5; i++){ v += a * noise(p); p = m * p; a *= 0.5; }
    return v;
  }
`;

const rugVertex = /* glsl */`
  uniform float uTime, uUnroll, uRadius, uThick, uLength, uWave;
  varying vec2 vUv;
  varying vec3 vWorld;

  void main(){
    vUv = uv;
    float s = (1.0 - uv.y) * uLength;          // distance along the rug
    float flatLen = uUnroll * uLength;
    vec3 p;
    float waveMask = 0.0;

    if (s <= flatLen) {
      p = vec3(position.x, 0.0, s);
      waveMask = smoothstep(0.0, 1.2, flatLen - s);
    } else {
      // Archimedean spiral: radius shrinks as the rug winds inward (rolled pattern-side out, underneath)
      float d = s - flatLen;
      float R = uRadius;
      float k = uThick / 6.2831853;
      float theta = (R - sqrt(max(R * R - 2.0 * k * d, 0.0))) / k;
      float r = R - k * theta;
      p = vec3(position.x, -(R - r * cos(theta)), flatLen + r * sin(theta));
    }

    // centre on the visible extent
    p.z -= (flatLen + uRadius * (1.0 - uUnroll)) * 0.5;

    // cloth breathing
    float w = sin(p.x * 1.25 + uTime * 0.9) * 0.07 + sin(p.z * 1.05 - uTime * 0.7) * 0.09 + sin((p.x + p.z) * 2.3 + uTime * 1.3) * 0.02;
    p.y += w * uWave * waveMask;

    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const rugFragment = /* glsl */`
  uniform vec3 uC1, uC2, uC3, uC4;
  uniform float uTime, uRound, uReveal, uSeed, uW, uL;
  varying vec2 vUv;
  varying vec3 vWorld;
  ${NOISE}

  void main(){
    vec2 phys = (vUv - 0.5) * vec2(uW, uL);

    // shape: rectangle <-> circle via blended distance fields
    vec2 dd = vec2(uW, uL) * 0.5 - abs(phys);
    float rectEdge = min(dd.x, dd.y);
    float circEdge = uW * 0.5 - length(phys);
    float edge = mix(rectEdge, circEdge, uRound);
    if (edge < 0.0) discard;

    // intro burn-in reveal
    float dn = fbm(phys * 1.2 + 7.0);
    float rv = uReveal * 1.35 - dn;
    if (rv < 0.0) discard;
    float burn = (1.0 - smoothstep(0.0, 0.07, rv)) * step(uReveal, 0.999);

    vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    vec3 V = normalize(cameraPosition - vWorld);
    if (dot(n, V) < 0.0) n = -n;

    vec3 albedo;
    if (gl_FrontFacing) {
      vec2 p = phys * 0.55 + uSeed;
      vec2 q = vec2(fbm(p), fbm(p + vec2(5.2, 1.3)));
      vec2 r = vec2(fbm(p + 3.0 * q + vec2(1.7, 9.2)), fbm(p + 3.0 * q + vec2(8.3, 2.8)));
      float f = fbm(p + 3.0 * r);
      albedo = mix(uC1, uC2, smoothstep(0.35, 0.85, f));
      float vein = 1.0 - abs(fbm(p * 1.8 + r * 1.5) * 2.0 - 1.0);
      albedo = mix(albedo, uC3, pow(vein, 9.0) * 0.92);
      float acc = smoothstep(0.64, 0.78, fbm(p * 2.3 + q * 2.5 + 3.1));
      albedo = mix(albedo, uC4, acc * 0.85);

      // border: outer band + fine accent line
      float band = 1.0 - smoothstep(0.065, 0.075, edge);
      float line = 1.0 - smoothstep(0.0, 0.012, abs(edge - 0.17));
      albedo = mix(albedo, uC2 * 0.8, band * 0.6);
      albedo = mix(albedo, uC4, line * 0.9);

      // tufted pile
      float pile = noise(phys * 240.0) * 0.55 + noise(phys * 80.0) * 0.45;
      float rows = 0.5 + 0.5 * sin(phys.y * 420.0);
      albedo *= 0.84 + 0.2 * pile + 0.04 * rows;
    } else {
      vec2 g = abs(fract(phys * 55.0) - 0.5);
      float grid = smoothstep(0.32, 0.5, max(g.x, g.y));
      albedo = mix(vec3(0.74, 0.67, 0.56), vec3(0.55, 0.48, 0.39), grid * 0.6 + noise(phys * 40.0) * 0.25);
    }

    // cinematic lighting: warm key, cool fill, velvet rim
    vec3 L1 = normalize(vec3(-0.45, 0.85, 0.75));
    vec3 L2 = normalize(vec3(0.8, -0.1, -0.6));
    float key = clamp((dot(n, L1) + 0.3) / 1.3, 0.0, 1.0);
    float fill = max(dot(n, L2), 0.0);
    float fres = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 2.4);

    vec3 col = albedo * (0.24 + key * vec3(1.08, 0.98, 0.86));
    col += albedo * fill * vec3(0.32, 0.38, 0.55) * 0.55;
    col += fres * mix(vec3(1.0, 0.86, 0.62), uC4, 0.35) * 0.4;

    // light pool falloff + edge thickness shading
    col *= mix(0.6, 1.0, smoothstep(5.5, 0.5, length(vWorld.xy - vec2(0.0, 0.2))));
    col *= 0.72 + 0.28 * smoothstep(0.0, 0.025, edge);

    col = mix(col, vec3(1.0, 0.7, 0.32) * 2.0, burn);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const pal = (name) => PALETTES[name].map((h) => new THREE.Color(h));
const startPal = pal('royal');

const uniforms = {
  uTime: { value: 0 },
  uUnroll: { value: 0 },
  uRadius: { value: 0.32 },
  uThick: { value: 0.035 },
  uLength: { value: RUG_L },
  uWave: { value: 1 },
  uW: { value: RUG_W },
  uL: { value: RUG_L },
  uRound: { value: 0 },
  uReveal: { value: 0 },
  uSeed: { value: 0 },
  uC1: { value: startPal[0] }, uC2: { value: startPal[1] }, uC3: { value: startPal[2] }, uC4: { value: startPal[3] },
};

const rugGeo = new THREE.PlaneGeometry(RUG_W, RUG_L, 160, 360);
const rugMat = new THREE.ShaderMaterial({ vertexShader: rugVertex, fragmentShader: rugFragment, uniforms, side: THREE.DoubleSide });
const rug = new THREE.Mesh(rugGeo, rugMat);
rug.frustumCulled = false;
const rig = new THREE.Group();
rig.add(rug);
scene.add(rig);

/* Gold dust ----------------------------------------------- */
const DUST = 900;
const dPos = new Float32Array(DUST * 3);
const dRnd = new Float32Array(DUST);
for (let i = 0; i < DUST; i++) {
  dPos[i * 3] = (Math.random() - 0.5) * 16;
  dPos[i * 3 + 1] = (Math.random() - 0.5) * 10;
  dPos[i * 3 + 2] = (Math.random() - 0.5) * 9 - 1;
  dRnd[i] = Math.random();
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
dustGeo.setAttribute('aRnd', new THREE.BufferAttribute(dRnd, 1));
const dustMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uTime: uniforms.uTime, uOpacity: { value: 0 }, uPR: { value: renderer.getPixelRatio() } },
  vertexShader: /* glsl */`
    uniform float uTime, uPR; attribute float aRnd; varying float vA;
    void main(){
      vec3 p = position;
      p.y = mod(p.y + uTime * (0.05 + aRnd * 0.12) + 5.0, 10.0) - 5.0;
      p.x += sin(uTime * 0.3 + aRnd * 30.0) * 0.25;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = (3.0 + aRnd * 7.0) * uPR * (6.0 / -mv.z);
      vA = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (0.8 + aRnd * 2.0) + aRnd * 50.0));
    }`,
  fragmentShader: /* glsl */`
    uniform float uOpacity; varying float vA;
    void main(){
      float d = length(gl_PointCoord - 0.5);
      float a = smoothstep(0.5, 0.0, d);
      gl_FragColor = vec4(vec3(1.0, 0.82, 0.52) * a * vA * uOpacity, 1.0);
    }`,
});
scene.add(new THREE.Points(dustGeo, dustMat));

/* ---------------------------------------------------------- */
/* Scene state + keyframes                                     */
/* ---------------------------------------------------------- */
const KEYS = {
  hero:    { unroll: 0.26, rx: 1.02, ry: -0.62, rz: 0.48,  x: 1.75, y: -0.15, z: 0,    round: 0, wave: 1,    spin: 0 },
  story:   { unroll: 1.0,  rx: 1.22, ry: 0.42,  rz: -0.22, x: -1.9, y: 0,     z: -1.2, round: 0, wave: 0.85, spin: 0 },
  craft:   { unroll: 1.0,  rx: 0.62, ry: -0.2,  rz: 0.62,  x: 1.85, y: -0.1,  z: -0.6, round: 0, wave: 0.4,  spin: 0 },
  coll:    { unroll: 1.0,  rx: 1.0,  ry: -0.38, rz: 0.18,  x: 1.7,  y: 0.05,  z: -0.4, round: 0, wave: 0.6,  spin: 0 },
  round:   { unroll: 1.0,  rx: 0.95, ry: 0,     rz: 0,     x: 1.85, y: 0,     z: 0,    round: 1, wave: 0.25, spin: 1 },
  gallery: { unroll: 1.0,  rx: 1.45, ry: 0.2,   rz: 0,     x: 1.6,  y: 5.5,   z: -2.5, round: 1, wave: 0.2,  spin: 1 },
};
const S = { ...KEYS.hero, unroll: 0 };   // target state (driven by scroll)
const D = { ...S };                       // displayed state (smoothed)
const extra = { scale: 1, camZ: 14 };

/* ---------------------------------------------------------- */
/* Helpers                                                     */
/* ---------------------------------------------------------- */
function splitWords(el) {
  const walk = (node) => {
    [...node.childNodes].forEach((ch) => {
      if (ch.nodeType === 3) {
        const frag = document.createDocumentFragment();
        ch.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          const w = document.createElement('span'); w.className = 'w';
          const i = document.createElement('span'); i.className = 'wi'; i.textContent = part;
          w.appendChild(i); frag.appendChild(w);
        });
        ch.replaceWith(frag);
      } else if (ch.nodeType === 1 && ch.tagName !== 'BR') walk(ch);
    });
  };
  walk(el);
  return el.querySelectorAll('.wi');
}

let palTween;
function setPalette(name, duration = 1.6) {
  const target = pal(name);
  palTween && palTween.kill();
  const tl = gsap.timeline();
  ['uC1', 'uC2', 'uC3', 'uC4'].forEach((k, i) => {
    tl.to(uniforms[k].value, { r: target[i].r, g: target[i].g, b: target[i].b, duration, ease: 'power2.inOut' }, 0);
  });
  tl.to(uniforms.uSeed, { value: '+=1.6', duration: duration * 1.2, ease: 'power2.inOut' }, 0);
  palTween = tl;
}

/* ---------------------------------------------------------- */
/* Scroll choreography                                         */
/* ---------------------------------------------------------- */
function buildScroll() {
  const mm = gsap.matchMedia();

  // Horizontal gallery (desktop) — created first so later triggers account for the pin
  mm.add('(min-width: 821px)', () => {
    const track = document.querySelector('.gallery__track');
    const dist = () => track.scrollWidth - innerWidth;
    const tween = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: '#gallery', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 1, invalidateOnRefresh: true },
    });
    document.querySelectorAll('.shot__frame img').forEach((img) => {
      gsap.fromTo(img, { xPercent: -12 }, { xPercent: 0, ease: 'none', scrollTrigger: { trigger: img.parentElement, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true } });
    });
  });

  // 3D keyframes, one segment per section
  const keyed = [...document.querySelectorAll('[data-key]')];
  keyed.forEach((sec, i) => {
    if (i === 0) return;
    const from = KEYS[keyed[i - 1].dataset.key];
    const to = KEYS[sec.dataset.key];
    gsap.fromTo(S, { ...from }, {
      ...to, ease: 'none', immediateRender: false,
      scrollTrigger: { trigger: sec, start: 'top bottom', end: 'top 20%', scrub: true },
    });
  });

  // Fade the 3D layer out once the gallery takes over
  gsap.to('#webgl', {
    opacity: 0, ease: 'none',
    scrollTrigger: { trigger: '#gallery', start: 'top 85%', end: 'top 15%', scrub: true, onUpdate: (st) => { webglVisible = st.progress < 0.999; } },
  });

  // Collections: palette + pattern morph per panel
  document.querySelectorAll('.panel').forEach((panel) => {
    ScrollTrigger.create({
      trigger: panel, start: 'top 55%', end: 'bottom 55%',
      onEnter: () => setPalette(panel.dataset.palette), onEnterBack: () => setPalette(panel.dataset.palette),
    });
    const img = panel.querySelector('.panel__media');
    gsap.fromTo(img, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'expo.out', duration: 1.6, scrollTrigger: { trigger: panel, start: 'top 45%' } });
    gsap.fromTo(img.querySelector('img'), { scale: 1.35 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: panel, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
  ScrollTrigger.create({ trigger: '#collections', start: 'top 55%', onLeaveBack: () => setPalette('royal') });

  // Round: default palette + hover-to-size
  ScrollTrigger.create({
    trigger: '#round', start: 'top 55%', end: 'bottom 40%',
    onEnter: () => setPalette('autumn'),
    onLeave: () => gsap.to(extra, { scale: 1, duration: 1 }),
    onLeaveBack: () => { gsap.to(extra, { scale: 1, duration: 1 }); setPalette('winter'); },
  });
  document.querySelectorAll('.size').forEach((li) => {
    li.addEventListener('mouseenter', () => {
      document.querySelectorAll('.size').forEach((o) => o.classList.toggle('is-active', o === li));
      gsap.to(extra, { scale: parseFloat(li.dataset.size), duration: 1.2, ease: 'expo.out' });
      setPalette(li.dataset.palette, 1.1);
    });
  });

  // Letterbox: retract after hero, return for the premiere
  const bars = document.querySelectorAll('.bar');
  gsap.fromTo(bars, { height: barH }, { height: 0, ease: 'none', immediateRender: false, scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 30%', scrub: true } });
  gsap.fromTo(bars, { height: 0 }, { height: () => (isMobile() ? '6vh' : '11vh'), ease: 'none', immediateRender: false, scrollTrigger: { trigger: '#premiere', start: 'top 70%', end: 'top top', scrub: true } });
  gsap.fromTo(bars, { height: () => (isMobile() ? '6vh' : '11vh') }, { height: 0, ease: 'none', immediateRender: false, scrollTrigger: { trigger: '#premiere', start: 'bottom 90%', end: 'bottom 30%', scrub: true } });

  // Premiere video
  const video = document.querySelector('.premiere__video');
  ScrollTrigger.create({ trigger: '#premiere', start: 'top bottom', end: 'bottom top', onToggle: (st) => (st.isActive ? video.play().catch(() => {}) : video.pause()) });
  gsap.fromTo(video, { scale: 1.3 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '#premiere', start: 'top bottom', end: 'bottom top', scrub: true } });

  // Text reveals
  document.querySelectorAll('[data-reveal]').forEach((el) => {
    gsap.from(splitWords(el), { yPercent: 115, rotate: 4, duration: 1.4, ease: 'expo.out', stagger: 0.05, scrollTrigger: { trigger: el, start: 'top 86%' } });
  });
  document.querySelectorAll('[data-scrub-words]').forEach((el) => {
    gsap.to(splitWords(el), { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 45%', scrub: true } });
  });
  document.querySelectorAll('[data-fade]').forEach((el) => {
    gsap.from(el, { y: 50, opacity: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%' } });
  });
  document.querySelectorAll('[data-count]').forEach((el) => {
    const o = { v: 0 };
    gsap.to(o, {
      v: +el.dataset.count, duration: 2.2, ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 90%' },
      onUpdate: () => (el.textContent = Math.round(o.v) + (el.dataset.suffix || '')),
    });
  });
  gsap.from('.credits__mark', { yPercent: 40, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.credits__mark', start: 'top bottom', end: 'bottom bottom', scrub: true } });

  // HUD scene names
  const scenes = [...document.querySelectorAll('[data-scene]')];
  const hudScene = document.getElementById('hudScene');
  const hudName = document.getElementById('hudName');
  scenes.forEach((sec, i) => {
    const spacer = sec.parentElement.classList.contains('pin-spacer') ? sec.parentElement : sec;
    ScrollTrigger.create({
      trigger: spacer, start: 'top 50%', end: 'bottom 50%',
      onToggle: (st) => { if (st.isActive) { hudScene.textContent = 'SC.' + String(i + 1).padStart(2, '0'); hudName.textContent = sec.dataset.scene; } },
    });
  });
}

const barH = () => (isMobile() ? '5vh' : '9vh');

/* ---------------------------------------------------------- */
/* Cursor                                                      */
/* ---------------------------------------------------------- */
const mouse = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0 };
addEventListener('pointermove', (e) => {
  document.body.classList.add('cursor-ready');
  mouse.x = e.clientX; mouse.y = e.clientY;
  mouse.nx = (e.clientX / innerWidth) * 2 - 1;
  mouse.ny = (e.clientY / innerHeight) * 2 - 1;
});

if (finePointer) {
  document.body.classList.add('has-cursor');
  const cursor = document.querySelector('.cursor');
  const dot = cursor.querySelector('.cursor__dot');
  const ring = cursor.querySelector('.cursor__ring');
  const label = cursor.querySelector('.cursor__label');
  const ringPos = { x: innerWidth / 2, y: innerHeight / 2 };
  gsap.ticker.add(() => {
    ringPos.x += (mouse.x - ringPos.x) * 0.16;
    ringPos.y += (mouse.y - ringPos.y) * 0.16;
    dot.style.transform = `translate(${mouse.x}px, ${mouse.y}px) translate(-50%, -50%)`;
    ring.style.transform = `translate(${ringPos.x}px, ${ringPos.y}px) translate(-50%, -50%)`;
  });
  document.addEventListener('pointerover', (e) => {
    const t = e.target.closest('a, button, [data-cursor]');
    cursor.classList.toggle('is-hover', !!t);
    const lab = t && t.dataset.cursor;
    cursor.classList.toggle('is-label', !!lab);
    if (lab) label.textContent = lab;
  });
}

/* ---------------------------------------------------------- */
/* Render loop                                                 */
/* ---------------------------------------------------------- */
let webglVisible = true;
const clock = new THREE.Clock();
let spin = 0;
const camTarget = new THREE.Vector3();
const timecode = document.getElementById('timecode');

gsap.ticker.add(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  uniforms.uTime.value = t;

  // timecode from scroll progress (a 2h24m "film")
  const prog = lenis.limit ? lenis.scroll / lenis.limit : 0;
  const frames = Math.floor(prog * 144 * 60 * 24 + t * 24);
  const ff = frames % 24, ss = Math.floor(frames / 24) % 60, mm = Math.floor(frames / 1440) % 60, hh = Math.floor(frames / 86400);
  timecode.textContent = [hh, mm, ss, ff].map((n) => String(n).padStart(2, '0')).join(':');

  if (!webglVisible) return;

  const k = 1 - Math.exp(-dt * 5);
  for (const key in S) D[key] += (S[key] - D[key]) * k;

  const mobile = isMobile();
  uniforms.uUnroll.value = D.unroll;
  uniforms.uRound.value = D.round;
  uniforms.uWave.value = D.wave;

  spin += dt * 0.35 * D.spin;
  rug.rotation.y = spin;
  rug.scale.setScalar(extra.scale);

  rig.position.set(
    D.x * (mobile ? 0.15 : 1),
    D.y + Math.sin(t * 0.8) * 0.06 + (mobile ? 1.95 : 0),
    D.z + (mobile ? -4.2 : 0)
  );
  rig.rotation.set(D.rx + mouse.ny * 0.05, D.ry + mouse.nx * 0.08, D.rz + Math.sin(t * 0.35) * 0.03);

  camera.position.x += (mouse.nx * 0.35 - camera.position.x) * 0.05;
  camera.position.y += (-mouse.ny * 0.25 - camera.position.y) * 0.05;
  camera.position.z = extra.camZ;
  camera.lookAt(camTarget);

  renderer.render(scene, camera);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ---------------------------------------------------------- */
/* Loader -> intro                                             */
/* ---------------------------------------------------------- */
const heroTitleWords = splitWords(document.querySelector('[data-intro-title]'));

function preload() {
  const srcs = ['assets/catalogues/spring.jpg', 'assets/catalogues/autumn.jpg', 'assets/catalogues/winter.jpg', 'assets/images/hero-1.jpg', 'assets/images/hero-2.jpg'];
  const countEl = document.getElementById('loadCount');
  const line = document.querySelector('.loader__line span');
  const prog = { v: 0 };
  let done = 0;
  const total = srcs.length + 1;
  const bump = () => {
    done++;
    gsap.to(prog, { v: done / total, duration: 0.6, ease: 'power2.out', onUpdate: () => {
      countEl.textContent = String(Math.round(prog.v * 100)).padStart(3, '0');
      line.style.transform = `scaleX(${prog.v})`;
    } });
  };
  const jobs = srcs.map((src) => new Promise((res) => { const im = new Image(); im.onload = im.onerror = () => { bump(); res(); }; im.src = src; }));
  jobs.push(document.fonts.ready.then(bump));
  const minTime = new Promise((r) => setTimeout(r, 1800));
  return Promise.all([Promise.all(jobs), minTime]).then(() => new Promise((r) => setTimeout(r, 650)));
}

function intro() {
  const tl = gsap.timeline({
    onComplete: () => {
      document.body.classList.remove('is-loading');
      lenis.start();
      buildScroll();
      ScrollTrigger.refresh();
      if (DEBUG_SCENE) jumpTo(DEBUG_SCENE);
    },
  });
  tl.to('.loader__inner', { opacity: 0, y: -20, duration: 0.8, ease: 'power2.in' })
    .set('.loader', { display: 'none' })
    .to('.bar', { height: barH(), duration: 2.0, ease: 'expo.inOut' }, '-=0.1')
    .to(uniforms.uReveal, { value: 1, duration: 2.8, ease: 'power2.inOut' }, '<0.2')
    .to(S, { unroll: KEYS.hero.unroll, duration: 3.2, ease: 'expo.inOut' }, '<0.3')
    .to(extra, { camZ: 11, duration: 3.4, ease: 'expo.inOut' }, '<')
    .to(dustMat.uniforms.uOpacity, { value: 1, duration: 3 }, '<')
    .from(heroTitleWords, { yPercent: 115, rotate: 5, duration: 1.6, ease: 'expo.out', stagger: 0.12 }, '<0.9')
    .from('[data-intro]', { y: 30, opacity: 0, duration: 1.3, ease: 'expo.out', stagger: 0.1 }, '<0.3')
    .to(['.nav', '.hud'], { opacity: 1, duration: 1.2 }, '<0.4');
  if (DEBUG_SCENE) tl.timeScale(20);
}

function jumpTo(name) {
  const el = name === 'hero' ? document.body : document.getElementById(name) || document.querySelector(`[data-key="${name}"]`);
  if (!el) return;
  const y = el.getBoundingClientRect().top + scrollY + (params.get('offset') ? +params.get('offset') : 0);
  lenis.scrollTo(y, { immediate: true });
  ScrollTrigger.update();
  for (const key in S) D[key] = S[key];
}

preload().then(intro);
