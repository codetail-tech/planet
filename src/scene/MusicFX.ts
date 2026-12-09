import * as THREE from 'three';
import type { BodyId } from '../data/planets';
import type { NoteEvent } from '../audio/score';
import type { BodyView, SolarSystem } from './SolarSystem';
import { glowTexture } from './textures';

interface Wave { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; life: number; max: number; grow: number; }

const SPARK_N = 400;

/**
 * 把乐谱事件翻译成画面：
 * 火星 —— 固定音型让行星脉动，强拍和重击放出冲击波并震动镜头；
 * 金星 —— 竖琴与钢片琴洒出星光，旋律让光晕缓慢呼吸。
 */
export class MusicFX {
  private target: BodyView | null = null;
  private mode: BodyId | null = null;
  private waves: Wave[] = [];
  private sparks: THREE.Points;
  private sparkLife = new Float32Array(SPARK_N);
  private sparkVel = new Float32Array(SPARK_N * 3);
  private sparkBase = new Float32Array(SPARK_N * 3);
  private lastWave = -1;
  private sparkHead = 0;
  private pulse = 0;
  private glow = 0;
  private flash = 0;
  private level = 0;
  private time = 0;
  private baseBloom: number;

  constructor(private sys: SolarSystem) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARK_N * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPARK_N * 3), 3));
    this.sparks = new THREE.Points(g, new THREE.PointsMaterial({
      map: glowTexture(), size: 1, vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));
    this.sparks.frustumCulled = false;
    this.baseBloom = sys.bloom.strength;
  }

  attach(id: BodyId | null) {
    this.detach();
    if (!id) return;
    this.mode = id;
    this.target = this.sys.bodies.get(id)!;
    this.target.group.add(this.sparks);
  }

  detach() {
    if (this.target) {
      this.target.group.remove(this.sparks);
      this.target.mesh.scale.setScalar(1);
      this.target.halo.material.opacity = 0;
      if (this.target.atmo) this.target.atmo.material.uniforms.uIntensity.value = this.target.atmo.userData.base;
    }
    for (const w of this.waves) w.mesh.parent?.remove(w.mesh);
    this.waves = [];
    this.sparkLife.fill(0);
    this.target = null;
    this.mode = null;
    this.pulse = this.glow = this.flash = 0;
    this.sys.bloom.strength = this.baseBloom;
  }

  // ---------- 事件 ----------

  onNote(n: NoteEvent) {
    if (!this.target) return;
    if (this.mode === 'mars') this.mars(n);
    else if (this.mode === 'venus') this.venus(n);
    else this.generic(n);
  }

  private mars(n: NoteEvent) {
    switch (n.tag) {
      case 'down':
        this.pulse = Math.max(this.pulse, 0.5 * n.vel);
        if (n.inst === 'colLegno' || n.inst === 'brass') this.wave('#ff5a2a', 1.15, 2.4, 0.9, 0.35 * n.vel);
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
        this.burst(6, '#ffb070', 0.6);
        break;
      case 'hit':
        this.wave('#ff3b1a', 1.1, 5, 1.6, 0.7 * n.vel);
        this.sys.shake = Math.max(this.sys.shake, 0.6 * n.vel);
        break;
      case 'blow':
        if (n.inst === 'brass' && n.midi === 48) {
          this.wave('#ff6a3a', 1.1, 4, 1.1, 0.8);
          this.flash = 1;
          this.sys.shake = Math.max(this.sys.shake, 1);
          this.pulse = 1;
        }
        break;
      case 'final':
        if (n.inst === 'brass' && n.midi === 36) {
          for (let i = 0; i < 3; i++) this.wave('#ff4020', 1.1 + i * 0.3, 7 + i * 2, 3 + i, 1, true);
          this.flash = 1.5;
          this.sys.shake = 1.6;
          this.burst(80, '#ff7040', 2.5);
        }
        break;
    }
  }

  private venus(n: NoteEvent) {
    switch (n.tag) {
      case 'sparkle':
        this.burst(n.inst === 'celesta' ? 3 : 1, n.inst === 'celesta' ? '#fff4d8' : '#ffd890', 0.35 + n.vel * 0.3);
        break;
      case 'shimmer':
        this.glow = Math.max(this.glow, 0.5 + n.vel);
        break;
      case 'melody':
        this.glow = Math.max(this.glow, 0.7 + n.vel * 0.6);
        if (n.inst === 'horn') this.wave('#ffe6b0', 1.1, 2.2, 4, 0.18);
        break;
    }
  }

  private generic(n: NoteEvent) {
    this.pulse = Math.max(this.pulse, 0.2 * n.vel);
  }

  // ---------- 效果原件 ----------

  private wave(color: string, from: number, to: number, life: number, opacity: number, force = false) {
    if (!this.target) return;
    // 和弦中的多个音同时到达时只放一道波
    if (!force && this.time - this.lastWave < 0.04) return;
    this.lastWave = this.time;
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1, 96),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    mesh.userData.opacity = opacity;
    mesh.userData.from = from;
    this.target.group.add(mesh);
    this.waves.push({ mesh, life: 0, max: life, grow: to });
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

    // 脉动
    this.pulse *= Math.pow(0.002, dt);
    t.mesh.scale.setScalar(1 + this.pulse * (this.mode === 'mars' ? 0.035 : 0.015));

    // 光晕与大气
    this.glow *= Math.pow(this.mode === 'venus' ? 0.35 : 0.08, dt);
    this.flash *= Math.pow(0.005, dt);
    const breathe = this.mode === 'venus' ? 0.15 + Math.sin(this.time * 0.9) * 0.08 : 0;
    t.halo.material.opacity = Math.min(1, breathe + this.glow * 0.35 + this.level * 0.9 + this.flash * 0.5);
    t.halo.scale.setScalar(R * (3.2 + this.level * 1.5 + this.flash));
    if (t.atmo) {
      const base = t.atmo.userData.base as number;
      t.atmo.material.uniforms.uIntensity.value = base + this.glow * 0.8 + this.level * 1.5 + this.flash * 2;
    }
    this.sys.bloom.strength = this.baseBloom + this.flash * 0.8 + this.level * 0.4;

    // 冲击波：朝向镜头扩散
    this.waves = this.waves.filter((w) => {
      w.life += dt;
      const k = w.life / w.max;
      if (k >= 1) { w.mesh.parent?.remove(w.mesh); w.mesh.geometry.dispose(); w.mesh.material.dispose(); return false; }
      const e = 1 - Math.pow(1 - k, 3);
      w.mesh.scale.setScalar(R * THREE.MathUtils.lerp(w.mesh.userData.from, w.grow, e));
      w.mesh.lookAt(this.sys.camera.position);
      w.mesh.material.opacity = w.mesh.userData.opacity * (1 - k);
      return true;
    });

    // 星光粒子：向外漂移、闪烁、消散
    const pos = this.sparks.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.sparks.geometry.attributes.color as THREE.BufferAttribute;
    const fadeRate = this.mode === 'venus' ? 0.35 : 0.8;
    for (let i = 0; i < SPARK_N; i++) {
      if (this.sparkLife[i] <= 0) continue;
      this.sparkLife[i] -= dt * fadeRate;
      const l = Math.max(0, this.sparkLife[i]);
      pos.setXYZ(i, pos.getX(i) + this.sparkVel[i * 3] * dt, pos.getY(i) + this.sparkVel[i * 3 + 1] * dt, pos.getZ(i) + this.sparkVel[i * 3 + 2] * dt);
      const tw = l * (0.7 + 0.3 * Math.sin(this.time * 12 + i));
      col.setXYZ(i, this.sparkBase[i * 3] * tw, this.sparkBase[i * 3 + 1] * tw, this.sparkBase[i * 3 + 2] * tw);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.sparks.scale.setScalar(R);
    (this.sparks.material as THREE.PointsMaterial).size = R * 0.14;
  }
}
