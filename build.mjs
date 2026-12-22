import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { build } from 'esbuild'
import sharp from 'sharp'
const test = process.argv.includes('--preview')
const summitPreview = process.argv.includes('--summit')
if (test || summitPreview) await mkdir('.playtest', { recursive: true })
const images = {}
for (const name of ['boot', 'field', 'path', 'stone', 'slabs', 'hero', 'bracing-hand', 'fall', 'hades']) {
  const input = sharp('art/' + name + '.png')
  const data = await input.webp({ quality: 94, effort: 4 }).toBuffer()
  images[name] = 'data:image/webp;base64,' + data.toString('base64')
}
const face = (await readFile('assets/cinzel.ttf')).toString('base64')
const licenses = await Promise.all(
  ['assets/OFL.txt', 'node_modules/three/LICENSE'].map((path) => readFile(path, 'utf8')),
)
const result = await build({
  entryPoints: [test ? 'test/preview.ts' : 'src/main.ts'],
  define: { SUMMIT_PREVIEW: String(summitPreview) },
  minify: true,
  bundle: true,
  write: false,
  target: 'es2021',
  format: 'iife',
  legalComments: 'none',
  charset: 'utf8',
})
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const site = `https://${(await readFile('CNAME', 'utf8')).trim()}/`
const imagePath = 'assets/sisyphus.jpg'
const { width, height } = await sharp(imagePath).metadata()
const imageAlt = 'Sisyphus pushes a massive boulder up a dirt path through golden wheat.'
const description = 'A six-key game about getting a stone up a hill. The first thing to learn is how to take a step. The second is how to stand still.'
const socialDescription = 'One must imagine Sisyphus QWOPy'
const html = `<!doctype html><html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:url" content="${site}">
<meta property="og:title" content="Sisyphus">
<meta property="og:description" content="${socialDescription}">
<meta property="og:image" content="${site}${imagePath}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="${width}">
<meta property="og:image:height" content="${height}">
<meta property="og:image:alt" content="${imageAlt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Sisyphus">
<meta name="twitter:description" content="${socialDescription}">
<meta name="twitter:image" content="${site}${imagePath}">
<meta name="twitter:image:alt" content="${imageAlt}">
<title>Sisyphus</title><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Ccircle cx='32' cy='32' r='31' fill='%23201b20'/%3E%3Cpath d='M10 48L54 26M19 33A14 14 0 1 1 42 23A14 14 0 0 1 19 33' stroke='%23edb55d' stroke-width='4' fill='none'/%3E%3C/svg%3E">
<style>@font-face{font-family:Cinzel;font-weight:400 900;src:url(data:font/ttf;base64,${face})}html,body,canvas{margin:0;display:block;width:100%;height:100%;overflow:hidden;background:#161218}body{color:#efcc86;font:18px Georgia,serif}canvas{touch-action:none;outline:none;user-select:none}#error{margin:auto;position:absolute;inset:25%;text-align:center;line-height:1.5}</style>
</head><body><canvas id="game" role="application" tabindex="0" aria-label="Sisyphus. Push rock to top of hill. Q and P raise left and right legs. W and O extend legs. Hold E and I to grip the rock with the left and right hands. Grip low and drive with a planted leg. Release to lower each hand."></canvas><noscript>Enable JavaScript to play Sisyphus.</noscript>
<!-- ${licenses.join('\n').replaceAll('--', '—')} -->
<script>const ART=${JSON.stringify(images)};\n${script}</script></body></html>`
const output = test ? '.playtest/show.html' : summitPreview ? '.playtest/summit.html' : 'index.html'
await writeFile(output, html)
console.log((html.length / 1048576).toFixed(2) + ' MiB')
