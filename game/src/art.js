// Ember & Tide — card art, painted in code. Each card's `art` recipe names a
// silhouette; this module turns it into a small inline SVG scene: a graded
// sky, a moon or lantern glow, layered hills or waves, and the creature or
// spell shape in near-black with one accent of suit colour. No image files,
// so the game loads offline and every card is legible at thumbnail size.

const SHAPES = {
  imp: 'M50 78 L38 52 Q36 34 50 30 Q64 34 62 52 L50 78 M42 34 L30 20 L46 28 M58 34 L70 20 L54 28 M44 58 Q50 64 56 58',
  hound: 'M18 72 Q22 54 40 50 L62 48 Q78 46 84 34 L88 52 Q80 60 68 60 L64 74 L56 74 L54 62 L36 62 L32 74 L24 74 Z M80 36 L92 30 L86 44',
  golem: 'M34 80 L36 44 Q36 30 50 28 Q64 30 64 44 L66 80 L56 80 L54 62 L46 62 L44 80 Z M36 46 L22 62 L30 68 L38 56 M64 46 L78 62 L70 68 L62 56',
  phoenix: 'M50 82 Q44 60 50 44 Q56 60 50 82 M50 50 Q28 30 14 34 Q30 52 48 58 M50 50 Q72 30 86 34 Q70 52 52 58 M50 44 Q46 32 54 26 Q58 36 50 44',
  bolt: 'M56 12 L30 54 L46 54 L38 88 L72 42 L54 42 Z',
  rain: 'M26 30 L20 52 M44 24 L38 48 M62 30 L56 54 M78 22 L72 44 M34 58 L28 78 M54 60 L48 82 M72 58 L66 78',
  sprite: 'M50 30 Q62 30 62 44 Q62 58 50 58 Q38 58 38 44 Q38 30 50 30 M42 58 Q40 74 30 80 Q44 80 48 68 M58 58 Q60 74 70 80 Q56 80 52 68 M34 40 Q22 34 16 40 Q26 48 36 46 M66 40 Q78 34 84 40 Q74 48 64 46',
  reef: 'M24 82 Q20 56 34 48 Q30 32 44 28 Q46 16 56 22 Q68 16 70 32 Q84 40 78 58 Q86 70 80 82 Z M40 58 Q44 52 48 58 M58 64 Q62 58 66 64',
  serpent: 'M16 78 Q34 58 30 44 Q27 30 44 28 Q64 26 66 40 Q68 52 54 54 Q44 55 46 46 M66 40 L82 32 L78 48 M30 44 Q18 40 14 48',
  crystal: 'M50 14 L66 44 L58 84 L42 84 L34 44 Z M50 14 L50 84 M34 44 L66 44 M42 84 L50 44 L58 84',
  wave: 'M8 62 Q24 40 40 58 Q52 72 66 54 Q80 38 94 56 L94 84 L8 84 Z M14 44 Q28 28 42 40',
  sprout: 'M50 84 L50 48 M50 52 Q34 52 28 34 Q46 34 50 48 M50 44 Q66 44 72 26 Q54 26 50 40 M34 84 Q50 76 66 84',
  bear: 'M28 80 Q22 52 38 44 Q36 30 48 28 Q60 30 62 42 Q80 46 78 66 Q77 78 66 80 L60 68 L40 68 L34 80 Z M40 30 Q34 20 28 26 Q32 34 40 34 M60 30 Q66 20 72 26 Q68 34 60 34',
  oak: 'M46 84 L48 56 Q30 50 26 34 Q34 18 50 22 Q66 18 74 34 Q70 50 52 56 L54 84 Z M48 62 Q36 58 30 66 M52 62 Q64 58 70 66',
  dancer: 'M50 24 Q58 24 58 32 Q58 40 50 40 Q42 40 42 32 Q42 24 50 24 M50 40 Q44 56 30 62 M50 40 Q58 54 72 50 M46 58 Q40 74 28 80 M54 58 Q62 72 76 74',
  roc: 'M50 76 Q42 56 50 40 Q58 56 50 76 M50 48 Q24 24 8 28 Q24 50 48 56 M50 48 Q76 24 92 28 Q76 50 52 56 M50 40 L58 30 L46 30 Z',
  lantern: 'M38 26 L62 26 L68 44 Q68 66 50 70 Q32 66 32 44 Z M42 26 Q50 16 58 26 M50 70 L50 80 M40 80 L60 80 M50 38 Q56 46 50 54 Q44 46 50 38',
};

function stars(seedText) {
  let hash = 0;
  for (const ch of seedText) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const dots = [];
  for (let i = 0; i < 14; i += 1) {
    hash = (hash * 1103515245 + 12345) >>> 0;
    const x = 4 + (hash % 92);
    const y = 4 + ((hash >>> 8) % 40);
    const r = 0.7 + ((hash >>> 16) % 10) / 9;
    dots.push(`<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" fill="#ffffff" opacity="0.55"/>`);
  }
  return dots.join('');
}

export function cardArtSvg(card, uid) {
  const { sky, shape, accent } = card.art;
  const gid = `sky-${uid}`;
  const path = SHAPES[shape] ?? SHAPES.lantern;
  const stroked = ['rain', 'crystal'].includes(shape);
  return `<svg viewBox="0 12 100 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[0]}"/>
    </linearGradient></defs>
    <rect width="100" height="100" fill="url(#${gid})"/>
    ${stars(card.id)}
    <circle cx="78" cy="20" r="9" fill="${accent}" opacity="0.85"/>
    <circle cx="78" cy="20" r="15" fill="${accent}" opacity="0.18"/>
    <path d="M0 84 Q25 74 50 82 Q75 90 100 80 L100 100 L0 100 Z" fill="#0b0e14" opacity="0.55"/>
    <path d="${path}" fill="${stroked ? 'none' : '#10131c'}" stroke="${accent}" stroke-width="2.4"
      stroke-linecap="round" stroke-linejoin="round" opacity="0.96"/>
    <path d="M0 92 Q30 86 55 91 Q80 96 100 90 L100 100 L0 100 Z" fill="#07090f" opacity="0.8"/>
  </svg>`;
}

// The table backdrop: a lantern-lit harbour at dusk, drawn once as SVG and
// stretched behind the board. Pure decoration, pointer-events off.
export function backdropSvg() {
  return `<svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#131a2e"/><stop offset="0.55" stop-color="#1d2440"/>
        <stop offset="0.78" stop-color="#3a2b4a"/><stop offset="1" stop-color="#141020"/>
      </linearGradient>
      <radialGradient id="lamp" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ffd98a" stop-opacity="0.9"/>
        <stop offset="0.35" stop-color="#ffb347" stop-opacity="0.35"/>
        <stop offset="1" stop-color="#ffb347" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="1280" height="720" fill="url(#dusk)"/>
    <circle cx="1090" cy="110" r="46" fill="#f4ead2"/>
    <circle cx="1072" cy="98" r="40" fill="#131a2e" opacity="0.55"/>
    ${[90, 240, 420, 640, 860, 1180].map((x, i) => `<circle cx="${x}" cy="${40 + (i % 3) * 34}" r="2" fill="#fff" opacity="0.7"/>`).join('')}
    <path d="M0 520 Q200 470 420 505 Q700 548 960 500 Q1140 470 1280 505 L1280 720 L0 720 Z" fill="#0d1120"/>
    <path d="M0 585 Q260 545 540 578 Q860 615 1280 565 L1280 720 L0 720 Z" fill="#090d18"/>
    ${[150, 390, 640, 890, 1130].map((x, i) => `
      <circle cx="${x}" cy="${468 + (i % 2) * 26}" r="86" fill="url(#lamp)"/>
      <rect x="${x - 3}" y="${478 + (i % 2) * 26}" width="6" height="86" fill="#05070d"/>
      <rect x="${x - 13}" y="${452 + (i % 2) * 26}" width="26" height="34" rx="7" fill="#1a1206" stroke="#ffb347" stroke-width="2"/>
      <circle cx="${x}" cy="${469 + (i % 2) * 26}" r="8" fill="#ffd98a"/>`).join('')}
    <ellipse cx="640" cy="660" rx="560" ry="120" fill="#ffb347" opacity="0.06"/>
  </svg>`;
}
