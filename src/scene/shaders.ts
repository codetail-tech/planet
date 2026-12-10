import * as THREE from 'three';

const NOISE = /* glsl */ `
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float vnoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z);
  }
  float fbm(vec3 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 6; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return s;
  }
`;

/** 星云与银河的天空球 */
export function nebulaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uA: { value: new THREE.Color('#1b2a5e') },
      uB: { value: new THREE.Color('#8a6a4a') },
      uIntensity: { value: 0.5 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uA;
      uniform vec3 uB;
      uniform float uIntensity;
      varying vec3 vDir;
      ${NOISE}
      void main() {
        #include <logdepthbuf_fragment>
        vec3 d = normalize(vDir);
        // 银道面与黄道面约成 60°
        vec3 n = normalize(vec3(0.75, 0.5, 0.43));
        float h = dot(d, n);
        float band = exp(-h * h / 0.035);
        float cloud = fbm(d * 2.6);
        float fine = fbm(d * 7.0 + 4.0);
        float lanes = smoothstep(0.48, 0.72, fbm(d * 11.0 + 9.0));
        vec3 col = uA * pow(cloud, 2.2) * 0.9;
        col += uB * band * pow(fine, 1.6) * 1.3 * (1.0 - lanes * 0.75);
        col += uB * band * 0.04;
        gl_FragColor = vec4(col * uIntensity, 1.0);
      }`,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

/** 最终调色：分离色调、对比、饱和度、暗角、色差、胶片颗粒、闪光 */
export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uShadow: { value: new THREE.Color(0, 0, 0) },
    uTintAmt: { value: 0.2 },
    uContrast: { value: 1 },
    uSaturation: { value: 1 },
    uVignette: { value: 0.5 },
    uGrain: { value: 0.04 },
    uFlash: { value: new THREE.Color(0, 0, 0) },
    uAberration: { value: 0.0015 },
    uTime: { value: 0 },
    uAspect: { value: 1.6 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uTint, uShadow, uFlash;
    uniform float uTintAmt, uContrast, uSaturation, uVignette, uGrain, uAberration, uTime, uAspect;
    varying vec2 vUv;
    float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 dir = vUv - 0.5;
      float r = length(dir * vec2(uAspect, 1.0)) / uAspect * 1.6;
      vec3 c;
      c.r = texture2D(tDiffuse, vUv + dir * uAberration * r).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv - dir * uAberration * r).b;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSaturation);
      c = (c - 0.5) * uContrast + 0.5;
      // 分离色调：高光偏 tint，暗部抬入 shadow
      c = mix(c, c * uTint * 1.15, uTintAmt * smoothstep(0.0, 0.8, l));
      c += uShadow * (1.0 - smoothstep(0.0, 0.35, l)) * 0.22;
      c += uFlash * (1.0 - r * 0.6);
      float vig = smoothstep(1.15, 0.25, r);
      c *= mix(1.0, vig, uVignette);
      c += (rand(vUv * 937.0 + fract(uTime) * 61.0) - 0.5) * uGrain;
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
};
