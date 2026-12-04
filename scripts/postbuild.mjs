import { readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const dist = path.resolve('dist')
const base = `/${(process.env.BASE_PATH || '/').replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/')
const origin = (process.env.SITE_URL || 'https://redonemakhlouf64-cyber.github.io').replace(/\/+$/, '')
const siteUrl = `${origin}${base}`

const redirectPage = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>CINEMAX — Redirecting</title>
    <meta name="robots" content="noindex" />
    <style>
      html,body{margin:0;height:100%;background:#080A0F;color:#F5F3EE;font-family:Helvetica,Arial,sans-serif;display:grid;place-items:center}
      .m{text-align:center;letter-spacing:.3em;font-size:12px;color:#9299A6}
      .l{margin-top:18px;width:80px;height:1px;background:#252B35;position:relative;overflow:hidden}
      .l::after{content:"";position:absolute;inset:0;background:#D6B77A;animation:p 1.4s infinite cubic-bezier(.65,0,.35,1)}
      @keyframes p{0%{transform:scaleX(0)}50%{transform:scaleX(1)}100%{transform:scaleX(0);transform-origin:right}}
    </style>
    <script>
      (function () {
        var base = ${JSON.stringify(base)};
        var target = window.location.pathname + window.location.search + window.location.hash;
        try { sessionStorage.setItem('cinemax-redirect', target); } catch (e) {}
        window.location.replace(base);
      })();
    </script>
  </head>
  <body><div class="m">CINEMAX<div class="l"></div></div></body>
</html>
`

await writeFile(path.join(dist, '404.html'), redirectPage)
await writeFile(path.join(dist, '.nojekyll'), '')

async function packIds(folder) {
  const dir = path.join(dist, 'data', folder)
  const files = (await readdir(dir)).filter((file) => file.endsWith('.json') && file !== 'index.json').sort()
  const ids = []
  for (const file of files) {
    const items = JSON.parse(await readFile(path.join(dir, file), 'utf8'))
    for (const item of items) if (item?.id) ids.push(item.id)
  }
  return ids
}

const [titleIds, personIds] = await Promise.all([packIds('titles'), packIds('people')])
const today = new Date().toISOString().slice(0, 10)

function urlEntry(loc, changefreq = 'weekly', priority = '0.6') {
  return `  <url><loc>${loc}</loc><lastmod>${today}</lastmod><changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`
}

const pages = [
  ['', 'daily', '1.0'],
  ['browse', 'daily', '0.9'],
  ['movies', 'weekly', '0.9'],
  ['television', 'weekly', '0.9'],
  ['anime', 'weekly', '0.8'],
  ['people', 'weekly', '0.8'],
  ['about', 'monthly', '0.4'],
]

const sitemapFiles = []
let index = 0
async function writeSitemap(kind, entries) {
  index += 1
  const name = `sitemap-${kind}-${index}.xml`
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`
  await writeFile(path.join(dist, name), body)
  sitemapFiles.push(name)
}

await writeSitemap('pages', pages.map(([slug, freq, priority]) => urlEntry(`${siteUrl}${slug}`, freq, priority)))

const chunkSize = 45000
for (let offset = 0; offset < titleIds.length; offset += chunkSize) {
  const entries = titleIds.slice(offset, offset + chunkSize).map((id) => urlEntry(`${siteUrl}title/${id}`, 'monthly', '0.7'))
  await writeSitemap('titles', entries)
}
for (let offset = 0; offset < personIds.length; offset += chunkSize) {
  const entries = personIds.slice(offset, offset + chunkSize).map((id) => urlEntry(`${siteUrl}person/${id}`, 'monthly', '0.5'))
  await writeSitemap('people', entries)
}

const sitemapIndex = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapFiles
  .map((name) => `  <sitemap><loc>${siteUrl}${name}</loc><lastmod>${today}</lastmod></sitemap>`)
  .join('\n')}\n</sitemapindex>\n`
await writeFile(path.join(dist, 'sitemap.xml'), sitemapIndex)
await writeFile(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}sitemap.xml\n`)

console.log(`postbuild: base=${base} sitemaps=${sitemapFiles.length} titles=${titleIds.length} people=${personIds.length}`)
