import type { BodyId } from '../../data/planets';
import type { Score } from '../score';
import { buildMars } from './mars';
import { buildVenus } from './venus';

const builders: Partial<Record<BodyId, () => Score>> = {
  mars: buildMars,
  venus: buildVenus,
};

const cache = new Map<BodyId, Score>();

export function getScore(id: BodyId): Score | null {
  if (cache.has(id)) return cache.get(id)!;
  const b = builders[id];
  if (!b) return null;
  const s = b();
  cache.set(id, s);
  return s;
}
