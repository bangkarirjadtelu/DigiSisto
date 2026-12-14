import type { Position } from '@/types/workforce';

export function summarizePositions(positions: Position[]) {
  const quota = positions.reduce((sum, p) => sum + (p.active ? p.quota : 0), 0);
  const filled = positions.reduce((sum, p) => sum + (p.active ? p.filled : 0), 0);
  return { quota, filled, vacant: quota - filled, rate: quota ? Math.round(filled / quota * 100) : 0 };
}
