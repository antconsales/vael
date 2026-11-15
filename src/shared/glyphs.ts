/**
 * Glifi delle note: ogni grado della scala ha un segno fisso, uguale nello stream e nella biblioteca,
 * così chi guarda impara a riconoscere le "parole". Segmenti in un riquadro 10x10.
 */
export const GLYPHS: number[][][] = [
  [[0, 5, 10, 5]],
  [[5, 0, 5, 10]],
  [[0, 10, 5, 0, 10, 10]],
  [[0, 0, 5, 10, 10, 0]],
  [[0, 5, 5, 0, 10, 5, 5, 10, 0, 5]],
  [[0, 0, 10, 10], [10, 0, 0, 10]],
  [[0, 8, 3, 2, 6, 8, 9, 2]],
  [[0, 2, 10, 2], [0, 8, 10, 8]],
  [[5, 0, 5, 10], [0, 5, 10, 5]],
  [[0, 10, 0, 0, 10, 0, 10, 10]],
]

/** Il glifo come percorso SVG (riquadro 10x10). */
export function glyphPath(d: number): string {
  const g = GLYPHS[((d % GLYPHS.length) + GLYPHS.length) % GLYPHS.length]
  return g.map((l) => 'M' + l.join(' ').replace(/(\S+) (\S+)/g, '$1,$2').split(' ').join(' L')).join(' ')
}
