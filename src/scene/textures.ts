import * as THREE from 'three';
import type { BodyId } from '../data/planets';

// ---------- 3D 值噪声（在球面上采样，保证经度方向无缝） ----------
const PERM = new Uint8Array(512);
{
  let s = 1337;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}
const hash = (x: number, y: number, z: number) => PERM[(PERM[(PERM[x & 255] + y) & 255] + z) & 255] / 255;
const fade = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function noise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
  const c000 = hash(xi, yi, zi), c100 = hash(xi + 1, yi, zi);
  const c010 = hash(xi, yi + 1, zi), c110 = hash(xi + 1, yi + 1, zi);
  const c001 = hash(xi, yi, zi + 1), c101 = hash(xi + 1, yi, zi + 1);
  const c011 = hash(xi, yi + 1, zi + 1), c111 = hash(xi + 1, yi + 1, zi + 1);
  return lerp(
    lerp(lerp(c000, c100, xf), lerp(c010, c110, xf), yf),
    lerp(lerp(c001, c101, xf), lerp(c011, c111, xf), yf),
    zf,
  ) * 2 - 1; // [-1, 1]
}

function fbm(x: number, y: number, z: number, oct = 5): number {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise3(x * f, y * f, z * f);
    f *= 2.03; amp *= 0.5;
  }
  return sum;
}

type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => {
  t = Math.min(1, Math.max(0, t));
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
};
const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** 生成等距圆柱投影纹理；fn 接收单位球面坐标（y 为北极方向）与纬度 */
function equirect(w: number, h: number, fn: (x: number, y: number, z: number, lat: number, lon: number) => RGB): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  for (let j = 0; j < h; j++) {
    const lat = (0.5 - (j + 0.5) / h) * Math.PI;
    const cl = Math.cos(lat), y = Math.sin(lat);
    for (let i = 0; i < w; i++) {
      const lon = ((i + 0.5) / w) * Math.PI * 2;
      const c = fn(cl * Math.cos(lon), y, cl * Math.sin(lon), lat, lon);
      const k = (j * w + i) * 4;
      img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** 气态巨行星条纹 */
function bands(palette: string[], freq: number, warp: number, seed: number) {
  const cols = palette.map(hex);
  return (x: number, y: number, z: number): RGB => {
    const n = fbm(x * 3 + seed, y * 3, z * 3, 4);
    const t = (Math.sin((y + n * warp) * freq) * 0.5 + 0.5) * (cols.length - 1);
    const i = Math.min(cols.length - 2, Math.floor(t));
    const c = mix(cols[i], cols[i + 1], t - i);
    const fine = fbm(x * 18, y * 40, z * 18, 3) * 10;
    return [c[0] + fine, c[1] + fine, c[2] + fine];
  };
}

const cache = new Map<string, THREE.Texture>();

export function planetTexture(id: BodyId): THREE.Texture {
  const hit = cache.get(id);
  if (hit) return hit;
  let tex: THREE.Texture;
  switch (id) {
    case 'sun':
      tex = equirect(512, 256, (x, y, z) => {
        const n = fbm(x * 6, y * 6, z * 6, 5);
        const g = noise3(x * 40, y * 40, z * 40) * 0.5 + 0.5;
        return mix(hex('#ff9a2e'), hex('#fff2b0'), 0.45 + n * 0.6 + g * 0.15);
      });
      break;
    case 'mercury':
      tex = equirect(512, 256, (x, y, z) => {
        const n = fbm(x * 4, y * 4, z * 4, 6);
        const cr = Math.abs(noise3(x * 22, y * 22, z * 22));
        const base = 120 + n * 70 + (cr < 0.08 ? -35 : 0) + (cr > 0.85 ? 25 : 0);
        return [base, base * 0.97, base * 0.93];
      });
      break;
    case 'venus':
      tex = equirect(512, 256, (x, y, z) => {
        const w = fbm(x * 2, y * 2, z * 2, 4);
        const n = fbm(x * 3 + w * 2, y * 9 + w, z * 3, 5);
        return mix(hex('#b98a4e'), hex('#f3e2b4'), 0.55 + n * 0.8);
      });
      break;
    case 'earth':
      tex = equirect(1024, 512, (x, y, z, lat) => {
        const land = fbm(x * 1.7 + 3, y * 1.7, z * 1.7, 6);
        const ice = Math.abs(lat) > 1.2 + noise3(x * 6, y * 6, z * 6) * 0.1;
        let c: RGB;
        if (ice) c = [235, 240, 245];
        else if (land > 0.04) {
          const d = fbm(x * 8, y * 8, z * 8, 4);
          const dry = Math.max(0, 1 - Math.abs(Math.abs(lat) - 0.4) * 3);
          c = mix(mix(hex('#3d6b2f'), hex('#8a7a4a'), d + 0.5), hex('#c9a86a'), dry * 0.7);
        } else c = mix(hex('#0b2a5e'), hex('#1f5fa6'), 1 + land * 4);
        const cloud = fbm(x * 4 + 9, y * 6, z * 4, 5);
        return mix(c, [255, 255, 255], (cloud - 0.08) * 2.2);
      });
      break;
    case 'mars':
      tex = equirect(1024, 512, (x, y, z, lat) => {
        const n = fbm(x * 3, y * 3, z * 3, 6);
        const dark = fbm(x * 1.5 + 7, y * 1.5, z * 1.5, 4);
        let c = mix(hex('#8e3b1a'), hex('#d27a45'), 0.5 + n);
        c = mix(c, hex('#4a2316'), (dark - 0.1) * 2.5);
        if (Math.abs(lat) > 1.32 + n * 0.15) c = [238, 232, 226];
        return c;
      });
      break;
    case 'jupiter':
      tex = equirect(1024, 512, (x, y, z, lat, lon) => {
        let c = bands(['#9a6a46', '#e8d6b8', '#c79a72', '#f2e7d2', '#b07a52', '#e2c9a6'], 22, 0.06, 1)(x, y, z);
        // 大红斑：南纬约 22°
        const dl = (lat + 0.38) / 0.07, dn = (((lon - 4.0 + Math.PI) % (2 * Math.PI)) - Math.PI) / 0.16;
        const r = dl * dl + dn * dn;
        if (r < 1) c = mix(c, hex('#b4482a'), (1 - r) * 1.4);
        return c;
      });
      break;
    case 'saturn':
      tex = equirect(1024, 512, bands(['#c9ad78', '#ead9ae', '#d8bf8c', '#f1e4c0', '#c2a26c'], 16, 0.03, 5));
      break;
    case 'uranus':
      tex = equirect(512, 256, bands(['#8fd0d8', '#a6e0e4', '#9cd6dc'], 10, 0.02, 9));
      break;
    case 'neptune':
      tex = equirect(512, 256, (x, y, z, lat, lon) => {
        let c = bands(['#2c4fb8', '#4a72d8', '#3358c4', '#5a86e0'], 12, 0.05, 13)(x, y, z);
        const dl = (lat + 0.35) / 0.08, dn = (lon - 2.0) / 0.18;
        if (dl * dl + dn * dn < 1) c = mix(c, hex('#1a2c70'), 0.8);
        return c;
      });
      break;
  }
  cache.set(id, tex);
  return tex;
}

/** 土星环：u 方向为半径，带卡西尼缝；alpha 编码透明度 */
export function saturnRingTexture(): THREE.Texture {
  const w = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = 1;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, 1);
  // 半径（以赤道半径 60268 km 为单位）：C 环 1.239–1.527，B 环 1.527–1.951，卡西尼缝 1.951–2.027，A 环 2.027–2.269
  const inner = 1.239, outer = 2.269;
  for (let i = 0; i < w; i++) {
    const r = inner + (i / (w - 1)) * (outer - inner);
    const n = noise3(r * 90, 0.5, 0.5) * 0.5 + 0.5;
    let a: number, b: number;
    if (r < 1.527) { a = 0.25; b = 0.55; }
    else if (r < 1.951) { a = 0.9; b = 0.95; }
    else if (r < 2.027) { a = 0.06; b = 0.5; }
    else if (r > 2.214 && r < 2.222) { a = 0.1; b = 0.6; } // 恩克缝
    else { a = 0.65; b = 0.85; }
    a *= 0.75 + n * 0.25;
    const k = i * 4;
    img.data[k] = 220 * b + 20; img.data[k + 1] = 200 * b + 20; img.data[k + 2] = 160 * b + 20;
    img.data[k + 3] = a * 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const SATURN_RING = { inner: 1.239, outer: 2.269, equatorialKm: 60_268 };

/** 柔和径向渐变，用于辉光精灵 */
export function glowTexture(): THREE.Texture {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}
