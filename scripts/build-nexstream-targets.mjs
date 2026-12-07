import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const packDir = path.join(root, 'public', 'data', 'titles')
const episodeDir = path.join(root, 'public', 'data', 'episodes')
const mapPath = path.join(root, 'public', 'data', 'providers', 'tmdb-ids.json')
const outPath = path.join(root, 'config', 'nexstream-audit-targets.json')
const reportPath = path.join(root, 'reports', 'NEXSTREAM_TARGETS.md')

const args = new Set(process.argv.slice(2))
const onlyIdsArg = process.argv.find((arg) => arg.startsWith('--ids='))
const onlyIds = onlyIdsArg
  ? new Set(onlyIdsArg.slice('--ids='.length).split(',').map((value) => value.trim()).filter(Boolean))
  : null
const moviesArg = process.argv.find((arg) => arg.startsWith('--movies='))
const tvArg = process.argv.find((arg) => arg.startsWith('--tv='))
const all = args.has('--all')
const movieLimit = all ? Infinity : moviesArg ? Math.max(0, Number(moviesArg.split('=')[1]) || 0) : 8
const tvLimit = all ? Infinity : tvArg ? Math.max(0, Number(tvArg.split('=')[1]) || 0) : 8

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return fallback
  }
}

const mapFile = await readJson(mapPath, { titles: {} })
const map = mapFile.titles && typeof mapFile.titles === 'object' ? mapFile.titles : {}
const titles = {}
for (const file of (await readdir(packDir)).filter((name) => /^pack-\d+\.json$/.test(name)).sort()) {
  const records = JSON.parse(await readFile(path.join(packDir, file), 'utf8'))
  for (const record of records) titles[record.id] = record
}

const skipped = []
const candidates = []

for (const [titleId, mapping] of Object.entries(map).sort(([a], [b]) => a.localeCompare(b))) {
  if (onlyIds && !onlyIds.has(titleId)) continue
  const title = titles[titleId]
  if (!title) {
    skipped.push({ titleId, reason: 'catalogue record not found' })
    continue
  }
  if (title.moderationStatus !== 'SAFE') {
    skipped.push({ titleId, reason: `moderation status ${title.moderationStatus ?? 'unknown'}` })
    continue
  }
  if (mapping.mediaType !== 'movie' && mapping.mediaType !== 'tv') {
    skipped.push({ titleId, reason: `unsupported mediaType ${mapping.mediaType ?? 'unknown'}` })
    continue
  }
  if (!Number.isSafeInteger(mapping.tmdbId) || mapping.tmdbId <= 0) {
    skipped.push({ titleId, reason: 'invalid TMDB id' })
    continue
  }
  candidates.push({ titleId, title, mapping })
}

const targets = []
const generated = []

for (const candidate of candidates) {
  if (candidate.mapping.mediaType === 'movie') {
    if (generated.filter((entry) => entry.mediaType === 'movie').length >= movieLimit) continue
    targets.push({
      titleId: candidate.titleId,
      label: `${candidate.title.title} (${candidate.title.year ?? '—'})`,
      mediaType: 'movie',
      tmdbId: candidate.mapping.tmdbId,
    })
    generated.push({ ...candidate.mapping, titleId: candidate.titleId, title: candidate.title.title, year: candidate.title.year, episode: null })
    continue
  }

  if (generated.filter((entry) => entry.mediaType === 'tv').length >= tvLimit) continue
  const episodeFile = await readJson(path.join(episodeDir, `${candidate.titleId}.json`), null)
  const seasons = Array.isArray(episodeFile?.seasons) ? episodeFile.seasons : []
  let first = null
  for (const season of seasons) {
    if (!Number.isSafeInteger(season.season) || season.season <= 0) continue
    const episode = (Array.isArray(season.episodes) ? season.episodes : []).find(
      (entry) => Number.isSafeInteger(entry.number) && entry.number > 0,
    )
    if (episode) {
      first = { season: season.season, episode: episode.number, title: episode.title ?? null }
      break
    }
  }
  if (!first) {
    skipped.push({ titleId: candidate.titleId, reason: 'no 1-based season/episode in the published episode data' })
    continue
  }
  targets.push({
    titleId: candidate.titleId,
    label: `${candidate.title.title} (${candidate.title.year ?? '—'}) — S${first.season} E${first.episode}`,
    mediaType: 'tv',
    tmdbId: candidate.mapping.tmdbId,
    season: first.season,
    episode: first.episode,
  })
  generated.push({ ...candidate.mapping, titleId: candidate.titleId, title: candidate.title.title, year: candidate.title.year, episode: first })
}

await mkdir(path.dirname(outPath), { recursive: true })
await mkdir(path.dirname(reportPath), { recursive: true })
await writeFile(outPath, `${JSON.stringify(targets, null, 2)}\n`)

const report = `# NexStream audit targets\n\nGenerated: ${new Date().toISOString()}\n\n- Source map: \`public/data/providers/tmdb-ids.json\`\n- Targets generated: ${targets.length} (${targets.filter((target) => target.mediaType === 'movie').length} movie, ${targets.filter((target) => target.mediaType === 'tv').length} TV)\n- Skipped: ${skipped.length}\n\nNo provider key is written to this file or report. The audit script builds the embed URL from the environment at runtime and redacts it from written evidence.\n\n| Title id | Type | TMDB id | Season | Episode | Label |\n| --- | --- | ---: | ---: | ---: | --- |\n${targets
  .map(
    (target) =>
      `| \`${target.titleId}\` | ${target.mediaType} | ${target.tmdbId} | ${target.season ?? '—'} | ${target.episode ?? '—'} | ${target.label} |`,
  )
  .join('\n')}\n\n## Skipped\n\n${skipped.map((entry) => `- \`${entry.titleId}\`: ${entry.reason}`).join('\n') || '- None.'}\n`
await writeFile(reportPath, report)
console.log(`NexStream targets: ${targets.length} generated (${targets.filter((target) => target.mediaType === 'movie').length} movie, ${targets.filter((target) => target.mediaType === 'tv').length} TV), ${skipped.length} skipped`)
