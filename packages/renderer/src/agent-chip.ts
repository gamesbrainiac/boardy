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

/** WCAG relative luminance of an sRGB colour given as 0..255 channels. */
function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

/** Luminance bounds: light-theme colours stay dark enough for white chip text (>= 4.5:1),
 * dark-theme colours stay light enough for dark chip text and to read as a rail on dark surfaces. */
const LIGHT_MAX_LUMINANCE = 0.17;
const DARK_MIN_LUMINANCE = 0.26;

const themed = new Map<string, { light: string; dark: string }>();

/**
 * The agent's thread colour for each theme: the hashed hue, with lightness clamped so the
 * colour keeps contrast against its theme (white text in light, dark text in dark).
 */
export function agentColors(agentId: string): { light: string; dark: string } {
  const cached = themed.get(agentId);
  if (cached) return cached;
  // Hues are spread over 30..290 degrees: the red-to-magenta band stays reserved for the
  // blocked and critical-path colours.
  const h = 30 + (agentHue(agentId) * 260) / 360;
  let lightL = 0.46;
  while (lightL > 0.1 && luminance(hslToRgb(h, 0.62, lightL)) > LIGHT_MAX_LUMINANCE) lightL -= 0.01;
  let darkL = 0.6;
  while (darkL < 0.95 && luminance(hslToRgb(h, 0.75, darkL)) < DARK_MIN_LUMINANCE) darkL += 0.01;
  const rgb = (c: [number, number, number]) => `rgb(${c[0]} ${c[1]} ${c[2]})`;
  const out = { light: rgb(hslToRgb(h, 0.62, lightL)), dark: rgb(hslToRgb(h, 0.75, darkL)) };
  themed.set(agentId, out);
  return out;
}

/**
 * `ref` callback that sets the agent colour properties through the CSSOM: `--chip-color` (the
 * hashed colour) and `--agent-light` / `--agent-dark` (the clamped thread colours). A
 * `style="..."` attribute (which Lit's `styleMap` emits on first render) is blocked by a
 * nonce-based `style-src`; CSSOM property writes are not. An undefined agent clears them, so a
 * recycled node never keeps a previous agent's colour.
 */
export function chipColorRef(agent: string | undefined): (el?: Element) => void {
  return (el) => {
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
    if (agent === undefined) {
      for (const p of ['--chip-color', '--agent-light', '--agent-dark']) el.style.removeProperty(p);
      return;
    }
    const { light, dark } = agentColors(agent);
    el.style.setProperty('--chip-color', agentColor(agent));
    el.style.setProperty('--agent-light', light);
    el.style.setProperty('--agent-dark', dark);
  };
}
