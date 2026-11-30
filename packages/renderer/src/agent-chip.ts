/** Deterministic agent chip helpers: no DOM, no Lit, unit-testable in Node. */

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** 32-bit FNV-1a over the UTF-8 bytes of `text`, as an unsigned integer. */
export function fnv1a(text: string): number {
  let hash = FNV_OFFSET;
  for (const byte of new TextEncoder().encode(text)) {
    hash = Math.imul(hash ^ byte, FNV_PRIME) >>> 0;
  }
  return hash;
}

export function agentHue(agentId: string): number {
  return fnv1a(agentId) % 360;
}

/** Chip background; saturation and lightness are fixed so white text stays readable. */
export function agentColor(agentId: string): string {
  return `hsl(${agentHue(agentId)} 55% 40%)`;
}

/** Up to two characters: first letters of the first two segments, or the first two of one. */
export function initials(agentId: string): string {
  const parts = agentId.split(/[^\p{L}\p{N}]+/u).filter((p) => p !== '');
  const [first, second] = parts;
  if (first === undefined) return '?';
  const chars = second === undefined ? [...first].slice(0, 2) : [[...first][0], [...second][0]];
  return chars.join('').toUpperCase();
}

/**
 * `ref` callback that sets `--chip-color` through the CSSOM. A `style="..."` attribute (which
 * Lit's `styleMap` emits on first render) is blocked by a nonce-based `style-src`; CSSOM
 * property writes are not.
 */
export function chipColorRef(agent: string): (el?: Element) => void {
  return (el) => {
    if (el instanceof HTMLElement) el.style.setProperty('--chip-color', agentColor(agent));
  };
}
