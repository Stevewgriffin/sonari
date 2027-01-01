/** The built-in looks of a Song Card. The art is drawn here in code, for this project only. */

/** Page colors keep body text above 7:1 and accents above 4.5:1 on `paper`. */
export const PALETTES = {
  dusk: { label: 'Dusk', about: 'Slate blue fading to warm copper light. Quiet and reflective.', sky: '#22384a', sky2: '#c48f6c', glow: '#f6e3bd', far: '#5b6a74', mid: '#334855', near: '#172730', paper: '#f3eee3', ink: '#1e2a33', soft: '#4d5963', accent: '#7a4f20' },
  linen: { label: 'Linen and brass', about: 'Sonari cream, sand and aged brass. Timeless and warm.', sky: '#cdbb98', sky2: '#f2e7cf', glow: '#fffaea', far: '#b39c72', mid: '#8a6d2b', near: '#4b3719', paper: '#f4eee1', ink: '#1a1510', soft: '#584d3d', accent: '#6d4d1c' },
  rose: { label: 'Garden rose', about: 'Deep rose, blush and soft ivory. Romantic and tender.', sky: '#93404f', sky2: '#ecb5a4', glow: '#fff0df', far: '#c06f74', mid: '#7f3142', near: '#4a1b29', paper: '#f9f0eb', ink: '#33161d', soft: '#664449', accent: '#8c3245' },
  meadow: { label: 'Meadow', about: 'Sage, fern and pale morning light. Fresh and grateful.', sky: '#a5c2b0', sky2: '#f1f2da', glow: '#fffbe6', far: '#86a98a', mid: '#4c7355', near: '#234330', paper: '#f2f3e8', ink: '#1b2a20', soft: '#475a4d', accent: '#2b5c3c' },
  sunlit: { label: 'Sunlit', about: 'Amber, apricot and terracotta. Bright and joyful.', sky: '#e59a48', sky2: '#fbe3ad', glow: '#fff8df', far: '#d07d40', mid: '#a44e27', near: '#5c2717', paper: '#fcf4e3', ink: '#321b10', soft: '#66493a', accent: '#93400f' },
  lake: { label: 'Clear lake', about: 'Lake blue, seafoam and cream. Open and celebratory.', sky: '#2b6f87', sky2: '#b3dad5', glow: '#fefae6', far: '#5a9ca8', mid: '#235c72', near: '#113444', paper: '#eff5f2', ink: '#12272f', soft: '#415961', accent: '#1a5a71' },
}

export const LETTERINGS = {
  classic: { label: 'Classic serif', about: 'Dignified book lettering. Suits memorials and formal occasions.' },
  script: { label: 'Handwritten', about: 'A flowing script for the greeting. Suits romance and close family.' },
}

const W = 1000, H = 1250

/** The same picture every time: numbers from a fixed seed. */
function seeded(seed) {
  let n = seed
  return (min = 0, max = 1) => {
    n = (n * 16807) % 2147483647
    return Math.round((min + (n / 2147483647) * (max - min)) * 10) / 10
  }
}
const many = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('')
const point = (cx, cy, r, degrees) => [cx + r * Math.cos(degrees * Math.PI / 180), cy + r * Math.sin(degrees * Math.PI / 180)].map((n) => Math.round(n * 10) / 10)
const leaf = (x, y, size, turn, fill) => `<path transform="translate(${x} ${y}) rotate(${turn})" d="M0 0C${size * 0.3} ${-size * 0.32} ${size * 0.8} ${-size * 0.26} ${size} 0C${size * 0.8} ${size * 0.26} ${size * 0.3} ${size * 0.32} 0 0Z" fill="${fill}"/>`

function stillWater(c) {
  const r = seeded(41)
  return `${many(46, () => `<circle cx="${r(0, W)}" cy="${r(0, 470)}" r="${r(0.8, 2.8)}" fill="${c.glow}" opacity="${r(0.3, 0.9)}"/>`)}
<circle cx="610" cy="380" r="250" fill="url(#halo)"/><circle cx="610" cy="380" r="86" fill="${c.glow}"/>
<path d="M0 720C140 640 250 610 380 660S610 580 760 640 930 620 1000 600V800H0Z" fill="${c.far}"/>
<path d="M0 770C180 700 330 730 470 745S780 690 1000 735V810H0Z" fill="${c.mid}"/>
<path d="M0 800H1000V1250H0Z" fill="${c.near}"/><path d="M0 800H1000V1250H0Z" fill="url(#water)"/>
${many(26, (i) => { const w = r(30, 150) * (1 - i / 60); return `<rect x="${610 - w / 2 + r(-26, 26)}" y="${818 + i * 14}" width="${w}" height="${r(2, 5)}" rx="2" fill="${c.glow}" opacity="${Math.max(0.12, 0.8 - i * 0.026).toFixed(2)}"/>` })}
${many(17, (i) => { const x = 20 + i * 15 + r(-8, 8), y = r(850, 1010), lean = r(-20, 55); return `<path d="M${x} 1250Q${x + lean * 0.2} ${y + 120} ${x + lean} ${y}" stroke="${c.near}" stroke-width="5" fill="none"/><ellipse cx="${x + lean}" cy="${y}" rx="6" ry="26" transform="rotate(${lean / 3} ${x + lean} ${y})" fill="${c.near}"/>` })}`
}

function candles(c) {
  const r = seeded(77)
  const colors = [c.glow, c.paper, c.far, c.mid]
  return `${many(80, (i) => `<rect x="${r(0, W)}" y="${r(0, 760)}" width="${r(8, 18)}" height="${r(4, 9)}" rx="1.5" transform="rotate(${r(0, 180)} ${r(0, W)} ${r(0, 700)})" fill="${colors[i % 4]}" opacity="${r(0.55, 1)}"/>`)}
${many(7, (i) => { const x = 200 + i * 100, top = [650, 590, 545, 510, 550, 600, 640][i]; return `<circle cx="${x}" cy="${top - 64}" r="105" fill="url(#halo)"/><path d="M${x} ${top - 118}C${x + 30} ${top - 72} ${x + 24} ${top - 30} ${x} ${top - 28}S${x - 30} ${top - 72} ${x} ${top - 118}Z" fill="${c.glow}"/><path d="M${x} ${top - 30}V${top}" stroke="${c.near}" stroke-width="4"/><rect x="${x - 17}" y="${top}" width="34" height="${900 - top}" rx="5" fill="${i % 2 ? c.paper : c.mid}"/>${many(5, (j) => `<path d="M${x - 17} ${top + 34 + j * 56}l34 -20v14l-34 20Z" fill="${i % 2 ? c.far : c.paper}" opacity=".7"/>`)}` })}
<path d="M90 880H910V1250H90Z" fill="${c.near}"/><path d="M90 880H910V960${many(8, (i) => { const x = 910 - (i + 1) * 102.5; return `Q${x + 51} ${i % 2 ? 1010 : 1060} ${x} 960` })}Z" fill="${c.paper}"/>
${many(8, (i) => `<circle cx="${141 + i * 102.5}" cy="1120" r="13" fill="${c.far}"/>`)}`
}

function wreath(cx, cy, radius, c, seed, from = 0, to = 360) {
  const r = seeded(seed)
  const count = Math.round((to - from) / 8)
  return many(count, (i) => {
    const angle = from + i * 8
    const [x, y] = point(cx, cy, radius, angle)
    const size = r(52, 82)
    return leaf(x, y, size, angle + 58, i % 3 ? c.mid : c.near) + leaf(x, y, size * 0.85, angle + 128, i % 2 ? c.far : c.mid) +
      (i % 4 === 0 ? `<circle cx="${point(cx, cy, radius + 26, angle + 3)[0]}" cy="${point(cx, cy, radius + 26, angle + 3)[1]}" r="9" fill="${c.glow}"/>` : '')
  })
}

function twoWreaths(c) {
  const r = seeded(19)
  return `<circle cx="500" cy="590" r="470" fill="url(#halo)"/>
<circle cx="385" cy="590" r="225" fill="none" stroke="${c.near}" stroke-width="5"/>${wreath(385, 590, 225, c, 31)}
<circle cx="615" cy="590" r="225" fill="none" stroke="${c.near}" stroke-width="5"/>${wreath(615, 590, 225, { ...c, mid: c.far, near: c.mid, far: c.paper }, 53)}
<path d="${many(1, () => { const [x1, y1] = point(385, 590, 225, -44), [x2, y2] = point(385, 590, 225, 6); return `M${x1} ${y1}A225 225 0 0 1 ${x2} ${y2}` })}" fill="none" stroke="${c.near}" stroke-width="5"/>${wreath(385, 590, 225, c, 31, -40, 8)}
${many(34, () => `<circle cx="${r(40, 960)}" cy="${r(900, 1230)}" r="${r(3, 9)}" fill="${c.glow}" opacity="${r(0.4, 0.95)}"/>`)}`
}

function laurel(c) {
  const branch = many(15, (i) => {
    const angle = 100 + i * 10.5
    const [x, y] = point(500, 610, 300, angle)
    return leaf(x, y, 104 - i * 2.4, angle + 62, i % 2 ? c.mid : c.near) + leaf(x, y, 92 - i * 2.4, angle + 128, c.far)
  })
  const stem = `<path d="M${point(500, 610, 300, 98).join(' ')}A300 300 0 0 1 ${point(500, 610, 300, 250).join(' ')}" fill="none" stroke="${c.near}" stroke-width="7"/>`
  const star = Array.from({ length: 16 }, (_, i) => point(500, 560, i % 2 ? 44 : i % 4 ? 92 : 172, i * 22.5 - 90).join(' ')).join('L')
  return `${many(36, (i) => `<path d="M500 560L${point(500, 560, 1100, i * 10).join(' ')}L${point(500, 560, 1100, i * 10 + 4).join(' ')}Z" fill="${c.glow}" opacity=".16"/>`)}
<circle cx="500" cy="560" r="330" fill="url(#halo)"/><g>${stem}${branch}</g><g transform="matrix(-1 0 0 1 1000 0)">${stem}${branch}</g>
<path d="M${star}Z" fill="${c.glow}"/><path d="M0 1080C200 1010 340 1050 500 1100S820 1030 1000 1070V1250H0Z" fill="${c.mid}"/><path d="M0 1160C240 1100 520 1190 1000 1130V1250H0Z" fill="${c.near}"/>`
}

function openRoad(c) {
  return `<circle cx="500" cy="560" r="420" fill="url(#halo)"/><circle cx="500" cy="560" r="150" fill="${c.glow}"/>
${many(5, (i) => `<rect x="${[90, 640, 250, 720, 60][i]}" y="${[250, 180, 340, 390, 440][i]}" width="${[260, 300, 180, 210, 150][i]}" height="12" rx="6" fill="${c.glow}" opacity=".5"/>`)}
<path d="M0 650C150 540 270 560 400 630S690 540 1000 620V900H0Z" fill="${c.far}"/>
<path d="M0 760C260 640 420 700 560 730S830 660 1000 740V1000H0Z" fill="${c.mid}"/>
<path d="M0 860C240 780 560 770 1000 850V1250H0Z" fill="${c.near}"/>
<path d="M535 716C590 740 600 765 545 790S395 850 470 910 700 1010 560 1250H230C330 1080 500 1000 395 930S440 800 505 778 540 740 527 717Z" fill="${c.sky2}"/>
${many(9, (i) => { const x = [70, 130, 190, 760, 830, 890, 950, 690, 250][i], y = [905, 880, 900, 890, 915, 875, 905, 870, 868][i], s = [1.3, 1, 0.8, 0.9, 1.3, 1, 1.4, 0.7, 0.6][i]; return `<path d="M${x} ${y}C${x - 34 * s} ${y - 40 * s} ${x - 20 * s} ${y - 120 * s} ${x} ${y - 150 * s}C${x + 20 * s} ${y - 120 * s} ${x + 34 * s} ${y - 40 * s} ${x} ${y}Z" fill="${c.near}"/>` })}`
}

function wildflowers(c) {
  const r = seeded(23)
  return `<circle cx="690" cy="330" r="330" fill="url(#halo)"/>
<path d="M0 1010C260 940 600 1000 1000 930V1250H0Z" fill="${c.far}"/>
${many(19, (i) => {
    const x = 40 + i * 51 + r(-14, 14), top = 420 + Math.abs(9 - i) * 26 + r(-60, 90), lean = r(-70, 70)
    const petals = [c.glow, c.paper, c.sky2][i % 3], center = i % 2 ? c.mid : c.near, size = r(30, 50), kind = i % 3
    const head = kind === 2
      ? many(9, (j) => `<circle cx="${x + lean + (j % 2 ? 10 : -10) * (1 - j / 14)}" cy="${top + j * 19}" r="${6 + j}" fill="${petals}"/>`)
      : many(kind ? 8 : 12, (j) => leaf(x + lean, top, size * (kind ? 1.25 : 1.45), j * (kind ? 45 : 30), petals)) + `<circle cx="${x + lean}" cy="${top}" r="${size * 0.36}" fill="${center}"/>`
    return `<path d="M${x} 1250Q${x} ${top + 320} ${x + lean} ${top}" fill="none" stroke="${i % 2 ? c.mid : c.near}" stroke-width="6"/>${leaf(x, top + 420, 120, -48, i % 2 ? c.mid : c.near)}${leaf(x, top + 500, 110, -132, c.mid)}${head}`
  })}
<path d="M0 1160C300 1090 640 1180 1000 1110V1250H0Z" fill="${c.near}"/>`
}

function fireworks(c) {
  const r = seeded(61)
  const burst = (x, y, size, rays, color) => `<circle cx="${x}" cy="${y}" r="${size}" fill="url(#halo)" opacity=".7"/>` + many(rays, (i) => {
    const turn = i * 360 / rays, long = i % 2 ? size : size * 0.72
    const [x1, y1] = point(x, y, size * 0.2, turn), [x2, y2] = point(x, y, long, turn)
    return `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${color}" stroke-width="6" stroke-linecap="round"/><circle cx="${point(x, y, long + 22, turn)[0]}" cy="${point(x, y, long + 22, turn)[1]}" r="7" fill="${color}"/>`
  })
  return `${many(40, () => `<circle cx="${r(0, W)}" cy="${r(0, 900)}" r="${r(1, 3.4)}" fill="${c.glow}" opacity="${r(0.3, 0.9)}"/>`)}
<path d="M480 1010Q470 720 500 470" stroke="${c.glow}" stroke-width="4" fill="none" opacity=".5"/>
${burst(500, 430, 260, 28, c.glow)}${burst(220, 690, 140, 20, c.sky2)}${burst(790, 720, 165, 22, c.paper)}
<path d="M0 1010C190 960 380 980 560 1000S840 940 1000 985V1250H0Z" fill="${c.mid}"/><path d="M0 1100C260 1030 620 1120 1000 1060V1250H0Z" fill="${c.near}"/>`
}

export const SCENES = {
  water: { label: 'Moon over still water', about: 'Moonlight on a quiet lake with reeds. Suits memorials and tributes.', alt: 'Moonlight reflected on a still lake, with reeds at the shore', draw: stillWater },
  candles: { label: 'Birthday candles', about: 'Lit candles on a cake with paper confetti. Suits birthdays.', alt: 'Lit candles on a birthday cake under falling confetti', draw: candles },
  wreaths: { label: 'Two joined wreaths', about: 'Two leafy rings linked together. Suits weddings and anniversaries.', alt: 'Two leafy wreaths linked together like rings', draw: twoWreaths },
  laurel: { label: 'Laurel and star', about: 'A laurel around a rising star. Suits graduations and achievements.', alt: 'A bright star framed by laurel branches', draw: laurel },
  road: { label: 'Open road', about: 'A road winding toward a low sun. Suits retirement and new chapters.', alt: 'A road winding through hills toward a low sun', draw: openRoad },
  wildflowers: { label: 'Wildflowers', about: 'Tall wildflowers in soft light. Suits thanks, or no occasion at all.', alt: 'Tall wildflowers in soft light', draw: wildflowers },
  fireworks: { label: 'Fireworks', about: 'Fireworks over dark hills. Suits celebrations.', alt: 'Fireworks opening over dark hills', draw: fireworks },
}

const DEFAULTS = {
  'Birthday': ['candles', 'sunlit', 'script'],
  'Anniversary': ['wreaths', 'rose', 'script'],
  'Wedding': ['wreaths', 'linen', 'script'],
  'Graduation': ['laurel', 'lake', 'classic'],
  'Retirement': ['road', 'sunlit', 'classic'],
  'Just Because': ['wildflowers', 'meadow', 'script'],
  'Tribute / Memorial': ['water', 'dusk', 'classic'],
  'Celebration': ['fireworks', 'lake', 'classic'],
}

export function defaultDesign(occasion) {
  const [scene, palette, lettering] = Object.hasOwn(DEFAULTS, occasion) ? DEFAULTS[occasion] : ['wildflowers', 'linen', 'classic']
  return { scene, palette, lettering, art: null, artDirection: '', artDescription: '' }
}

export function drawScene(scene, palette) {
  const c = PALETTES[palette]
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${SCENES[scene].alt}"><defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="${c.sky}"/><stop offset=".72" stop-color="${c.sky2}"/></linearGradient>
<linearGradient id="water" x2="0" y2="1"><stop stop-color="${c.sky2}" stop-opacity=".45"/><stop offset=".7" stop-color="${c.near}" stop-opacity="0"/></linearGradient>
<radialGradient id="halo"><stop stop-color="${c.glow}" stop-opacity=".6"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>${SCENES[scene].draw(c)}</svg>`
}
