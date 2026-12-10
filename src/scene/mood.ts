import * as THREE from 'three';
import type { BodyId } from '../data/planets';

/** 一个乐章的整体“气质”：调色、光线、星云、尘埃 */
export interface Mood {
  tint: THREE.Color;       // 高光色调
  shadow: THREE.Color;     // 暗部色调
  tintAmt: number;
  contrast: number;
  saturation: number;
  vignette: number;
  grain: number;
  exposure: number;
  bloom: number;
  sun: THREE.Color;        // 太阳表面颜色（>1 产生辉光）
  sunGlow: THREE.Color;
  sunLight: number;
  nebulaA: THREE.Color;
  nebulaB: THREE.Color;
  nebula: number;
  stars: number;
  orbit: THREE.Color;
  orbitOpacity: number;
  motes: THREE.Color;      // 漂浮尘埃的颜色
  motesAmt: number;
}

const c = (h: string, k = 1) => new THREE.Color(h).multiplyScalar(k);

export const MOODS: Record<'night' | 'mars' | 'venus', Mood> = {
  // 总览：午夜蓝与旧金
  night: {
    tint: c('#ffe8c4'), shadow: c('#101a3a'), tintAmt: 0.18, contrast: 1.05, saturation: 0.92,
    vignette: 0.55, grain: 0.035, exposure: 1.0, bloom: 0.85,
    sun: c('#ffd9a0', 1.6), sunGlow: c('#ffb15a'), sunLight: 3.2,
    nebulaA: c('#1b2a5e'), nebulaB: c('#8a6a4a'), nebula: 0.55, stars: 0.9,
    orbit: c('#c9a96a'), orbitOpacity: 0.16,
    motes: c('#e8d6b0'), motesAmt: 0.15,
  },
  // 火星：血红、焦黑、强对比；太阳被压暗成一团暗火
  mars: {
    tint: c('#ff6a3a'), shadow: c('#4a0c06'), tintAmt: 0.42, contrast: 1.22, saturation: 1.05,
    vignette: 0.9, grain: 0.07, exposure: 0.9, bloom: 1.0,
    sun: c('#ff7040', 1.2), sunGlow: c('#c0301a'), sunLight: 2.4,
    nebulaA: c('#3a0a08'), nebulaB: c('#7a2a10'), nebula: 0.7, stars: 0.45,
    orbit: c('#b0402a'), orbitOpacity: 0.08,
    motes: c('#ff7a3a'), motesAmt: 0.9,
  },
  // 金星：玫瑰金的柔光，低对比，像隔着一层薄雾
  venus: {
    tint: c('#ffe2b8'), shadow: c('#3a2440'), tintAmt: 0.3, contrast: 0.92, saturation: 0.9,
    vignette: 0.55, grain: 0.03, exposure: 1.0, bloom: 1.0,
    sun: c('#fff0c8', 1.3), sunGlow: c('#c8964a'), sunLight: 3.4,
    nebulaA: c('#3a2a5a'), nebulaB: c('#c89a6a'), nebula: 0.75, stars: 0.75,
    orbit: c('#e8c890'), orbitOpacity: 0.1,
    motes: c('#ffe6b0'), motesAmt: 1.0,
  },
};

export function moodFor(id: BodyId | null): Mood {
  if (id === 'mars') return MOODS.mars;
  if (id === 'venus') return MOODS.venus;
  return MOODS.night;
}

export function cloneMood(m: Mood): Mood {
  const out = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(m)) out[k] = v instanceof THREE.Color ? v.clone() : v;
  return out as unknown as Mood;
}

/** 逐项插值 */
export function lerpMood(cur: Mood, target: Mood, k: number) {
  for (const key of Object.keys(target) as (keyof Mood)[]) {
    const a = cur[key], b = target[key];
    if (a instanceof THREE.Color && b instanceof THREE.Color) a.lerp(b, k);
    else (cur as unknown as Record<string, number>)[key] = (a as number) + ((b as number) - (a as number)) * k;
  }
}

// ---------- 机位 ----------

/**
 * 相对行星的机位。az 以“行星指向太阳”的方向为 0：
 * 0 为正面受光，π 为逆光（只见一弯亮边与身后的太阳）。
 * k 为距离与行星半径之比，kEnd 表示段内缓慢推拉到的距离。
 */
export interface Shot {
  az: number;
  el: number;
  k: number;
  kEnd?: number;
  drift: number;           // 每秒绕行的弧度
}

export const BROWSE_SHOT: Shot = { az: 1.05, el: 0.16, k: 5.4, drift: 0.012 };
export const OVERVIEW_SHOT: Shot = { az: 0.5, el: 0.42, k: 1, drift: 0.004 };

/** 每个段落一组机位，顺序与段落一致（src/audio/sections.ts）。段落较长，绕行要慢 */
export const SHOTS: Partial<Record<BodyId, Shot[]>> = {
  mars: [
    { az: 1.7, el: 0.12, k: 15, kEnd: 7.5, drift: 0.012 },    // 行进：侧逆光中的暗红新月，缓缓逼近
    { az: 1.6, el: 0.22, k: 6, kEnd: 4.5, drift: -0.03 },    // 逼近
    { az: 0.5, el: -0.08, k: 4.3, kEnd: 3.8, drift: 0.03 },  // 冲突：正面强光，贴近
    { az: 2.2, el: 0.45, k: 8, kEnd: 9.5, drift: 0.008 },    // 号角：拉远，身后是暗淡的太阳
    { az: -1.3, el: 0.06, k: 7, kEnd: 3.6, drift: -0.012 },  // 再临：从远处一路推近
    { az: -0.6, el: -0.12, k: 3.8, kEnd: 3.3, drift: 0.025 }, // 顶点：低角度仰视
    { az: -0.3, el: 0.14, k: 4, kEnd: 3, drift: 0.015 },     // 毁灭
  ],
  venus: [
    { az: 1.95, el: 0.3, k: 11, kEnd: 6.5, drift: 0.01 },    // 晨光：侧逆光，晨昏线缓缓移过
    { az: 1.2, el: 0.14, k: 4.6, kEnd: 4.2, drift: 0.015 },  // 低语
    { az: 0.6, el: 0.55, k: 5.4, kEnd: 6, drift: 0.006 },    // 停驻
    { az: 1.5, el: -0.1, k: 4.4, kEnd: 3.8, drift: -0.01 },  // 涟漪
    { az: 2.2, el: 0.2, k: 6, kEnd: 15, drift: 0.01 },       // 安眠：缓缓远去
  ],
};
