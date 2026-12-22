import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const summit = process.argv.includes('--summit')
const port = Number(process.env.PORT || (summit ? 4174 : 4173))
const file = summit ? './.playtest/summit.html' : './index.html'
createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  const image = path === '/assets/sisyphus.jpg'
  if (!image && !['/', '/index.html'].includes(path)) {
    res.writeHead(404)
    res.end()
    return
  }
  try {
    const page = await readFile(new URL(image ? './assets/sisyphus.jpg' : file, import.meta.url))
    res.writeHead(200, { 'Content-Type': image ? 'image/jpeg' : 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(page)
  } catch {
    res.writeHead(503)
    res.end('Run npm run build first.')
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
