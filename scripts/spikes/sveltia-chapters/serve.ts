// Serves the spike CMS (config.yml next to this file + the installed Sveltia bundle) at
// http://localhost:5174/. Sveltia's "Work with Local Repository" only works on localhost.
// Throwaway: delete this folder once the spike's findings are written into the spec.
import fs from 'fs'
import http from 'http'
import path from 'path'

const PORT = Number(process.env.PORT || 5174)
const HERE = __dirname
const BUNDLE = path.join(process.cwd(), 'node_modules', '@sveltia', 'cms', 'dist', 'sveltia-cms.js')

const INDEX = `<!doctype html>
<html lang="zh">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Sveltia spike · chapters</title>
    <link href="config.yml" type="text/yaml" rel="cms-config-url" />
  </head>
  <body>
    <script src="sveltia-cms.js"></script>
  </body>
</html>
`

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0]
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(INDEX)
  } else if (url === '/config.yml') {
    res.writeHead(200, { 'Content-Type': 'text/yaml; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(fs.readFileSync(path.join(HERE, 'config.yml')))
  } else if (url === '/sveltia-cms.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(fs.readFileSync(BUNDLE))
  } else {
    res.writeHead(404).end()
  }
})

server.listen(PORT, () => console.log(`[spike] Sveltia at http://localhost:${PORT}/`))
