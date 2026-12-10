import * as THREE from 'three';
import type { BodyId } from '../data/planets';
import type { NoteEvent } from '../audio/score';
import type { BodyView, SolarSystem } from './SolarSystem';
import { glowTexture } from './textures';

interface Wave { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; life: number; max: number; from: number; to: number; opacity: number; }

const SPARK_N = 400;
const MOTE_N = 700;

/**
 * 把乐谱事件翻译成画面：
 * 火星 —— 固定音型让行星脉动，强拍和重击放出冲击波、闪红光、震动镜头，余烬从行星周围升起；
 * 金星 —— 竖琴与钢片琴洒出星光，旋律让光晕缓慢呼吸，金色尘埃在周围盘旋。
 */
export class MusicFX {
  private target: BodyView | null = null;
  private mode: BodyId | null = null;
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
    if (!id) return;
    this.mode = id;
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
    this.pulse = this.glow = this.moteAmt = 0;
    this.sys.fxBloom = 0;
  }

  // ---------- 事件 ----------

  onNote(n: NoteEvent) {
    if (!this.target) return;
    if (this.mode === 'mars') this.mars(n);
    else if (this.mode === 'venus') this.venus(n);
  }

  private flash(hex: string, k: number) {
    const c = new THREE.Color(hex).multiplyScalar(k);
    this.sys.flash.r = Math.max(this.sys.flash.r, c.r);
    this.sys.flash.g = Math.max(this.sys.flash.g, c.g);
    this.sys.flash.b = Math.max(this.sys.flash.b, c.b);
  }

  private mars(n: NoteEvent) {
    switch (n.tag) {
      case 'down':
        this.pulse = Math.max(this.pulse, 0.5 * n.vel);
        if (n.inst === 'colLegno' || n.inst === 'brass') {
          this.wave('#ff5a2a', 1.15, 2.2, 0.9, 0.22 * n.vel);
          this.flash('#ff3010', 0.03 * n.vel);
        }
        break;
      case 'ost':
        if (n.inst === 'colLegno' || n.inst === 'brass') this.pulse = Math.max(this.pulse, 0.28 * n.vel);
        break;
      case 'chord':
        this.glow = Math.max(this.glow, 0.9 * n.vel);
        break;
      case 'melody':
        this.glow = Math.max(this.glow, 0.5 * n.vel);
        break;
      case 'fanfare':
        this.burst(5, '#ffb070', 0.5);
        break;
      case 'hit':
        this.wave('#ff3b1a', 1.1, 5, 1.6, 0.55 * n.vel);
        this.flash('#ff2a0a', 0.12 * n.vel);
        this.sys.shake = Math.max(this.sys.shake, 0.6 * n.vel);
        break;
      case 'blow':
        if (n.inst === 'brass' && n.midi === 48) {
          this.wave('#ff6a3a', 1.1, 4, 1.1, 0.7);
          this.flash('#ff4a20', 0.22);
          this.sys.shake = Math.max(this.sys.shake, 1);
          this.pulse = 1;
        }
        break;
      case 'final':
        if (n.inst === 'brass' && n.midi === 36) {
          for (let i = 0; i < 3; i++) this.wave('#ff4020', 1.1 + i * 0.3, 7 + i * 2, 3 + i, 0.9, true);
          this.flash('#ff6a3a', 0.5);
          this.sys.shake = 1.6;
          this.burst(90, '#ff7040', 2.5);
        }
        break;
    }
  }

  private venus(n: NoteEvent) {
    switch (n.tag) {
      case 'sparkle':
        this.burst(n.inst === 'celesta' ? 3 : 1, n.inst === 'celesta' ? '#fff4d8' : '#ffd890', 0.3 + n.vel * 0.3);
        break;
      case 'shimmer':
        this.glow = Math.max(this.glow, 0.5 + n.vel);
        break;
      case 'melody':
        this.glow = Math.max(this.glow, 0.7 + n.vel * 0.6);
        if (n.inst === 'horn') {
          this.wave('#ffe6b0', 1.1, 2.0, 4, 0.05);
          this.flash('#ffe0a8', 0.025);
        }
        break;
    }
  }

  // ---------- 效果原件 ----------

  private wave(color: string, from: number, to: number, life: number, opacity: number, force = false) {
    if (!this.target) return;
    if (!force && this.time - this.lastWave < 0.04) return;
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
    const t = this.target;
    if (!t) return;
    this.level += ((playing ? audioLevel : 0) - this.level) * Math.min(1, dt * 8);
    const R = t.radius;
    const mood = this.sys.currentMood;

    this.pulse *= Math.pow(0.002, dt);
    t.mesh.scale.setScalar(1 + this.pulse * (this.mode === 'mars' ? 0.035 : 0.015));

    this.glow *= Math.pow(this.mode === 'venus' ? 0.35 : 0.08, dt);
    const breathe = this.mode === 'venus' ? 0.12 + Math.sin(this.time * 0.8) * 0.06 : 0;
    const haloCap = this.mode === 'venus' ? 0.4 : 0.8;
    t.halo.material.opacity = Math.min(haloCap, breathe + this.glow * 0.25 + this.level * 0.6);
    t.halo.scale.setScalar(R * (3.2 + this.level * 1.5));
    if (t.atmo) {
      const base = t.atmo.userData.base as number;
      const k = this.mode === 'venus' ? 0.45 : 1;
      t.atmo.material.uniforms.uIntensity.value = base + (this.glow * 0.8 + this.level * 1.4) * k;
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
    const fadeRate = this.mode === 'venus' ? 0.35 : 0.8;
    for (let i = 0; i < SPARK_N; i++) {
      if (this.sparkLife[i] <= 0) { col.setXYZ(i, 0, 0, 0); continue; }
      this.sparkLife[i] -= dt * fadeRate;
      const l = Math.max(0, this.sparkLife[i]);
      pos.setXYZ(i, pos.getX(i) + this.sparkVel[i * 3] * dt, pos.getY(i) + this.sparkVel[i * 3 + 1] * dt, pos.getZ(i) + this.sparkVel[i * 3 + 2] * dt);
      const tw = l * (0.7 + 0.3 * Math.sin(this.time * 12 + i));
      col.setXYZ(i, this.sparkBase[i * 3] * tw, this.sparkBase[i * 3 + 1] * tw, this.sparkBase[i * 3 + 2] * tw);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.sparks.scale.setScalar(R);
    this.sparks.material.size = R * 0.14;

    // 漂浮尘埃：火星为上升的余烬，金星为缓慢盘旋的金尘
    this.moteAmt += ((playing ? mood.motesAmt : mood.motesAmt * 0.3) - this.moteAmt) * Math.min(1, dt * 0.6);
    const mp = this.motes.geometry.attributes.position as THREE.BufferAttribute;
    const mars = this.mode === 'mars';
    for (let i = 0; i < MOTE_N; i++) {
      const r = this.moteSeed[i * 4], a0 = this.moteSeed[i * 4 + 1], h0 = this.moteSeed[i * 4 + 2], ph = this.moteSeed[i * 4 + 3];
      const a = a0 + this.time * (mars ? 0.02 : 0.05) / Math.sqrt(r);
      let y: number;
      if (mars) {
        const rise = ((ph + this.time * 0.035 * (0.5 + ph)) % 1) * 2 - 1;
        y = rise * 4;
      } else {
        y = h0 * 2.5 + Math.sin(this.time * 0.3 + ph * 6.28) * 0.3;
      }
      mp.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
    }
    mp.needsUpdate = true;
    this.motes.scale.setScalar(R);
    this.motes.material.size = R * (mars ? 0.05 : 0.06);
    this.motes.material.color.copy(mood.motes).multiplyScalar(1.4);
    this.motes.material.opacity = Math.min(1, this.moteAmt * (0.55 + this.level * 0.8));
  }
}
