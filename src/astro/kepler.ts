import type { Elements } from '../data/planets';

const DEG = Math.PI / 180;
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
const MS_PER_CENTURY = 36525 * 86400_000;

/** 从 J2000 起算的儒略世纪数 */
export function centuriesSinceJ2000(date: Date): number {
  return (date.getTime() - J2000_MS) / MS_PER_CENTURY;
}

/** 解开普勒方程 M = E − e·sinE（牛顿迭代），角度均为弧度 */
function solveKepler(M: number, e: number): number {
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 12; i++) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-10) break;
  }
  return E;
}

function wrapPi(x: number): number {
  x = (x + Math.PI) % (2 * Math.PI);
  if (x < 0) x += 2 * Math.PI;
  return x - Math.PI;
}

export interface OrbitState {
  a: number; e: number; I: number; w: number; O: number; M: number; // 弧度（a 为 AU）
}

export function orbitAt(el: Elements, rate: Elements, T: number): OrbitState {
  const a = el[0] + rate[0] * T;
  const e = el[1] + rate[1] * T;
  const I = (el[2] + rate[2] * T) * DEG;
  const L = (el[3] + rate[3] * T) * DEG;
  const varpi = (el[4] + rate[4] * T) * DEG;
  const O = (el[5] + rate[5] * T) * DEG;
  return { a, e, I, w: varpi - O, O, M: wrapPi(L - varpi) };
}

/**
 * 黄道坐标（AU）。x 指向春分点，z 指向黄道北极。
 * 若给出 E（偏近点角）则用它代替由 M 求出的值，用于绘制整条轨道。
 */
export function eclipticPosition(o: OrbitState, Eoverride?: number): [number, number, number] {
  const E = Eoverride ?? solveKepler(o.M, o.e);
  const xp = o.a * (Math.cos(E) - o.e);
  const yp = o.a * Math.sqrt(1 - o.e * o.e) * Math.sin(E);
  const cw = Math.cos(o.w), sw = Math.sin(o.w);
  const cO = Math.cos(o.O), sO = Math.sin(o.O);
  const cI = Math.cos(o.I), sI = Math.sin(o.I);
  const x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp;
  const y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp;
  const z = (sw * sI) * xp + (cw * sI) * yp;
  return [x, y, z];
}
