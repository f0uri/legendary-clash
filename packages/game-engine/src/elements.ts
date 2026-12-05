import type { Element } from '@legendary/contracts';

export interface ElementAdvantage {
  from: Element;
  to: Element;
  multiplier: number;
}

export const DEFAULT_ELEMENT_ADVANTAGES: ElementAdvantage[] = [
  { from: 'fire', to: 'nature', multiplier: 1.25 },
  { from: 'fire', to: 'ice', multiplier: 1.25 },
  { from: 'water', to: 'fire', multiplier: 1.25 },
  { from: 'nature', to: 'water', multiplier: 1.25 },
  { from: 'lightning', to: 'water', multiplier: 1.25 },
  { from: 'ice', to: 'nature', multiplier: 1.25 },
  { from: 'earth', to: 'lightning', multiplier: 1.25 },
  { from: 'dark', to: 'light', multiplier: 1.25 },
  { from: 'light', to: 'dark', multiplier: 1.25 },
  { from: 'arcane', to: 'dark', multiplier: 1.2 },
];

export function elementMultiplier(
  from: Element,
  to: Element,
  advantages: readonly ElementAdvantage[] = DEFAULT_ELEMENT_ADVANTAGES,
): number {
  if (from === to) return 1;
  return advantages.find((entry) => entry.from === from && entry.to === to)?.multiplier ?? 1;
}
