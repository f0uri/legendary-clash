export type RandomResult = [number, number];

/** Mulberry32: deterministic PRNG whose complete state fits in an unsigned integer. */
export function nextRandom(state: number): RandomResult {
  const nextState = (state + 0x6d2b79f5) >>> 0;
  let value = nextState;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return [((value ^ (value >>> 14)) >>> 0) / 4_294_967_296, nextState];
}

export function randomInt(state: number, minInclusive: number, maxInclusive: number): [number, number] {
  const [value, nextState] = nextRandom(state);
  return [minInclusive + Math.floor(value * (maxInclusive - minInclusive + 1)), nextState];
}

export function shuffle<T>(items: readonly T[], state: number): [T[], number] {
  const result = [...items];
  let nextState = state;
  for (let index = result.length - 1; index > 0; index -= 1) {
    const [random, advancedState] = nextRandom(nextState);
    nextState = advancedState;
    const swapIndex = Math.floor(random * (index + 1));
    const current = result[index];
    const other = result[swapIndex];
    if (current !== undefined && other !== undefined) {
      result[index] = other;
      result[swapIndex] = current;
    }
  }
  return [result, nextState];
}
