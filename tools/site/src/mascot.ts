export type Mood = 'ready' | 'claimed' | 'blocked' | 'stale' | 'done';

interface Pose {
  legs: string;
  /** Drawn behind the body. */
  arms: string;
  /** Eyes, brows, mouth and anything held. */
  front: string;
}

const LEGS = 'M76 172V204H68M124 172V204H132';
const SMILE = 'M86 138Q100 162 114 138Z';

/** Open eyes, looking `dx`,`dy` away from straight ahead. */
function eyes(dx: number, dy: number): string {
  return [73, 127]
    .map(
      (x) =>
        `<ellipse cx="${x}" cy="114" rx="13" ry="16" fill="#fff"/>` +
        `<ellipse cx="${x + dx}" cy="${114 + dy}" rx="8" ry="10" fill="#171b2e"/>` +
        `<circle cx="${x + dx + 3}" cy="${109 + dy}" r="3" fill="#fff"/>`,
    )
    .join('');
}

const line = (d: string, width = 5, fill = 'none') =>
  `<path d="${d}" fill="${fill}" stroke="#171b2e" stroke-width="${width}"/>`;

const card = (at: string, ink: string, color: string) =>
  `<g transform="${at}"><rect x="-30" y="-21" width="60" height="42" rx="7" fill="#fff" stroke="#171b2e" stroke-width="3"/><path d="${ink}" fill="none" stroke="${color}" stroke-width="6"/></g>`;

const hands = (d: string) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="17"/>`;

const POSES: Record<Mood, Pose> = {
  ready: {
    legs: LEGS,
    arms: 'M36 132L14 152M164 124L188 86',
    front: eyes(0, 2) + line(SMILE, 5, '#8a1f3d'),
  },
  claimed: {
    legs: LEGS,
    arms: 'M36 136Q16 172 54 174M164 136Q184 172 146 174',
    front:
      eyes(0, 5) +
      line('M89 133Q100 144 111 133') +
      card('translate(100 173) scale(1.15)', 'M-18 -8H10M-18 7H-2', '#5566f0') +
      hands('M54 174H64M136 174H146'),
  },
  blocked: {
    legs: LEGS,
    arms: 'M36 134L18 164M164 134L182 164',
    front: eyes(-4, 5) + line('M60 95L80 89M140 95L120 89') + line('M88 149Q100 138 112 149'),
  },
  stale: {
    legs: 'M76 176L64 204H50M124 176L136 204H150',
    arms: 'M36 132L14 154M164 132L186 154',
    front:
      line('M61 114Q73 124 85 114M115 114Q127 124 139 114', 6) +
      line('M95 146Q100 150 105 146') +
      '<path d="M166 34H180L166 50H180M184 4H194L184 16H194" fill="none" stroke="#ffc53d" stroke-width="5"/>',
  },
  done: {
    legs: LEGS,
    arms: 'M36 122L12 84M164 122L186 84',
    front:
      line('M61 118Q73 102 85 118M115 118Q127 102 139 118', 6) +
      line('M84 136Q100 166 116 136Z', 5, '#8a1f3d') +
      card('translate(178 58) rotate(12)', 'M-13 0L-4 9L14 -9', '#0e8f68') +
      hands('M188 84h0.01'),
  },
};

/** Boardy, whose hair is the three columns of the project icon. Pass a label unless text says it. */
export function mascot(mood: Mood, label?: string): string {
  const pose = POSES[mood];
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg class="mascot" ${a11y} viewBox="0 0 200 220"><g stroke-linecap="round" stroke-linejoin="round"><path d="${pose.legs}" fill="none" stroke="currentColor" stroke-width="20"/><path d="${pose.arms}" fill="none" stroke="currentColor" stroke-width="17"/><rect x="28" y="42" width="144" height="136" rx="40" fill="currentColor"/><rect x="46" y="22" width="32" height="62" rx="10" fill="#2fbf8f"/><rect x="84" y="14" width="32" height="50" rx="10" fill="#ffc53d"/><rect x="122" y="24" width="32" height="54" rx="10" fill="#f2607d"/><ellipse cx="51" cy="138" rx="9" ry="6" fill="#ff9db0"/><ellipse cx="149" cy="138" rx="9" ry="6" fill="#ff9db0"/>${pose.front}</g></svg>`;
}
