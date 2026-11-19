/**
 * 极简静态服务：把 C:\temp\cz-hist 下的各版本按 /v1 /v2 ... 路径挂出来
 *
 * 为什么必须起 HTTP 而不是 file://：
 *   这些历史版本用 js/mock/loader.js 走 document.write 注入题库，
 *   Chrome 在 file:// 下会拦截 document.write 的脚本加载 → 页面空白。
 *
 * 用法：node samples/serve-history.js [port]
 */
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

const PORT = Number(process.argv[2] || 9900)
const ROOT = 'C:/temp/cz-hist'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
}

http.createServer((req, res) => {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0])

  // 根路径列出可用版本
  if (urlPath === '/' || urlPath === '/index.json') {
    const dirs = fs.existsSync(ROOT)
      ? fs.readdirSync(ROOT).filter(d => fs.statSync(path.join(ROOT, d)).isDirectory())
      : []
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(dirs))
    return
  }

  // /v1/... → C:\temp\cz-hist\v1\...
  const parts = urlPath.split('/').filter(Boolean)
  if (!parts.length) { res.writeHead(404); res.end('not found'); return }
  const ver = parts[0]
  const rest = parts.slice(1).join('/') || 'index.html'
  const file = path.join(ROOT, ver, rest)

  // 防目录穿越
  const normalized = path.normalize(file)
  if (!normalized.startsWith(path.normalize(ROOT))) {
    res.writeHead(403); res.end('forbidden'); return
  }

  if (!fs.existsSync(normalized) || fs.statSync(normalized).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('404 ' + rest)
    return
  }

  const ext = path.extname(normalized).toLowerCase()
  const type = MIME[ext] || 'application/octet-stream'
  const data = fs.readFileSync(normalized)
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': data.length,
    'Cache-Control': 'no-store',
  })
  res.end(data)
}).listen(PORT, '127.0.0.1', () => {
  console.log('history server: http://127.0.0.1:' + PORT + '/v1/ ...')
})
