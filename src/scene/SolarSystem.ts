import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { AU_KM, BODIES, type BodyData, type BodyId } from '../data/planets';
import { centuriesSinceJ2000, eclipticPosition, orbitAt } from '../astro/kepler';
import { glowTexture, planetTexture, saturnRingTexture, SATURN_RING } from './textures';
import { atmosphereMaterial } from './atmosphere';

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
  orbit?: THREE.Line;
  label: CSS2DObject;
  ecl: THREE.Vector3;        // 黄道坐标（AU）
  distAU: number;
  radius: number;            // 当前渲染半径
}

const ecl2three = (x: number, y: number, z: number, out = new THREE.Vector3()) => out.set(x, z, -y);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class SolarSystem {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  readonly bodies = new Map<BodyId, BodyView>();
  readonly bloom: UnrealBloomPass;

  date = new Date();
  daysPerSecond = 2;
  /** 0 = 可视比例，1 = 真实比例 */
  scaleT = 0;
  private scaleTarget = 0;
  focus: BodyId | null = null;

  private composer: EffectComposer;
  private labels: CSS2DRenderer;
  private belt: THREE.Points;
  private beltAU: Float32Array;
  private sunGlow: THREE.Sprite;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private fly: { from: THREE.Vector3; fromTarget: THREE.Vector3; t: number; dur: number; dist: number } | null = null;
  private lastFocusPos = new THREE.Vector3();
  private onPick: (id: BodyId) => void = () => {};
  shake = 0;

  constructor(private container: HTMLElement) {
    const w = container.clientWidth, h = container.clientHeight;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.labels = new CSS2DRenderer();
    this.labels.setSize(w, h);
    this.labels.domElement.className = 'label-layer';
    container.appendChild(this.labels.domElement);

    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.0001, 50000);
    this.camera.position.set(0, 120, 230);

    this.controls = new OrbitControls(this.camera, this.labels.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.002;
    this.controls.maxDistance = 6000;
    this.controls.zoomSpeed = 1.2;

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.9, 0.55, 0.82);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.06));
    const sunLight = new THREE.PointLight(0xfff4e0, 3.2, 0, 0);
    this.scene.add(sunLight);

    this.scene.add(this.makeStars());
    this.sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffb54d, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    }));
    this.scene.add(this.sunGlow);

    for (const b of BODIES) this.addBody(b);

    this.beltAU = this.makeBeltAU(2600);
    this.belt = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.beltAU.length), 3)),
      new THREE.PointsMaterial({ color: 0x9a8f80, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    this.scene.add(this.belt);

    this.applyScale(true);
    this.updatePositions();

    window.addEventListener('resize', () => this.resize());
    this.labels.domElement.addEventListener('pointerup', (e) => this.handleClick(e));
    this.labels.domElement.addEventListener('pointermove', (e) => this.handleHover(e));
  }

  setPickHandler(f: (id: BodyId) => void) { this.onPick = f; }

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
      // 环的尺寸以赤道半径为单位，球体以平均半径为单位
      ring.scale.setScalar(SATURN_RING.equatorialKm / data.radiusKm);
      tilt.add(ring);
    }

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: new THREE.Color(data.color), blending: THREE.AdditiveBlending,
      depthWrite: false, transparent: true, opacity: 0,
    }));
    group.add(halo);

    const el = document.createElement('div');
    el.className = `label${isSun ? ' label-sun' : ''}`;
    el.innerHTML = `<span class="dot" style="background:${data.color}"></span><span class="name">${data.nameZh}</span>`;
    el.dataset.id = data.id;
    el.addEventListener('pointerup', (e) => { e.stopPropagation(); this.onPick(data.id); });
    const label = new CSS2DObject(el);
    label.center.set(-0.08, 0.5);
    group.add(label);

    this.scene.add(group);

    const view: BodyView = { data, group, tilt, mesh, atmo, halo, label, ecl: new THREE.Vector3(), distAU: 0, radius: 1 };
    if (data.elements) {
      const line = new THREE.Line(
        new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(361 * 3), 3)),
        new THREE.LineBasicMaterial({ color: new THREE.Color(data.color).lerp(new THREE.Color('#ffffff'), 0.3), transparent: true, opacity: 0.32, depthWrite: false }),
      );
      view.orbit = line;
      this.scene.add(line);
    }
    this.bodies.set(data.id, view);
  }

  private makeStars() {
    const n = 7000;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const r = 20000;
      pos.set([r * s * Math.cos(th), r * u, r * s * Math.sin(th)], i * 3);
      const t = Math.random();
      c.setHSL(t < 0.7 ? 0.6 : t < 0.9 ? 0.1 : 0.0, 0.3 + Math.random() * 0.3, 0.6 + Math.random() * 0.4);
      const bright = Math.pow(Math.random(), 3) * 0.9 + 0.1;
      col.set([c.r * bright, c.g * bright, c.b * bright], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  }

  /** 主带小行星：半长轴 2.1–3.3 AU，倾角小于约 15° */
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
    // 在对数空间插值，过渡更平滑
    const v = visDist(au), r = realDist(au);
    return Math.exp(THREE.MathUtils.lerp(Math.log(v), Math.log(r), this.scaleT));
  }

  private mapRadius(b: BodyData) {
    const v = visRadius(b.radiusKm, b.id), r = realRadius(b.radiusKm);
    return Math.exp(THREE.MathUtils.lerp(Math.log(v), Math.log(r), this.scaleT));
  }

  private applyScale(force = false) {
    const T = centuriesSinceJ2000(this.date);
    for (const v of this.bodies.values()) {
      v.radius = this.mapRadius(v.data);
      v.tilt.scale.setScalar(v.radius);
      if (v.orbit && v.data.elements && v.data.rates) {
        const o = orbitAt(v.data.elements, v.data.rates, T);
        const attr = v.orbit.geometry.attributes.position as THREE.BufferAttribute;
        const p = new THREE.Vector3();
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
      const p = new THREE.Vector3();
      for (let i = 0; i < this.beltAU.length / 3; i++) {
        const x = this.beltAU[i * 3], y = this.beltAU[i * 3 + 1], z = this.beltAU[i * 3 + 2];
        const r = Math.hypot(x, y, z);
        ecl2three(x, y, z, p).multiplyScalar(this.mapDist(r) / r);
        bp.setXYZ(i, p.x, p.y, p.z);
      }
      bp.needsUpdate = true;
      this.belt.geometry.computeBoundingSphere();
    }
    if (force) this.scaleT = this.scaleTarget;
  }

  // ---------- 位置 ----------

  private updatePositions() {
    const T = centuriesSinceJ2000(this.date);
    for (const v of this.bodies.values()) {
      if (!v.data.elements || !v.data.rates) continue;
      const [x, y, z] = eclipticPosition(orbitAt(v.data.elements, v.data.rates, T));
      v.ecl.set(x, y, z);
      v.distAU = Math.hypot(x, y, z);
      ecl2three(x, y, z, v.group.position).multiplyScalar(this.mapDist(v.distAU) / v.distAU);
    }
    // 小行星带整体按约 4.6 年的平均周期转动（示意）
    const days = (this.date.getTime() - Date.UTC(2000, 0, 1)) / 86400_000;
    this.belt.rotation.y = -(days / 1680) * Math.PI * 2;
  }

  // ---------- 相机 ----------

  /** 聚焦天体；id 为 null 时回到总览 */
  focusOn(id: BodyId | null) {
    this.focus = id;
    const dist = id ? this.viewDistance(id) : this.overviewDistance();
    this.fly = { from: this.camera.position.clone(), fromTarget: this.controls.target.clone(), t: 0, dur: 1.8, dist };
    if (id) this.lastFocusPos.copy(this.bodies.get(id)!.group.position);
  }

  private viewDistance(id: BodyId) {
    const v = this.bodies.get(id)!;
    return v.radius * (id === 'saturn' ? 7 : id === 'sun' ? 4.5 : 5);
  }

  private overviewDistance() { return this.mapDist(30) * 1.7; }

  private updateCamera(dt: number) {
    const focusView = this.focus ? this.bodies.get(this.focus)! : null;
    const targetPos = focusView ? focusView.group.position : new THREE.Vector3();

    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / f.dur);
      const k = easeInOut(f.t);
      const dir = f.from.clone().sub(f.fromTarget).normalize();
      if (!focusView) dir.set(0, 0.48, 0.88).normalize();
      else if (dir.y < 0.15) dir.y = 0.15, dir.normalize();
      const dest = targetPos.clone().addScaledVector(dir, f.dist);
      this.controls.target.lerpVectors(f.fromTarget, targetPos, k);
      // 距离在对数空间插值，避免长距离飞行时“冲过头”
      const d0 = f.from.distanceTo(f.fromTarget), d1 = f.dist;
      const d = Math.exp(THREE.MathUtils.lerp(Math.log(d0), Math.log(d1), k));
      const dirNow = f.from.clone().sub(f.fromTarget).normalize().lerp(dest.clone().sub(targetPos).normalize(), k).normalize();
      this.camera.position.copy(this.controls.target).addScaledVector(dirNow, d);
      if (f.t >= 1) this.fly = null;
    } else if (focusView) {
      // 跟随目标运动
      const delta = focusView.group.position.clone().sub(this.lastFocusPos);
      this.camera.position.add(delta);
      this.controls.target.add(delta);
    }
    if (focusView) this.lastFocusPos.copy(focusView.group.position);
  }

  // ---------- 交互 ----------

  private pick(e: PointerEvent): BodyId | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = [...this.bodies.values()].map((v) => v.mesh);
    const hit = this.raycaster.intersectObjects(meshes, false)[0];
    return (hit?.object.userData.bodyId as BodyId) ?? null;
  }

  private downAt = { x: 0, y: 0 };
  private handleClick(e: PointerEvent) {
    if (Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 5) return;
    const id = this.pick(e);
    if (id) this.onPick(id);
  }

  private handleHover(e: PointerEvent) {
    if (e.buttons === 0) this.downAt = { x: e.clientX, y: e.clientY };
    this.labels.domElement.style.cursor = this.pick(e) ? 'pointer' : 'grab';
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.labels.setSize(w, h);
  }

  // ---------- 主循环 ----------

  update(dt: number) {
    const dDays = this.daysPerSecond * dt;
    this.date = new Date(this.date.getTime() + dDays * 86400_000);

    if (this.scaleT !== this.scaleTarget) {
      // 相机距离随比例同步缩放：聚焦时跟天体半径，总览时跟海王星轨道
      const before = this.focus ? this.bodies.get(this.focus)!.radius : this.overviewDistance();
      this.scaleT += (this.scaleTarget - this.scaleT) * Math.min(1, dt * 2.2);
      if (Math.abs(this.scaleT - this.scaleTarget) < 1e-3) this.scaleT = this.scaleTarget;
      this.applyScale();
      const after = this.focus ? this.bodies.get(this.focus)!.radius : this.overviewDistance();
      if (this.fly) this.fly.dist *= after / before;
      else {
        const off = this.camera.position.clone().sub(this.controls.target).multiplyScalar(after / before);
        this.camera.position.copy(this.controls.target).add(off);
      }
    }

    this.updatePositions();

    // 自转：按真实周期，但限制最大角速度，避免高速时间流逝下的闪烁
    for (const v of this.bodies.values()) {
      const real = (dDays * 24 / v.data.rotationHours) * Math.PI * 2;
      const cap = 0.5 * dt;
      v.mesh.rotation.y += Math.max(-cap, Math.min(cap, real));
      v.halo.scale.setScalar(v.radius * 3.2);
    }

    const sun = this.bodies.get('sun')!;
    this.sunGlow.scale.setScalar(sun.radius * 7);

    // 标签：真实比例下更显眼，聚焦近景时隐藏远处标签以免遮挡
    for (const v of this.bodies.values()) {
      const d = this.camera.position.distanceTo(v.group.position);
      const near = this.focus === v.data.id && d < v.radius * 12;
      (v.label.element as HTMLElement).classList.toggle('hidden', near);
      (v.label.element as HTMLElement).classList.toggle('active', this.focus === v.data.id);
    }

    this.updateCamera(dt);
    this.controls.minDistance = this.focus ? this.bodies.get(this.focus)!.radius * 1.3 : 0.002;
    this.controls.update();

    // 相机抖动只作用于本帧渲染，渲染后复位
    const jolt = new THREE.Vector3();
    if (this.shake > 0.001) {
      const s = this.shake * (this.focus ? this.bodies.get(this.focus)!.radius * 0.05 : 0.4);
      jolt.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
      this.shake *= Math.pow(0.02, dt);
    }
    this.camera.position.add(jolt);
    this.composer.render();
    this.labels.render(this.scene, this.camera);
    this.camera.position.sub(jolt);
  }
}
