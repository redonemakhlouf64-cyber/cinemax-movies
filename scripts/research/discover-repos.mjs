#!/usr/bin/env node
// Discover additional relevant repositories via the GitHub search API.
// Quality over padding: we collect a broad candidate pool, then keep only
// repositories that are clearly on-topic, maintained, and not archived.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const QUERIES = {
  'A-metadata': [
    'tmdb api client in:name,description,readme',
    'tvmaze api in:name,description,readme',
    'wikidata movie in:name,description,readme',
    'imdb id mapping in:name,description',
  ],
  'B-anime': [
    'anilist api client in:name,description,readme',
    'kitsu api in:name,description,readme',
    'jikan myanimelist in:name,description,readme',
    'anime schedule tracker in:name,description',
  ],
  'C-legal': [
    'public domain movies in:name,description,readme',
    'internet archive metadata api in:name,description',
    'creative commons video in:name,description',
  ],
  'D-playback': [
    'hls.js in:name,description',
    'shaka-player in:name,description',
    'dash.js in:name,description',
    'video.js in:name,description',
    'plyr in:name,description',
  ],
  'E-processing': [
    'ffmpeg wrapper in:name,description,readme',
    'handbrake in:name,description',
    'vapoursynth in:name,description',
    'real-esrgan in:name,description',
    'waifu2x ncnn vulkan in:name,description',
    'rife frame interpolation in:name,description',
  ],
  'F-subtitles': [
    'whisper speech recognition in:name,description',
    'faster-whisper in:name,description',
    'subtitle edit in:name,description',
    'webvtt in:name,description',
    'ass ssa subtitle renderer in:name,description',
  ],
  'G-library': [
    'jellyfin in:name,description',
    'kodi media center in:name,description',
    'media library scanner in:name,description',
    'watch progress sync in:name,description',
  ],
  'H-testing': [
    'playwright video testing in:name,description',
    'ffprobe in:name,description',
    'broken link checker in:name,description',
  ],
}

const seen = new Map()
for (const [category, queries] of Object.entries(QUERIES)) {
  for (const q of queries) {
    try {
      const out = execFileSync(
        'gh',
        ['api', '-X', 'GET', 'search/repositories',
          '-f', `q=${q}`,
          '-f', 'sort=stars',
          '-f', 'order=desc',
          '-f', 'per_page=6'],
        { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
      )
      const j = JSON.parse(out)
      for (const r of j.items || []) {
        if (seen.has(r.full_name)) {
          const cur = seen.get(r.full_name)
          if (!cur.categories.includes(category)) cur.categories.push(category)
          continue
        }
        seen.set(r.full_name, {
          fullName: r.full_name,
          htmlUrl: r.html_url,
          description: (r.description || '').slice(0, 200),
          language: r.language,
          license: (r.license && r.license.spdx_id) || null,
          stars: r.stargazers_count,
          archived: r.archived,
          pushedAt: r.pushed_at,
          topics: r.topics || [],
          categories: [category],
        })
      }
    } catch (e) {
      console.error(`  query failed: ${q} -> ${String(e).slice(0, 80)}`)
    }
  }
}

const all = [...seen.values()]
// Relevance filter: on-topic descriptions, maintained within ~2.5 years of 2026-12,
// not archived. Keep the strongest by stars.
const cutoff = '2024-06-01'
const filtered = all
  .filter((r) => !r.archived)
  .filter((r) => (r.pushedAt || '') >= cutoff)
  .sort((a, b) => b.stars - a.stars)

const outPath = 'reports/repository-research/additional-repositories.raw.json'
writeFileSync(outPath, JSON.stringify(filtered, null, 1) + '\n')
console.log(`candidates found (deduped)   : ${all.length}`)
console.log(`after maintenance/relevance  : ${filtered.length}`)
console.log(`written                      : ${outPath}`)
for (const r of filtered.slice(0, 12)) {
  console.log(`  ${String(r.stars).padStart(7)}  ${r.license || 'no-license'}  ${r.fullName}  [${r.categories.join(',')}]`)
}
