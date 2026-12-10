import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { AU_KM, BODIES, type BodyData, type BodyId } from '../data/planets';
import { centuriesSinceJ2000, eclipticPosition, orbitAt } from '../astro/kepler';
import { glowTexture, planetTexture, saturnRingTexture, SATURN_RING } from './textures';
import { atmosphereMaterial } from './atmosphere';
import { GradeShader, nebulaMaterial } from './shaders';
import { BROWSE_SHOT, cloneMood, lerpMood, MOODS, OVERVIEW_SHOT, type Mood, type Shot } from './mood';

// ---------- 比例映射 ----------
// 可视比例：距离与半径做幂次压缩，让整个太阳系同屏可见
// 真实比例：距离与半径使用同一线性比例（1 AU = 60 单位）
const REAL_UNITS_PER_AU = 60;
const visDist = (au: number) => 26 * Math.pow(au, 0.55);
const realDist = (au: number) => au * REAL_UNITS_PER_AU;
const visRadius = (km: number, id: BodyId) => (id === 'sun' ? 6 : 0.8 * Math.pow(km / 6371, 0.45));
const realRadius = (km: number) => (km / AU_KM) * REAL_UNITS_PER_AU;

const ATMOSPHERE: Partial<Record<BodyId, [string, number, number]>> = {
  venus: ['#ffd9a0', 0.9, 2.5],
  earth: ['#6fb4ff', 0.9, 3],
  mars: ['#ff7a4a', 0.45, 3.5],
  jupiter: ['#ffe0b8', 0.35, 4],
  saturn: ['#ffeec8', 0.3, 4],
  uranus: ['#bff6ff', 0.5, 3],
  neptune: ['#7aa8ff', 0.6, 3],
};

export interface BodyView {
  data: BodyData;
  group: THREE.Group;        // 位置
  tilt: THREE.Group;         // 自转轴倾角
  mesh: THREE.Mesh;          // 自转
  atmo?: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  halo: THREE.Sprite;        // 音乐驱动的辉光
  orbit?: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  label: CSS2DObject;
  ecl: THREE.Vector3;        // 黄道坐标（AU）
  distAU: number;
  radius: number;            // 当前渲染半径
}

const ecl2three = (x: number, y: number, z: number, out = new THREE.Vector3()) => out.set(x, z, -y);
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

type CamMode = 'fly' | 'cine' | 'free';

export class SolarSystem {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  readonly bodies = new Map<BodyId, BodyView>();

  date = new Date();
  daysPerSecond = 0.6;
  /** 0 = 可视比例，1 = 真实比例 */
  scaleT = 0;
  private scaleTarget = 0;
  focus: BodyId | null = null;
  /** 演奏中：隐藏标签、淡化轨道 */
  performing = false;
  /** 画面中心横向偏移（屏宽比例），给题卡留位置 */
  frameShift = 0;
  private shiftNow = 0;

  // 音乐效果叠加量（由 MusicFX 写入）
  fxBloom = 0;
  flash = new THREE.Color(0, 0, 0);
  shake = 0;
  /** 额外的色差（魔幻感），随时间衰减 */
  fxAberration = 0;
  /** 画面整体压暗 0–1（乐曲消失在寂静里） */
  dim = 0;

  private mood: Mood = cloneMood(MOODS.night);
  private moodTarget: Mood = MOODS.night;

  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private labels: CSS2DRenderer;
  private belt: THREE.Points;
  private beltAU: Float32Array;
  private sunGlow: THREE.Sprite;
  private sunLight: THREE.PointLight;
  private stars: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private nebula: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private onPick: (id: BodyId) => void = () => {};
  private time = 0;

  // 镜头
  private mode: CamMode = 'fly';
  private shot: Shot = { ...OVERVIEW_SHOT };
  private shotT = 0;
  private shotDur = 30;
  private fly = { from: new THREE.Vector3(), fromTarget: new THREE.Vector3(), t: 0, dur: 2 };
  private lastFocusPos = new THREE.Vector3();
  /** 鼠标所指的天体。星球的名字只在被指着时出现 */
  private hoverId: BodyId | null = null;
  /** 镜头飞行的进度 0–1，不在飞行中为 1 */
  get flyProgress() { return this.mode === 'fly' ? this.fly.t : 1; }

  constructor(private container: HTMLElement) {
    const w = container.clientWidth, h = container.clientHeight;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);

    this.labels = new CSS2DRenderer();
    this.labels.setSize(w, h);
    this.labels.domElement.className = 'label-layer';
    container.appendChild(this.labels.domElement);

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.0001, 60000);
    this.camera.position.set(0, 900, 1400);

    this.controls = new OrbitControls(this.camera, this.labels.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxDistance = 6000;
    this.controls.rotateSpeed = 0.6;
    this.controls.addEventListener('start', () => { if (this.mode !== 'fly') this.mode = 'free'; });

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.85, 0.6, 0.8);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.035));
    this.sunLight = new THREE.PointLight(0xfff4e0, 3.2, 0, 0);
    this.scene.add(this.sunLight);

    this.nebula = new THREE.Mesh(new THREE.SphereGeometry(30000, 64, 32), nebulaMaterial());
    this.nebula.renderOrder = -2;
    this.scene.add(this.nebula);
    this.stars = this.makeStars();
    this.stars.renderOrder = -1;
    this.scene.add(this.stars);

    this.sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffb54d, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    }));
    this.scene.add(this.sunGlow);

    for (const b of BODIES) this.addBody(b);

    this.beltAU = this.makeBeltAU(2400);
    this.belt = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.beltAU.length), 3)),
      new THREE.PointsMaterial({ color: 0x8a7a60, size: 1, sizeAttenuation: false, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    this.scene.add(this.belt);

    this.applyScale();
    this.updatePositions();
    this.setShot(OVERVIEW_SHOT, 30, 6);

    window.addEventListener('resize', () => this.resize());
    this.labels.domElement.addEventListener('pointerdown', (e) => { this.downAt = { x: e.clientX, y: e.clientY }; });
    this.labels.domElement.addEventListener('pointerup', (e) => this.handleClick(e));
    this.labels.domElement.addEventListener('pointermove', (e) => this.handleHover(e));
    this.labels.domElement.addEventListener('pointerleave', () => { this.hoverId = null; });
  }

  setPickHandler(f: (id: BodyId) => void) { this.onPick = f; }
  setMood(m: Mood) { this.moodTarget = m; }
  get currentMood() { return this.mood; }

  // ---------- 构建 ----------

  private addBody(data: BodyData) {
    const group = new THREE.Group();
    const tilt = new THREE.Group();
    tilt.rotation.z = THREE.MathUtils.degToRad(data.axialTilt);
    group.add(tilt);

    const isSun = data.id === 'sun';
    const geo = new THREE.SphereGeometry(1, isSun ? 64 : 96, isSun ? 48 : 64);
    const mat = isSun
      ? new THREE.MeshBasicMaterial({ map: planetTexture('sun'), color: new THREE.Color(1.6, 1.35, 1.0) })
      : new THREE.MeshStandardMaterial({ map: planetTexture(data.id), roughness: 0.95, metalness: 0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.bodyId = data.id;
    tilt.add(mesh);

    let atmo: BodyView['atmo'];
    const a = ATMOSPHERE[data.id];
    if (a) {
      const m = atmosphereMaterial(a[0], a[2]);
      m.uniforms.uIntensity.value = a[1];
      atmo = new THREE.Mesh(new THREE.SphereGeometry(1.06, 64, 48), m);
      atmo.userData.base = a[1];
      tilt.add(atmo);
    }

    if (data.id === 'saturn') {
      const inner = SATURN_RING.inner, outer = SATURN_RING.outer;
      const rg = new THREE.RingGeometry(inner, outer, 160, 1);
      const pos = rg.attributes.position, uv = rg.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const r = Math.hypot(pos.getX(i), pos.getY(i));
        uv.setXY(i, (r - inner) / (outer - inner), 0.5);
      }
      const ring = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({
        map: saturnRingTexture(), transparent: true, side: THREE.DoubleSide, roughness: 1, depthWrite: false,
      }));
      ring.rotation.x = -Math.PI / 2;
      ring.scale.setScalar(SATURN_RING.equatorialKm / data.radiusKm);
      tilt.add(ring);
    }

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: new THREE.Color(data.color), blending: THREE.AdditiveBlending,
      depthWrite: false, transparent: true, opacity: 0,
    }));
    group.add(halo);

    // 标签：节目单式的罗马数字与名字
    const el = document.createElement('div');
    el.className = `label label-${data.id} hidden`;
    el.dataset.id = data.id;
    const num = data.movement ? `<span class="num">${data.movement.number}</span>` : '';
    el.innerHTML = `${num}<span class="name">${data.nameZh}</span>`;
    el.addEventListener('pointerup', (e) => { e.stopPropagation(); this.onPick(data.id); });
    const label = new CSS2DObject(el);
    label.center.set(-0.15, 0.5);
    group.add(label);

    this.scene.add(group);

    const view: BodyView = { data, group, tilt, mesh, atmo, halo, label, ecl: new THREE.Vector3(), distAU: 0, radius: 1 };
    if (data.elements) {
      view.orbit = new THREE.Line(
        new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(361 * 3), 3)),
        new THREE.LineBasicMaterial({ color: 0xc9a96a, transparent: true, opacity: 0.16, depthWrite: false }),
      );
      this.scene.add(view.orbit);
    }
    this.bodies.set(data.id, view);
  }

  private makeStars() {
    const n = 6000;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const r = 20000;
      pos.set([r * s * Math.cos(th), r * u, r * s * Math.sin(th)], i * 3);
      const t = Math.random();
      c.setHSL(t < 0.6 ? 0.6 : t < 0.9 ? 0.11 : 0.03, 0.25 + Math.random() * 0.3, 0.6 + Math.random() * 0.4);
      const bright = Math.pow(Math.random(), 3.5) * 0.9 + 0.08;
      col.set([c.r * bright, c.g * bright, c.b * bright], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ size: 1.5, sizeAttenuation: false, vertexColors: true, depthWrite: false, transparent: true }));
  }

  private makeBeltAU(n: number) {
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = 2.1 + Math.pow(Math.random(), 0.8) * 1.2;
      const th = Math.random() * Math.PI * 2;
      const inc = (Math.random() - 0.5) * 0.25;
      arr.set([r * Math.cos(th), r * Math.sin(th), r * Math.sin(inc) * Math.sin(th * 3)], i * 3);
    }
    return arr;
  }

  // ---------- 比例 ----------

  setRealScale(real: boolean) { this.scaleTarget = real ? 1 : 0; }
  get isRealScale() { return this.scaleTarget === 1; }

  private mapDist(au: number) {
    const v = visDist(au), r = realDist(au);
    return Math.exp(THREE.MathUtils.lerp(Math.log(v), Math.log(r), this.scaleT));
  }

  private mapRadius(b: BodyData) {
    const v = visRadius(b.radiusKm, b.id), r = realRadius(b.radiusKm);
    return Math.exp(THREE.MathUtils.lerp(Math.log(v), Math.log(r), this.scaleT));
  }

  private applyScale() {
    const T = centuriesSinceJ2000(this.date);
    const p = new THREE.Vector3();
    for (const v of this.bodies.values()) {
      v.radius = this.mapRadius(v.data);
      v.tilt.scale.setScalar(v.radius);
      if (v.orbit && v.data.elements && v.data.rates) {
        const o = orbitAt(v.data.elements, v.data.rates, T);
        const attr = v.orbit.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i <= 360; i++) {
          const [x, y, z] = eclipticPosition(o, (i / 360) * Math.PI * 2);
          const r = Math.hypot(x, y, z);
          ecl2three(x, y, z, p).multiplyScalar(this.mapDist(r) / r);
          attr.setXYZ(i, p.x, p.y, p.z);
        }
        attr.needsUpdate = true;
        v.orbit.geometry.computeBoundingSphere();
      }
    }
    const bp = this.belt?.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (bp) {
      for (let i = 0; i < this.beltAU.length / 3; i++) {
        const x = this.beltAU[i * 3], y = this.beltAU[i * 3 + 1], z = this.beltAU[i * 3 + 2];
        const r = Math.hypot(x, y, z);
        ecl2three(x, y, z, p).multiplyScalar(this.mapDist(r) / r);
        bp.setXYZ(i, p.x, p.y, p.z);
      }
      bp.needsUpdate = true;
      this.belt.geometry.computeBoundingSphere();
    }
  }

  private updatePositions() {
    const T = centuriesSinceJ2000(this.date);
    for (const v of this.bodies.values()) {
      if (!v.data.elements || !v.data.rates) continue;
      const [x, y, z] = eclipticPosition(orbitAt(v.data.elements, v.data.rates, T));
      v.ecl.set(x, y, z);
      v.distAU = Math.hypot(x, y, z);
      ecl2three(x, y, z, v.group.position).multiplyScalar(this.mapDist(v.distAU) / v.distAU);
    }
    const days = (this.date.getTime() - Date.UTC(2000, 0, 1)) / 86400_000;
    this.belt.rotation.y = -(days / 1680) * Math.PI * 2;
  }

  // ---------- 镜头 ----------

  /** 聚焦天体（null 为总览），使用浏览机位 */
  focusOn(id: BodyId | null) {
    this.focus = id;
    if (id) this.lastFocusPos.copy(this.bodies.get(id)!.group.position);
    const shot = id ? { ...BROWSE_SHOT, k: id === 'saturn' ? 7 : id === 'sun' ? 5 : BROWSE_SHOT.k } : OVERVIEW_SHOT;
    this.setShot(shot, 60, 2.4);
  }

  /** 切换机位：飞行 flyDur 秒到达，然后在 holdDur 秒内缓慢推拉、绕行 */
  setShot(shot: Shot, holdDur: number, flyDur = 3) {
    this.shot = { ...shot };
    this.shotT = 0;
    this.shotDur = holdDur;
    this.fly = { from: this.camera.position.clone(), fromTarget: this.controls.target.clone(), t: 0, dur: flyDur };
    this.mode = 'fly';
    this.hoverId = null;
  }

  private base() { return this.focus ? this.bodies.get(this.focus)!.radius : this.mapDist(30) * 1.7; }

  /** 机位方位角的参考方向：聚焦时为“行星指向太阳” */
  private frameAngle() {
    if (!this.focus) return 0;
    const p = this.bodies.get(this.focus)!.group.position;
    return Math.atan2(-p.x, -p.z);
  }

  private shotOffset(az: number, el: number, dist: number) {
    return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist);
  }

  private updateCamera(dt: number) {
    const fv = this.focus ? this.bodies.get(this.focus)! : null;
    const target = fv ? fv.group.position : new THREE.Vector3();

    if (this.mode === 'fly' || this.mode === 'cine') {
      this.shotT += dt;
      this.shot.az += this.shot.drift * dt;
      const k = this.shot.kEnd ? Math.exp(THREE.MathUtils.lerp(Math.log(this.shot.k), Math.log(this.shot.kEnd), ease(Math.min(1, this.shotT / this.shotDur)))) : this.shot.k;
      const azW = this.shot.az + this.frameAngle();
      const dest = this.shotOffset(azW, this.shot.el, k * this.base());

      if (this.mode === 'fly') {
        const f = this.fly;
        f.t = Math.min(1, f.t + dt / f.dur);
        const e = ease(f.t);
        const off0 = f.from.clone().sub(f.fromTarget);
        const d0 = off0.length(), d1 = dest.length();
        const az0 = Math.atan2(off0.x, off0.z), el0 = Math.asin(THREE.MathUtils.clamp(off0.y / d0, -1, 1));
        const az = az0 + wrapAngle(azW - az0) * e;
        const el = THREE.MathUtils.lerp(el0, this.shot.el, e);
        const d = Math.exp(THREE.MathUtils.lerp(Math.log(d0), Math.log(d1), e));
        this.controls.target.lerpVectors(f.fromTarget, target, e);
        this.camera.position.copy(this.controls.target).add(this.shotOffset(az, el, d));
        // 落定时鼠标下面多半已经换了一颗星，等鼠标再动时重新判断
        if (f.t >= 1) { this.mode = 'cine'; this.hoverId = null; }
      } else {
        this.controls.target.copy(target);
        this.camera.position.copy(target).add(dest);
      }
    } else if (fv) {
      // 自由操作：跟随行星运动
      const delta = fv.group.position.clone().sub(this.lastFocusPos);
      this.camera.position.add(delta);
      this.controls.target.add(delta);
    }
    if (fv) this.lastFocusPos.copy(fv.group.position);
  }

  // ---------- 交互 ----------

  private pick(e: PointerEvent): BodyId | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects([...this.bodies.values()].map((v) => v.mesh), false)[0];
    if (hit) return hit.object.userData.bodyId as BodyId;
    // 远处的星球只有几个像素：鼠标落在它周围一小圈内也算指中
    let best: BodyId | null = null, bestD = 16;
    const p = new THREE.Vector3();
    for (const v of this.bodies.values()) {
      p.copy(v.group.position).project(this.camera);
      if (p.z > 1) continue; // 在镜头背后
      const x = rect.left + ((p.x + 1) / 2) * rect.width, y = rect.top + ((1 - p.y) / 2) * rect.height;
      const d = Math.hypot(e.clientX - x, e.clientY - y);
      if (d < bestD) { bestD = d; best = v.data.id; }
    }
    return best;
  }

  private downAt = { x: 0, y: 0 };
  private handleClick(e: PointerEvent) {
    if (Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 5) return;
    const id = this.pick(e);
    if (id) this.onPick(id);
  }

  private handleHover(e: PointerEvent) {
    if (e.buttons) return;
    // 指在名字上也算指着这颗星，否则名字一出现、射线离开星球，它又会消失
    const onLabel = (e.target as HTMLElement).closest<HTMLElement>('.label')?.dataset.id as BodyId | undefined;
    this.hoverId = onLabel ?? this.pick(e);
    this.labels.domElement.style.cursor = this.hoverId ? 'pointer' : 'grab';
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.labels.setSize(w, h);
  }

  // ---------- 情绪 ----------

  private applyMood(dt: number) {
    lerpMood(this.mood, this.moodTarget, Math.min(1, dt * 0.9));
    const m = this.mood;
    const u = this.grade.uniforms;
    u.uTint.value.copy(m.tint);
    u.uShadow.value.copy(m.shadow);
    u.uTintAmt.value = m.tintAmt;
    u.uContrast.value = m.contrast;
    u.uSaturation.value = m.saturation;
    u.uVignette.value = m.vignette;
    u.uGrain.value = m.grain;
    u.uTime.value = this.time;
    u.uAspect.value = this.camera.aspect;
    u.uFlash.value.copy(this.flash);
    this.flash.multiplyScalar(Math.pow(0.004, dt));
    u.uAberration.value = 0.0015 + this.fxAberration;
    this.fxAberration *= Math.pow(0.01, dt);
    this.renderer.toneMappingExposure = m.exposure * (1 - this.dim);
    this.bloom.strength = m.bloom + this.fxBloom;

    const sun = this.bodies.get('sun')!;
    (sun.mesh.material as THREE.MeshBasicMaterial).color.copy(m.sun);
    this.sunGlow.material.color.copy(m.sunGlow);
    this.sunLight.intensity = m.sunLight;
    this.nebula.material.uniforms.uA.value.copy(m.nebulaA);
    this.nebula.material.uniforms.uB.value.copy(m.nebulaB);
    this.nebula.material.uniforms.uIntensity.value = m.nebula;
    this.stars.material.opacity = m.stars;

    for (const v of this.bodies.values()) {
      if (!v.orbit) continue;
      const mine = v.data.id === this.focus;
      const target = this.performing ? (mine ? m.orbitOpacity * 1.2 : m.orbitOpacity * 0.35) : (mine ? 0.42 : m.orbitOpacity);
      v.orbit.material.opacity += (target - v.orbit.material.opacity) * Math.min(1, dt * 2);
      v.orbit.material.color.copy(m.orbit);
    }
    (this.belt.material as THREE.PointsMaterial).opacity = this.performing ? 0.1 : 0.28;
  }

  // ---------- 主循环 ----------

  update(dt: number) {
    this.time += dt;
    const dDays = this.daysPerSecond * dt;
    this.date = new Date(this.date.getTime() + dDays * 86400_000);

    if (this.scaleT !== this.scaleTarget) {
      const before = this.base();
      this.scaleT += (this.scaleTarget - this.scaleT) * Math.min(1, dt * 2.2);
      if (Math.abs(this.scaleT - this.scaleTarget) < 1e-3) this.scaleT = this.scaleTarget;
      this.applyScale();
      if (this.mode === 'free') {
        const off = this.camera.position.clone().sub(this.controls.target).multiplyScalar(this.base() / before);
        this.camera.position.copy(this.controls.target).add(off);
      }
    }

    this.updatePositions();

    for (const v of this.bodies.values()) {
      const real = (dDays * 24 / v.data.rotationHours) * Math.PI * 2;
      const cap = 0.25 * dt;
      v.mesh.rotation.y += Math.max(-cap, Math.min(cap, real)) || 0.02 * dt * Math.sign(v.data.rotationHours);
      v.halo.scale.setScalar(v.radius * 3.2);
    }
    this.sunGlow.scale.setScalar(this.bodies.get('sun')!.radius * 8);

    for (const v of this.bodies.values()) {
      const el = v.label.element as HTMLElement;
      const d = this.camera.position.distanceTo(v.group.position);
      const near = this.focus === v.data.id && d < v.radius * 14;
      // 名字只在鼠标指着时出现；演奏中、镜头飞行中都不出现
      const show = this.hoverId === v.data.id && !this.performing && !near && this.mode !== 'fly';
      el.classList.toggle('hidden', !show);
      el.classList.toggle('active', this.focus === v.data.id);
    }

    this.updateCamera(dt);
    this.controls.minDistance = this.focus ? this.bodies.get(this.focus)!.radius * 1.3 : 0.002;
    this.controls.update();
    this.applyMood(dt);

    const jolt = new THREE.Vector3();
    if (this.shake > 0.001) {
      const s = this.shake * (this.focus ? this.bodies.get(this.focus)!.radius * 0.05 : 0.4);
      jolt.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
      this.shake *= Math.pow(0.02, dt);
    }
    this.shiftNow += (this.frameShift - this.shiftNow) * Math.min(1, dt * 1.5);
    const W = this.container.clientWidth, H = this.container.clientHeight;
    if (Math.abs(this.shiftNow) > 1e-4) this.camera.setViewOffset(W, H, -this.shiftNow * W, 0, W, H);
    else this.camera.clearViewOffset();
    this.camera.position.add(jolt);
    this.composer.render();
    this.labels.render(this.scene, this.camera);
    this.camera.position.sub(jolt);
  }
}
