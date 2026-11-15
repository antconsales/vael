import type { Patch } from '../shared/protocol.js'
import type { Poly } from './terrain.js'

/**
 * Mappe dipinte. Un mondo è una fila di PANNELLI (dipinti affiancati): per allargarlo
 * basta aggiungerne. Acqua e massi sono poligoni ricalcati sul dipinto, in pixel del
 * dipinto, poi scalati al mondo; un pannello specchiato riusa gli stessi contorni.
 */
export interface Panel {
  /** immagine notturna (e diurna facoltativa) */
  night: string
  day?: string
  /** posizione e larghezza nel mondo */
  x: number
  w: number
  /** dipinto specchiato orizzontalmente */
  mirror: boolean
}

export interface MapDef {
  name: string
  width: number
  height: number
  panels: Panel[]
  /** sopra questa y c'è il cielo: non calpestabile */
  minY: number
  water: Poly[]
  rocks: Poly[]
  /** quinte solo visive (cappelli dei funghi): coprono chi passa dietro, non bloccano.
   *  `base` è la y dove l'oggetto tocca terra: chi sta più in alto (dietro) viene coperto */
  occluders: { poly: Poly; base: number }[]
  patches: Patch[]
}

// ------------------------------------------------------------------ pannello "prato notturno"

const PW = 1671
const PH = 941
/** larghezza e altezza di un pannello nel mondo */
const UW = 1600
const UH = 900
const sx = UW / PW
const sy = UH / PH

/** Contorni dell'acqua dipinta (pixel del dipinto), ricalcati su griglia. */
const MEADOW_WATER: number[][] = [
  // grande stagno in alto, con il lobo a sinistra
  [590, 420, 630, 395, 700, 380, 800, 368, 900, 358, 1000, 348, 1110, 342, 1230, 348, 1270, 370, 1330, 392, 1370, 410, 1400, 435, 1405, 462, 1380, 480, 1330, 490, 1250, 485, 1190, 480, 1110, 485, 1020, 485, 930, 480, 850, 475, 770, 470, 700, 465, 640, 450],
  // stagnetto in mezzo, con le ninfee
  [440, 615, 480, 597, 560, 590, 650, 592, 705, 605, 700, 630, 640, 650, 600, 685, 530, 688, 480, 655, 445, 635],
  // grande stagno in basso a sinistra
  [0, 790, 60, 765, 150, 745, 250, 725, 350, 712, 450, 705, 560, 702, 640, 710, 680, 730, 700, 755, 760, 772, 830, 785, 860, 805, 850, 830, 800, 840, 720, 870, 600, 880, 450, 885, 300, 910, 200, 920, 100, 910, 0, 900],
]

/** Massi, colline viola e gambi dei funghi: solidi. */
const MEADOW_ROCKS: number[][] = [
  // masso grande al centro
  [830, 612, 860, 562, 920, 527, 1000, 515, 1080, 520, 1130, 545, 1160, 590, 1160, 615],
  // masso sopra lo stagno, a sinistra
  [480, 378, 500, 335, 560, 312, 630, 318, 668, 350, 670, 380],
  // massi a sinistra
  [95, 550, 110, 510, 160, 477, 210, 474, 255, 500, 280, 545],
  [10, 560, 25, 530, 60, 517, 100, 527, 115, 560],
  // masso piatto in alto a destra
  [1370, 330, 1400, 268, 1460, 242, 1600, 242, 1640, 270, 1640, 305, 1560, 330],
  // collinetta viola in basso a destra
  [1030, 727, 1080, 692, 1180, 674, 1300, 677, 1390, 702, 1380, 722, 1250, 728],
  // massi in basso
  [800, 941, 805, 850, 860, 815, 940, 808, 1000, 825, 1030, 862, 1000, 941],
  [990, 941, 1010, 882, 1080, 858, 1180, 855, 1260, 880, 1300, 941],
  [330, 941, 380, 905, 500, 890, 620, 900, 700, 941],
  // gambi dei funghi
  [135, 322, 150, 268, 185, 260, 210, 322],
  [85, 306, 95, 262, 125, 262, 130, 306],
  [1595, 452, 1605, 382, 1640, 372, 1655, 452],
]

/** Cappelli dei funghi raggiungibili da dietro: poligono e y del piede del gambo. */
const MEADOW_OCCLUDERS: { poly: number[]; base: number }[] = [
  { poly: [1505, 345, 1520, 315, 1570, 300, 1640, 298, 1671, 305, 1671, 368, 1640, 375, 1655, 452, 1595, 452, 1605, 375, 1530, 366], base: 452 },
  { poly: [1335, 318, 1350, 305, 1375, 302, 1392, 315, 1375, 322, 1372, 345, 1360, 345, 1358, 322], base: 345 },
]

const MEADOW_LAND: [number, number, number][] = [
  // piante-lampada
  [130, 430, 70],
  [588, 285, 50],
  [800, 690, 60],
  [1050, 770, 60],
  [1600, 600, 60],
  [1320, 300, 50],
  // prati aperti
  [320, 560, 80],
  [720, 555, 60],
  [1250, 620, 80],
  [460, 460, 60],
  [1500, 520, 60],
  [250, 340, 55],
]
const MEADOW_LOTUS: [number, number, number][] = [
  [830, 420, 45],
  [1040, 445, 60],
  [1250, 462, 45],
  [560, 625, 35],
  [250, 830, 55],
  [610, 840, 40],
]

/** Porta un pannello nel mondo, all'ascissa `ox`, eventualmente specchiato. */
function place(ox: number, mirror: boolean) {
  const X = (px: number) => ox + (mirror ? UW - px * sx : px * sx)
  const poly = (pts: number[]): Poly => pts.map((v, i) => (i % 2 === 0 ? X(v) : v * sy))
  return {
    water: MEADOW_WATER.map(poly),
    rocks: MEADOW_ROCKS.map(poly),
    occluders: MEADOW_OCCLUDERS.map((o) => ({ poly: poly(o.poly), base: o.base * sy })),
    patches: [
      ...MEADOW_LAND.map(([x, y, r]) => ({ x: X(x), y: y * sy, r: r * sx, water: false })),
      ...MEADOW_LOTUS.map(([x, y, r]) => ({ x: X(x), y: y * sy, r: r * sx, water: true })),
    ] as Patch[],
  }
}

/**
 * Il prato: il dipinto e la sua immagine speculare affiancati (il bordo combacia per
 * costruzione). Provvisorio finché non ci sono altri pannelli dipinti.
 */
function meadow(n = 2): MapDef {
  const order = Array.from({ length: n }, (_, i) => i % 2 === 1)
  const parts = order.map((m, i) => place(i * UW, m))
  return {
    name: n === 2 ? 'meadow-2' : `meadow-${n}`,
    width: UW * order.length,
    height: UH,
    panels: order.map((mirror, i) => ({ night: '/assets/plate-night.webp', x: i * UW, w: UW, mirror })),
    minY: 250 * sy,
    water: parts.flatMap((p) => p.water),
    rocks: parts.flatMap((p) => p.rocks),
    occluders: parts.flatMap((p) => p.occluders),
    patches: parts.flatMap((p) => p.patches),
  }
}

export const MEADOW: MapDef = meadow()
/** F1 (solo misure): lo stesso prato con n pannelli affiancati, per misurare il costo di un mondo più largo */
export function meadowWide(n: number): MapDef {
  return meadow(n)
}
export const MAPS: Record<string, MapDef> = { [MEADOW.name]: MEADOW }
