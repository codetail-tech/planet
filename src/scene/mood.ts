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

export type MoodName = 'night' | 'mars' | 'venus' | 'mercury' | 'jupiter' | 'saturn' | 'uranus' | 'neptune';

export const MOODS: Record<MoodName, Mood> = {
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
  // 水星：水银般的银白与冷青，干净、明快、几乎没有颗粒
  mercury: {
    tint: c('#d8f0ff'), shadow: c('#14243a'), tintAmt: 0.26, contrast: 1.08, saturation: 0.82,
    vignette: 0.5, grain: 0.025, exposure: 1.05, bloom: 0.9,
    sun: c('#f4f8ff', 1.5), sunGlow: c('#9fc8e8'), sunLight: 3.6,
    nebulaA: c('#16304a'), nebulaB: c('#8aa8b8'), nebula: 0.5, stars: 0.85,
    orbit: c('#cfe0ea'), orbitOpacity: 0.12,
    motes: c('#e8f4ff'), motesAmt: 1.0,
  },
  // 木星：琥珀与金，饱满、温暖、节日的光
  jupiter: {
    tint: c('#ffcf8a'), shadow: c('#3a1a08'), tintAmt: 0.34, contrast: 1.1, saturation: 1.1,
    vignette: 0.6, grain: 0.04, exposure: 1.05, bloom: 0.95,
    sun: c('#ffe0a0', 1.5), sunGlow: c('#ffa040'), sunLight: 3.6,
    nebulaA: c('#3a1e10'), nebulaB: c('#c88a40'), nebula: 0.7, stars: 0.8,
    orbit: c('#e8b060'), orbitOpacity: 0.14,
    motes: c('#ffd08a'), motesAmt: 0.9,
  },
  // 土星：褪色的骨白与灰蓝，像一张旧照片，暗角很重
  saturn: {
    tint: c('#e8dcc0'), shadow: c('#1a1e28'), tintAmt: 0.3, contrast: 1.0, saturation: 0.55,
    vignette: 0.95, grain: 0.06, exposure: 0.95, bloom: 0.75,
    sun: c('#ffe8c8', 1.2), sunGlow: c('#a08060'), sunLight: 3.0,
    nebulaA: c('#1a1c24'), nebulaB: c('#6a6050'), nebula: 0.45, stars: 0.6,
    orbit: c('#b8a888'), orbitOpacity: 0.1,
    motes: c('#e0d4b8'), motesAmt: 0.7,
  },
  // 天王星：青绿与紫，强对比，带一点不真实的魔幻感
  uranus: {
    tint: c('#a8fff0'), shadow: c('#2a0a4a'), tintAmt: 0.3, contrast: 1.18, saturation: 1.05,
    vignette: 0.75, grain: 0.05, exposure: 0.9, bloom: 0.9,
    sun: c('#e0fff8', 1.3), sunGlow: c('#6ad0d0'), sunLight: 3.4,
    nebulaA: c('#2a0e4a'), nebulaB: c('#2a9a9a'), nebula: 0.75, stars: 0.8,
    orbit: c('#80e0d8'), orbitOpacity: 0.12,
    motes: c('#c0fff4'), motesAmt: 1.0,
  },
  // 海王星：深海般的群青，低对比、柔焦、星空最密
  neptune: {
    tint: c('#9ab8ff'), shadow: c('#060a2a'), tintAmt: 0.38, contrast: 0.9, saturation: 0.85,
    vignette: 0.8, grain: 0.03, exposure: 0.95, bloom: 1.15,
    sun: c('#d8e4ff', 1.1), sunGlow: c('#4060c0'), sunLight: 3.0,
    nebulaA: c('#0a1240'), nebulaB: c('#3a4aa0'), nebula: 0.8, stars: 1.0,
    orbit: c('#7a90e0'), orbitOpacity: 0.1,
    motes: c('#b8ccff'), motesAmt: 0.8,
  },
};

export function moodFor(id: BodyId | null): Mood {
  return (id && id in MOODS ? MOODS[id as MoodName] : MOODS.night);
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
  mercury: [
    { az: 0.9, el: 0.2, k: 9, kEnd: 5, drift: 0.05 },        // 振翅：从远处急速掠近
    { az: -0.8, el: -0.15, k: 4.5, drift: -0.06 },           // 掠过：反向绕行
    { az: 0.4, el: 0.3, k: 6, kEnd: 4.2, drift: 0.03 },      // 歌谣
    { az: 1.0, el: 0.05, k: 4, kEnd: 5.5, drift: 0.05 },     // 回旋：快速绕行
    { az: 1.3, el: 0.25, k: 5, kEnd: 18, drift: 0.03 },      // 远去：迅速拉远
  ],
  jupiter: [
    { az: 0.6, el: 0.12, k: 8, kEnd: 4.5, drift: 0.03 },     // 欢腾
    { az: -0.9, el: 0.25, k: 4.2, drift: -0.04 },            // 舞蹈
    { az: 1.1, el: -0.1, k: 3.6, kEnd: 3.2, drift: 0.035 },  // 盛会：贴近
    { az: 0.3, el: -0.22, k: 5, kEnd: 9, drift: 0.006 },     // 庄严：低角度仰望，缓缓后退
    { az: -0.5, el: 0.15, k: 4, kEnd: 3.4, drift: 0.03 },    // 归来
    { az: 2.0, el: 0.3, k: 7, drift: 0.01 },                 // 回望：逆光，静止
    { az: 0.8, el: 0.1, k: 3.6, kEnd: 2.9, drift: 0.05 },    // 尾声：冲向行星
  ],
  saturn: [
    { az: 1.3, el: 0.35, k: 14, kEnd: 9, drift: 0.005 },     // 钟摆：远景，几乎不动
    { az: 0.7, el: 0.12, k: 8, kEnd: 6, drift: 0.008 },      // 跋涉
    { az: -0.6, el: 0.05, k: 5.5, kEnd: 4.5, drift: -0.012 }, // 钟声：贴着光环平面
    { az: 1.8, el: 0.4, k: 9, drift: 0.006 },                // 平息
    { az: 0.2, el: 0.55, k: 7, kEnd: 13, drift: 0.004 },     // 安然：从上方俯视，慢慢升起
  ],
  uranus: [
    { az: 0.5, el: 0.1, k: 3.6, kEnd: 3.2, drift: 0 },       // 咒语：骤然贴近
    { az: -1.0, el: 0.3, k: 6, kEnd: 4.5, drift: -0.05 },    // 戏法
    { az: 1.0, el: -0.1, k: 4.2, drift: 0.04 },              // 游行
    { az: 2.3, el: 0.2, k: 5, kEnd: 3.8, drift: -0.03 },     // 狂欢
    { az: 0.2, el: -0.05, k: 3.2, kEnd: 2.7, drift: 0.08 },  // 失控：紧贴、急转
    { az: 2.6, el: 0.35, k: 6, kEnd: 14, drift: 0.008 },     // 消隐：逆光中远去
  ],
  neptune: [
    { az: 1.2, el: 0.2, k: 22, kEnd: 10, drift: 0.004 },     // 渺远：从极远处慢慢靠近
    { az: 0.6, el: 0.1, k: 6, kEnd: 5, drift: 0.01 },        // 冰晶
    { az: 1.9, el: -0.25, k: 5, kEnd: 4.2, drift: -0.008 },  // 深处
    { az: 1.0, el: 0.35, k: 6, kEnd: 7.5, drift: 0.006 },    // 歌声
    { az: 2.4, el: 0.15, k: 7, kEnd: 30, drift: 0.004 },     // 寂灭：退入黑暗
  ],
};
