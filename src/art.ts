import * as T from 'three'
declare const ART: Record<string, string>
export type Painting = HTMLCanvasElement
export function paper(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
export function texture(c: Painting) {
  const m = new T.CanvasTexture(c)
  m.colorSpace = T.SRGBColorSpace
  m.anisotropy = 4
  return m
}
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
export const smooth = (a: number, b: number, x: number) => {
  let v = clamp((x - a) / (b - a))
  return v * v * (3 - 2 * v)
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export async function paintings() {
  const entries = await Promise.all(
    Object.entries(ART).map(async ([name, url]) => {
      const im = new Image()
      im.src = url
      await im.decode()
      const canvas = paper(im.width, im.height),
        ctx = canvas.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(im, 0, 0)
      if (['hero', 'slabs', 'hades', 'field', 'boot'].includes(name)) {
        // Key only the background connected to a canvas edge. Keep the ivory tunic intact.
        const pix = ctx.getImageData(0, 0, im.width, im.height),
          p = pix.data,
          w = im.width,
          h = im.height
        const dark = name === 'hades',
          q = new Int32Array(w * h),
          seen = new Uint8Array(w * h)
        let n = 0
        function visit(i: number) {
          if (seen[i] || i < 0 || i >= seen.length) return
          seen[i] = 1
          let k = 4 * i
          const v = dark ? Math.max(p[k], p[k + 1], p[k + 2]) : 255 - Math.min(p[k], p[k + 1], p[k + 2])
          if (v < (dark ? 12 : 42)) {
            q[n++] = i
            p[k + 3] = 0
          } else if (!dark && v < 92) p[k + 3] = Math.round((255 * (v - 42)) / 50)
        }
        for (let i = 0; i < w; i++) {
          visit(i)
          visit(w * (h - 1) + i)
        }
        for (let i = 0; i < n; i++) {
          let j = q[i]
          visit(j + 1)
          visit(j - 1)
          visit(j + w)
          visit(j - w)
        }
        if (name === 'hero' || name === 'field')
          for (let j = 0; j < p.length; j += 4) {
            if ((j / 4 / w < 320 || name === 'field') && Math.min(p[j], p[j + 1], p[j + 2]) > 215)
              p[j + 3] = 0
          }
        ctx.putImageData(pix, 0, 0)
      }
      return [name, canvas] as const
    }),
  )
  await document.fonts.load('700 64px Cinzel')
  return Object.fromEntries(entries) as Record<string, Painting>
}
export function tablet(image: Painting, right: boolean) {
  const c = paper(880, 885),
    ctx = c.getContext('2d')!
  ctx.drawImage(image, right ? 897 : 0, 0, 877, 886, 0, 0, 880, 885)
  // Freshly exposed stone keeps the grain of the surrounding face.
  const cut = paper(c.width, c.height).getContext('2d')!
  cut.drawImage(c, 0, 0)
  cut.globalCompositeOperation = 'lighter'
  cut.fillStyle = '#5e574d'
  cut.fillRect(0, 0, c.width, c.height)
  // Fitting a line to maxWidth also scales a pattern fill in some browsers.
  // Fit the glyphs first, then lay the grain over them in tablet coordinates.
  const letters = paper(c.width, c.height).getContext('2d')!
  const mid = right ? 407 : 402
  ctx.textBaseline = letters.textBaseline = 'middle'
  ctx.lineJoin = letters.lineJoin = 'round'
  letters.lineWidth = 1.5
  function carve(
    word: string,
    x: number,
    y: number,
    size: number,
    align: CanvasTextAlign = 'center',
    max = 660,
  ) {
    ctx.font = letters.font = '700 ' + size + 'px Cinzel,serif'
    ctx.textAlign = letters.textAlign = align
    // The upper wall of each cut is in shadow and its lower lip catches light.
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(219, 202, 179, 0.35)'
    ctx.strokeText(word, x + 1, y + 2, max)
    ctx.lineWidth = 6
    ctx.strokeStyle = '#241e1d'
    ctx.strokeText(word, x - 2, y - 3.5, max)
    letters.strokeText(word, x, y, max)
    letters.fillText(word, x, y, max)
  }
  if (!right) {
    for (const [i, line] of ['PUSH ROCK', 'TO TOP OF', 'HILL'].entries()) {
      carve(line, mid, 271 + i * 126, 94)
    }
  } else {
    for (const [i, [keys, desc]] of [
      ['Q/P', 'Raise Legs'],
      ['W/O', 'Extend Legs'],
      ['E/I', 'Grip Rock'],
    ].entries()) {
      const y = 253 + i * 137
      carve(keys, mid - 177, y, 80, 'center', 176)
      carve('–', mid - 62, y, 55)
      carve(desc, mid - 8, y, 61, 'left', 365)
    }
  }
  letters.globalCompositeOperation = 'source-in'
  letters.drawImage(cut.canvas, 0, 0)
  ctx.drawImage(letters.canvas, 0, 0)
  return texture(c)
}
