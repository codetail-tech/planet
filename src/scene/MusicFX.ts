import * as THREE from 'three';
import type { BodyId } from '../data/planets';
import type { Cue, Section } from '../audio/player';
import type { BodyView, SolarSystem } from './SolarSystem';
import { glowTexture } from './textures';

interface Wave { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; life: number; max: number; from: number; to: number; opacity: number; }

const SPARK_N = 500;
const MOTE_N = 700;

/** 漂浮粒子的运动方式 */
type MoteKind = 'embers' | 'dust' | 'streaks' | 'bands' | 'sand' | 'vortex' | 'snow';

/** 每个乐章的画面“性格” */
interface Style {
  pulse: number;        // 行星随起音膨胀的幅度
  glowKeep: number;     // 光晕每秒保留的比例（越大越绵长）
  haloCap: number;
  breathe: [number, number, number]; // 光晕呼吸：基值、幅度、速度
  atmo: number;         // 大气辉光对音乐的响应
  sparkFade: number;    // 星光粒子每秒衰减
  motes: MoteKind;
  moteSize: number;
}

const STYLES: Partial<Record<BodyId, Style>> = {
  mars:    { pulse: 0.035, glowKeep: 0.08, haloCap: 0.8,  breathe: [0, 0, 0],          atmo: 1,    sparkFade: 0.8,  motes: 'embers',  moteSize: 0.05 },
  venus:   { pulse: 0.015, glowKeep: 0.35, haloCap: 0.4,  breathe: [0.12, 0.06, 0.8],  atmo: 0.45, sparkFade: 0.35, motes: 'dust',    moteSize: 0.06 },
  mercury: { pulse: 0.02,  glowKeep: 0.1,  haloCap: 0.5,  breathe: [0, 0, 0],          atmo: 1,    sparkFade: 1.4,  motes: 'streaks', moteSize: 0.035 },
  jupiter: { pulse: 0.02,  glowKeep: 0.15, haloCap: 0.6,  breathe: [0.05, 0.03, 0.6],  atmo: 0.8,  sparkFade: 0.6,  motes: 'bands',   moteSize: 0.045 },
  saturn:  { pulse: 0.01,  glowKeep: 0.25, haloCap: 0.45, breathe: [0.08, 0.05, 0.5],  atmo: 0.6,  sparkFade: 0.3,  motes: 'sand',    moteSize: 0.04 },
  uranus:  { pulse: 0.03,  glowKeep: 0.1,  haloCap: 0.4,  breathe: [0.04, 0.03, 1.1],  atmo: 0.25, sparkFade: 0.7,  motes: 'vortex',  moteSize: 0.05 },
  neptune: { pulse: 0.008, glowKeep: 0.4,  haloCap: 0.45, breathe: [0.12, 0.08, 0.35], atmo: 0.6,  sparkFade: 0.2,  motes: 'snow',    moteSize: 0.04 },
};

/**
 * 把录音中的起音与响度翻译成画面。每个乐章一种语汇：
 * 火星的冲击波与余烬，金星的星光与金尘，水星的银色流光，木星的金色烟花，
 * 土星的钟声与沙漏，天王星的咒语与漩涡，海王星的冰晶与远去的光。
 */
export class MusicFX {
  private target: BodyView | null = null;
  private mode: BodyId | null = null;
  private style: Style | null = null;
  private waves: Wave[] = [];
  private sparks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private sparkLife = new Float32Array(SPARK_N);
  private sparkVel = new Float32Array(SPARK_N * 3);
  private sparkBase = new Float32Array(SPARK_N * 3);
  private sparkHead = 0;
  private motes: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private moteSeed = new Float32Array(MOTE_N * 4);
  private moteAmt = 0;
  private lastWave = -1;
  private pulse = 0;
  private glow = 0;
  private level = 0;
  private time = 0;
  private flip = false;   // 交替的两种颜色（水星的两个调性、天王星的青与紫）

  constructor(private sys: SolarSystem) {
    const tex = glowTexture();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARK_N * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPARK_N * 3), 3));
    this.sparks = new THREE.Points(g, new THREE.PointsMaterial({
      map: tex, size: 1, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.sparks.frustumCulled = false;

    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTE_N * 3), 3));
    this.motes = new THREE.Points(mg, new THREE.PointsMaterial({
      map: tex, size: 1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
    }));
    this.motes.frustumCulled = false;
    // 每颗尘埃：半径、初始角、高度、相位
    for (let i = 0; i < MOTE_N; i++) {
      this.moteSeed.set([1.4 + Math.pow(Math.random(), 0.7) * 7, Math.random() * Math.PI * 2, (Math.random() * 2 - 1), Math.random()], i * 4);
    }
  }

  attach(id: BodyId | null) {
    this.detach();
    if (!id || !STYLES[id]) return;
    this.mode = id;
    this.style = STYLES[id]!;
    this.target = this.sys.bodies.get(id)!;
    this.target.group.add(this.sparks, this.motes);
  }

  detach() {
    if (this.target) {
      this.target.group.remove(this.sparks, this.motes);
      this.target.mesh.scale.setScalar(1);
      this.target.halo.material.opacity = 0;
      if (this.target.atmo) this.target.atmo.material.uniforms.uIntensity.value = this.target.atmo.userData.base;
    }
    for (const w of this.waves) this.disposeWave(w);
    this.waves = [];
    this.sparkLife.fill(0);
    this.target = null;
    this.mode = null;
    this.style = null;
    this.pulse = this.glow = this.moteAmt = 0;
    this.sys.fxBloom = 0;
    this.sys.fxAberration = 0;
  }

  // ---------- 事件 ----------

  onCue(c: Cue, sec: Section | undefined) {
    if (!this.target) return;
    const fx = sec?.fx;
    switch (this.mode) {
      case 'mars': return this.mars(c, fx);
      case 'venus': return this.venus(c);
      case 'mercury': return this.mercury(c);
      case 'jupiter': return this.jupiter(c, fx);
      case 'saturn': return this.saturn(c, fx);
      case 'uranus': return this.uranus(c, fx);
      case 'neptune': return this.neptune(c);
    }
  }

  private flash(hex: string, k: number) {
    const c = new THREE.Color(hex).multiplyScalar(k);
    this.sys.flash.r = Math.max(this.sys.flash.r, c.r);
    this.sys.flash.g = Math.max(this.sys.flash.g, c.g);
    this.sys.flash.b = Math.max(this.sys.flash.b, c.b);
  }

  private shake(k: number) { this.sys.shake = Math.max(this.sys.shake, k); }

  /** 火星：每个起音让行星脉动；响亮处的重音放出冲击波、闪红光、震动镜头；终段重击更猛烈 */
  private mars(c: Cue, fx: Section['fx']) {
    const s = c.strength, hot = s * c.loud;
    this.pulse = Math.max(this.pulse, 0.25 + 0.45 * s * (0.4 + c.loud));
    this.glow = Math.max(this.glow, c.loud * 0.9);
    if (c.final) {
      for (let i = 0; i < 3; i++) this.wave('#ff4020', 1.1 + i * 0.3, 7 + i * 2, 3 + i, 0.9, 0, true);
      this.flash('#ff6a3a', 0.5);
      this.sys.shake = 1.6;
      this.burst(90, '#ff7040', 2.5);
      return;
    }
    if (fx === 'climax' && hot > 0.42) {
      this.wave('#ff6a3a', 1.1, 4, 1.1, 0.7, 0.35);
      this.flash('#ff4a20', 0.22);
      this.shake(1);
      this.pulse = 1;
    } else if (hot > 0.55) {
      this.wave('#ff3b1a', 1.1, 5, 1.6, 0.5 * s, 0.6);
      this.flash('#ff2a0a', 0.1 * s);
      this.shake(0.55 * s);
    } else if (s > 0.35) {
      this.wave('#ff5a2a', 1.15, 2.2, 0.9, 0.08 + 0.16 * s * c.loud, 0.22);
      this.flash('#ff3010', 0.03 * s * c.loud);
    }
    if (c.band === 2 && s > 0.5 && c.loud > 0.5) this.burst(5, '#ffb070', 0.5);
  }

  /** 金星：起音洒出星光，响度让光晕缓慢呼吸，较突出的乐句起点放出一圈柔和的光 */
  private venus(c: Cue) {
    const s = c.strength;
    const bright = c.band >= 1;
    this.burst(bright && s > 0.4 ? 3 : 1, bright ? '#fff4d8' : '#ffd890', 0.3 + s * 0.3);
    this.glow = Math.max(this.glow, 0.5 + c.loud * 0.9);
    if (s > 0.7 && c.loud > 0.35) {
      this.wave('#ffe6b0', 1.1, 2.0, 4, 0.05, 3);
      this.flash('#ffe0a8', 0.025);
    }
  }

  /** 水星：每个起音甩出一道银光，两种颜色交替，像两个调性来回切换 */
  private mercury(c: Cue) {
    const s = c.strength;
    if (s > 0.3) this.flip = !this.flip;
    const col = this.flip ? '#d8f4ff' : '#ffe6b0';
    this.burst(s > 0.5 ? 3 : 1, col, 1.1 + s * 0.8);
    this.pulse = Math.max(this.pulse, 0.3 * s);
    this.glow = Math.max(this.glow, c.loud * 0.7);
    if (c.peak) {
      this.wave('#e8f8ff', 1.1, 5, 1.4, 0.5, 0, true);
      this.burst(50, '#f0faff', 2.2);
      this.flash('#d8f0ff', 0.15);
      return;
    }
    if (s > 0.55) {
      this.wave(col, 1.1, 2.6, 0.7, 0.18 * s, 0.18);
      this.flash(col, 0.02 * s);
    }
  }

  /** 木星：响亮的重音放出金色烟花；庄严的段落改为宽广、缓慢的光环 */
  private jupiter(c: Cue, fx: Section['fx']) {
    const s = c.strength, hot = s * c.loud;
    this.glow = Math.max(this.glow, 0.4 + c.loud * 0.8);
    if (fx === 'calm') {
      this.burst(2, '#ffe8c0', 0.25);
      if (s > 0.6) this.wave('#ffe0a0', 1.1, 3.2, 4, 0.08, 2.5);
      return;
    }
    this.pulse = Math.max(this.pulse, 0.35 * s);
    if (c.peak) {
      for (let i = 0; i < 3; i++) this.wave(i % 2 ? '#ffd27a' : '#ff9a4a', 1.1 + i * 0.25, 6 + i * 1.5, 2 + i * 0.6, 0.7, 0, true);
      this.burst(120, '#ffd890', 2.4);
      this.flash('#ffb040', 0.3);
      this.shake(0.8);
      return;
    }
    if (hot > 0.5) {
      const palette = ['#ffd27a', '#ff9a4a', '#fff0c0'];
      this.burst(Math.round(18 + 20 * hot), palette[Math.floor(Math.random() * 3)], 1.4);
      this.wave('#ffb050', 1.1, 4, 1.4, 0.35 * s, 0.4);
      this.flash('#ffb040', 0.06 * s);
      this.shake(0.25 * s);
    } else if (s > 0.35) {
      this.burst(3, '#ffd890', 0.6);
    }
  }

  /** 土星：像钟摆一样的微光；高潮中每一记钟声荡开一圈青铜色的波；结尾的光转暖 */
  private saturn(c: Cue, fx: Section['fx']) {
    const s = c.strength, hot = s * c.loud;
    if (s > 0.3) this.burst(1, '#e8dcc0', 0.15);
    this.glow = Math.max(this.glow, (fx === 'calm' ? 0.7 : 0.3) + c.loud * 0.6);
    if (c.peak) {
      for (let i = 0; i < 3; i++) this.wave('#d8b070', 1.1 + i * 0.2, 6 + i, 4 + i, 0.55, 0, true);
      this.flash('#c8a060', 0.2);
      this.shake(0.5);
      return;
    }
    if (fx === 'climax' && hot > 0.45) {
      this.wave('#d8b070', 1.1, 5, 3.5, 0.4 * s, 0.9);
      this.flash('#c8a060', 0.06);
      this.shake(0.3 * s);
    } else if (fx === 'calm' && s > 0.6) {
      this.wave('#f0e0c0', 1.1, 2.8, 5, 0.06, 4);
    }
  }

  /** 天王星：重音念出一道咒语——青与紫交替的爆裂、色差；全曲最强处是一场魔法爆炸 */
  private uranus(c: Cue, fx: Section['fx']) {
    const s = c.strength, hot = s * c.loud;
    if (s > 0.3) this.flip = !this.flip;
    const col = this.flip ? '#7ff6e8' : '#b98aff';
    if (fx === 'calm') {
      if (s > 0.4) this.burst(1, col, 0.3);
      this.glow = Math.max(this.glow, c.loud * 0.5);
      return;
    }
    this.pulse = Math.max(this.pulse, 0.4 * s);
    this.glow = Math.max(this.glow, c.loud * 0.9);
    if (c.peak) {
      for (let i = 0; i < 3; i++) this.wave(i % 2 ? '#b98aff' : '#7ff6e8', 1.1 + i * 0.25, 4.5 + i * 1.2, 2 + i * 0.6, 0.55, 0, true);
      this.burst(70, '#7ff6e8', 2.8);
      this.burst(70, '#b98aff', 2.2);
      this.flash('#9a6aff', 0.4);
      this.shake(1.4);
      this.sys.fxAberration = 0.012;
      return;
    }
    if (hot > 0.5) {
      this.burst(25, col, 1.8);
      this.wave(col, 1.1, 4.5, 1.2, 0.45 * s, 0.35);
      this.flash(col, 0.08 * s);
      this.shake((fx === 'climax' ? 0.8 : 0.4) * s);
      this.sys.fxAberration = Math.max(this.sys.fxAberration, 0.006 * s);
    } else if (s > 0.3) {
      this.burst(2, col, 0.7);
    }
  }

  /** 海王星：极轻的冰晶，偶尔一圈几乎看不见的光；结尾由画面整体渐暗完成 */
  private neptune(c: Cue) {
    const s = c.strength;
    if (s > 0.25) this.burst(1, '#cfe0ff', 0.12);
    this.glow = Math.max(this.glow, 0.4 + c.loud * 0.6);
    if (s > 0.75 && c.loud > 0.5) this.wave('#a8c0ff', 1.1, 2.4, 5, 0.04, 5);
  }

  // ---------- 效果原件 ----------

  /** gap：距上一圈冲击波的最短间隔（秒），避免密集的起音叠成一片 */
  private wave(color: string, from: number, to: number, life: number, opacity: number, gap = 0.04, force = false) {
    if (!this.target) return;
    if (!force && this.time - this.lastWave < gap) return;
    this.lastWave = this.time;
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1, 128),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.target.group.add(mesh);
    this.waves.push({ mesh, life: 0, max: life, from, to, opacity });
  }

  private disposeWave(w: Wave) {
    w.mesh.parent?.remove(w.mesh);
    w.mesh.geometry.dispose();
    w.mesh.material.dispose();
  }

  private burst(count: number, color: string, speed: number) {
    const pos = this.sparks.geometry.attributes.position as THREE.BufferAttribute;
    const c = new THREE.Color(color).multiplyScalar(1.6);
    for (let k = 0; k < count; k++) {
      const i = this.sparkHead = (this.sparkHead + 1) % SPARK_N;
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const dir = new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th));
      const r = 1.15 + Math.random() * 0.6;
      pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);
      const sp = speed * (0.4 + Math.random() * 0.6);
      this.sparkVel.set([dir.x * sp, dir.y * sp, dir.z * sp], i * 3);
      this.sparkLife[i] = 1;
      this.sparkBase.set([c.r, c.g, c.b], i * 3);
    }
  }

  // ---------- 每帧 ----------

  update(dt: number, audioLevel: number, playing: boolean) {
    this.time += dt;
    const t = this.target, st = this.style;
    if (!t || !st) return;
    this.level += ((playing ? audioLevel : 0) - this.level) * Math.min(1, dt * 8);
    const R = t.radius;
    const mood = this.sys.currentMood;

    this.pulse *= Math.pow(0.002, dt);
    t.mesh.scale.setScalar(1 + this.pulse * st.pulse);

    this.glow *= Math.pow(st.glowKeep, dt);
    const [b0, b1, bs] = st.breathe;
    const breathe = b0 + Math.sin(this.time * bs) * b1;
    t.halo.material.opacity = Math.min(st.haloCap, breathe + this.glow * 0.25 + this.level * 0.6);
    t.halo.scale.setScalar(R * (3.2 + this.level * 1.5));
    if (t.atmo) {
      const base = t.atmo.userData.base as number;
      t.atmo.material.uniforms.uIntensity.value = base + (this.glow * 0.8 + this.level * 1.4) * st.atmo;
    }
    this.sys.fxBloom = this.level * 0.35;

    // 冲击波：朝向镜头扩散
    this.waves = this.waves.filter((w) => {
      w.life += dt;
      const k = w.life / w.max;
      if (k >= 1) { this.disposeWave(w); return false; }
      const e = 1 - Math.pow(1 - k, 3);
      w.mesh.scale.setScalar(R * THREE.MathUtils.lerp(w.from, w.to, e));
      w.mesh.lookAt(this.sys.camera.position);
      w.mesh.material.opacity = w.opacity * (1 - k);
      return true;
    });

    // 星光粒子
    const pos = this.sparks.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.sparks.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < SPARK_N; i++) {
      if (this.sparkLife[i] <= 0) { col.setXYZ(i, 0, 0, 0); continue; }
      this.sparkLife[i] -= dt * st.sparkFade;
      const l = Math.max(0, this.sparkLife[i]);
      pos.setXYZ(i, pos.getX(i) + this.sparkVel[i * 3] * dt, pos.getY(i) + this.sparkVel[i * 3 + 1] * dt, pos.getZ(i) + this.sparkVel[i * 3 + 2] * dt);
      const tw = l * (0.7 + 0.3 * Math.sin(this.time * 12 + i));
      col.setXYZ(i, this.sparkBase[i * 3] * tw, this.sparkBase[i * 3 + 1] * tw, this.sparkBase[i * 3 + 2] * tw);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.sparks.scale.setScalar(R);
    this.sparks.material.size = R * 0.14;

    // 漂浮粒子
    this.moteAmt += ((playing ? mood.motesAmt : mood.motesAmt * 0.3) - this.moteAmt) * Math.min(1, dt * 0.6);
    const mp = this.motes.geometry.attributes.position as THREE.BufferAttribute;
    const T = this.time;
    const tilt = THREE.MathUtils.degToRad(t.data.axialTilt);
    const ct = Math.cos(tilt), stl = Math.sin(tilt);
    for (let i = 0; i < MOTE_N; i++) {
      const r = this.moteSeed[i * 4], a0 = this.moteSeed[i * 4 + 1], h0 = this.moteSeed[i * 4 + 2], ph = this.moteSeed[i * 4 + 3];
      let x = 0, y = 0, z = 0;
      switch (st.motes) {
        case 'embers': {        // 火星：缓缓上升的余烬
          const a = a0 + T * 0.02 / Math.sqrt(r);
          x = Math.cos(a) * r; z = Math.sin(a) * r;
          y = (((ph + T * 0.035 * (0.5 + ph)) % 1) * 2 - 1) * 4;
          break;
        }
        case 'dust': {          // 金星：盘旋的金尘
          const a = a0 + T * 0.05 / Math.sqrt(r);
          x = Math.cos(a) * r; z = Math.sin(a) * r;
          y = h0 * 2.5 + Math.sin(T * 0.3 + ph * 6.28) * 0.3;
          break;
        }
        case 'streaks': {       // 水星：贴着行星飞快环绕的银色流光，各在一个倾斜的轨道面上
          const rr = 1.3 + (r - 1.4) * 0.3;
          const a = a0 + T * (0.9 + ph * 0.8) / Math.sqrt(rr) * (h0 > 0 ? 1 : -1);
          const inc = h0 * 0.7;
          const lx = Math.cos(a) * rr, lz = Math.sin(a) * rr;
          x = lx; y = lz * Math.sin(inc); z = lz * Math.cos(inc);
          break;
        }
        case 'bands': {         // 木星：一圈圈反向流动的云带
          const band = Math.round(h0 * 3);
          const rr = 1.6 + (r - 1.4) * 0.75;
          const a = a0 + T * 0.12 / Math.sqrt(rr) * (band % 2 === 0 ? 1 : -1);
          x = Math.cos(a) * rr; z = Math.sin(a) * rr;
          y = band * 0.45 + Math.sin(T * 0.5 + ph * 6.28) * 0.05;
          break;
        }
        case 'sand': {          // 土星：沙漏里慢慢落下的细沙
          const a = a0 + T * 0.008;
          x = Math.cos(a) * r; z = Math.sin(a) * r;
          y = 4 - ((ph + T * 0.02 * (0.5 + ph)) % 1) * 8;
          break;
        }
        case 'vortex': {        // 天王星：绕着躺倒的自转轴旋转的漩涡
          const rr = 1.5 + (r - 1.4) * 0.5 + Math.sin(T * 0.7 + ph * 6.28) * 0.3;
          const a = a0 + T * 0.25 / Math.sqrt(rr);
          const lx = Math.cos(a) * rr, ly = h0 * 0.35, lz = Math.sin(a) * rr;
          x = lx * ct - ly * stl; y = lx * stl + ly * ct; z = lz;
          break;
        }
        case 'snow': {          // 海王星：几乎静止、缓缓浮动的冰晶
          const a = a0 + T * 0.006;
          x = Math.cos(a) * r * 1.3; z = Math.sin(a) * r * 1.3;
          y = h0 * 3.5 + Math.sin(T * 0.15 + ph * 6.28) * 0.4;
          break;
        }
      }
      mp.setXYZ(i, x, y, z);
    }
    mp.needsUpdate = true;
    this.motes.scale.setScalar(R);
    this.motes.material.size = R * st.moteSize;
    this.motes.material.color.copy(mood.motes).multiplyScalar(1.4);
    this.motes.material.opacity = Math.min(1, this.moteAmt * (0.55 + this.level * 0.8));
  }
}
