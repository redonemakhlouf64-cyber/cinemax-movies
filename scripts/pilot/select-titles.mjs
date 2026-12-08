import { readFileSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const packDir = path.join(root, 'public', 'data', 'titles')
const episodeDir = path.join(root, 'public', 'data', 'episodes')
const outPath = path.join(root, 'config', 'pilot-100-title-candidates.json')
const reportPath = path.join(root, 'reports', 'PILOT_100_SELECTION.md')

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const titles = []
for (const file of (await readdir(packDir)).filter((name) => /^pack-\d+\.json$/.test(name)).sort()) {
  titles.push(...JSON.parse(await readFile(path.join(packDir, file), 'utf8')))
}

const byName = new Map()
for (const title of titles) {
  for (const value of [title.title, title.originalTitle]) {
    const key = normalize(value)
    if (!key) continue
    if (!byName.has(key)) byName.set(key, [])
    byName.get(key).push(title)
  }
}

function episodeInfo(titleId) {
  try {
    const data = JSON.parse(readFileSync(path.join(episodeDir, `${titleId}.json`), 'utf8'))
    const seasons = Array.isArray(data.seasons) ? data.seasons : []
    const first = seasons
      .flatMap((season) => (Array.isArray(season.episodes) ? season.episodes.map((episode) => ({ ...episode, season: season.season })) : []))
      .find((episode) => Number.isSafeInteger(episode.season) && episode.season > 0 && Number.isSafeInteger(episode.number) && episode.number > 0)
    if (!first) return null
    return {
      seasonCount: seasons.filter((season) => Number.isSafeInteger(season.season) && season.season > 0).length,
      season: first.season,
      episode: first.number,
      episodeTitle: first.title ?? null,
      episodeYear: first.year ?? null,
    }
  } catch {
    return null
  }
}

function findEntry(names, year, types) {
  const candidates = []
  for (const name of names) {
    const key = normalize(name)
    if (!key) continue
    for (const title of byName.get(key) ?? []) {
      if (types?.length && !types.includes(title.type)) continue
      candidates.push(title)
    }
  }
  const unique = [...new Map(candidates.map((entry) => [entry.id, entry])).values()]
  const exactYear = unique.filter((entry) => !year || Math.abs(Number(entry.year) - Number(year)) <= 1)
  const pool = exactYear.length ? exactYear : unique
  pool.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
  return pool[0] ?? null
}

const specs = {
  narrative_movies: {
    count: 35,
    types: ['movie'],
    entries: [
      [['Modern Times'], 1936], [['The Wizard of Oz'], 1939], [['Casablanca'], 1942],
      [['Bicycle Thieves', 'Ladri di biciclette'], 1948], [['Seven Samurai', '七人の侍'], 1954],
      [['12 Angry Men'], 1957], [['Pather Panchali', 'পথের পাঁচালী'], 1955], [['Psycho'], 1960],
      [['2001: A Space Odyssey'], 1968], [['The Good, the Bad and the Ugly', 'Il buono, il brutto, il cattivo'], 1966],
      [['Breathless', 'À bout de souffle'], 1960], [['The Godfather'], 1972], [['Jaws'], 1975],
      [['Taxi Driver'], 1976], [['Ali: Fear Eats the Soul', 'Angst essen Seele auf'], 1974],
      [['Solaris', 'Солярис'], 1972], [['Back to the Future'], 1985],
      [['Cinema Paradiso', 'Nuovo Cinema Paradiso'], 1988], [['Do the Right Thing'], 1989],
      [['The Shining'], 1980], [['Pulp Fiction'], 1994], [['Jurassic Park'], 1993],
      [['Clueless'], 1995], [['The Dark Knight'], 2008], [['City of God', 'Cidade de Deus'], 2002],
      [["Pan's Labyrinth", 'El laberinto del fauno'], 2006], [['The Hurt Locker'], 2008],
      [['Mad Max: Fury Road'], 2015], [['Moonlight'], 2016], [['Parasite', '기생충'], 2019],
      [['The Grand Budapest Hotel'], 2014], [['Get Out'], 2017],
      [['Portrait of a Lady on Fire', 'Portrait de la jeune fille en feu'], 2019],
      [['Everything Everywhere All at Once'], 2022], [['Oppenheimer'], 2023],
      [['Anatomy of a Fall', "Anatomie d'une chute"], 2023], [['RRR', 'రౌద్రం రణం రుధిరం'], 2022],
      [['Talk to Me'], 2023], [['The Black Book'], 2023], [['Barbie'], 2023],
      [['Farewell My Concubine', '霸王别姬'], 1993], [['Hero', '英雄'], 2002],
    ],
  },
  documentaries: {
    count: 5,
    types: ['movie'],
    entries: [
      [['A Trip to Infinity'], 2022], [['To End All War: Oppenheimer & the Atomic Bomb'], 2023],
      [['The Trapped 13: How We Survived The Thai Cave', '13 หมูป่า: เรื่องเล่าจากในถ้ำ'], 2022],
      [['Ordinary Men: The "Forgotten Holocaust"', 'Ganz normale Männer - Der "vergessene Holocaust"'], 2022],
      [['Harry Potter 20th Anniversary: Return to Hogwarts'], 2022],
      [['Jodie Foster, Hollywood Under the Skin', 'Jodie Foster : Hollywood dans la peau'], 2021],
      [['Héctor El Father: Conocerás la verdad'], 2018], [['Jackass Forever'], 2022],
    ],
  },
  tv_series: {
    count: 20,
    types: ['series'],
    requireEpisodes: true,
    entries: [
      [['Breaking Bad'], 2008], [['Game of Thrones'], 2011], [['Stranger Things'], 2016],
      [['The Walking Dead'], 2010], [['Friends'], 1994], [['Sherlock'], 2010],
      [['Chernobyl'], 2019], [['The Boys'], 2019], [['Dexter'], 2006],
      [['Better Call Saul'], 2015], [['The Office'], 2005], [['Peaky Blinders'], 2013],
      [['True Detective'], 2014], [['The Last of Us'], 2023], [['Black Mirror'], 2011],
      [['Lost'], 2004], [['Prison Break'], 2005], [['The Crown'], 2016],
      [['Dark'], 2017], [['Money Heist', 'La casa de papel'], 2017],
      [['The Big Bang Theory'], 2007], [['How I Met Your Mother'], 2005],
      [['Mad Men'], 2007], [['The Sopranos'], 1999], [['The Wire'], 2002],
    ],
  },
  cartoons: {
    count: 10,
    types: ['series'],
    requireEpisodes: true,
    entries: [
      [['Rick and Morty'], 2013], [['The Simpsons'], 1989], [['Arcane: League of Legends'], 2021],
      [['Avatar: The Last Airbender'], 2005], [['South Park'], 1997], [['Family Guy'], 1999],
      [['Invincible'], 2021], [['Futurama'], 1999], [['BoJack Horseman'], 2014],
      [['Gravity Falls'], 2012], [['Archer'], 2009], [['Love, Death & Robots'], 2019],
    ],
  },
  international_dramas: {
    count: 10,
    types: ['series'],
    requireEpisodes: true,
    entries: [
      [['Squid Game', '오징어 게임'], 2021], [['Aspirants'], 2021],
      [['Scam 1992: The Harshad Mehta Story'], 2020], [['Alice in Borderland', '今際の国のアリス'], 2020],
      [['King the Land', '킹더랜드'], 2023], [['Leyla ile Mecnun'], 2011],
      [['Sacred Games'], 2018], [['Mirzapur'], 2018], [['All of Us Are Dead', '지금 우리 학교는'], 2022],
      [['Paranormal', 'ما وراء الطبيعة'], 2020], [['The Family Man'], 2019], [['Panchayat'], 2020],
      [['Kota Factory'], 2019], [['Paatal Lok'], 2020], [['Asur'], 2020],
      [['The Glory', '더 글로리'], 2022], [['My Brilliant Friend', "L'amica geniale"], 2018],
      [['Borgen'], 2010], [['The Rain'], 2018], [['Yeh Meri Family'], 2018],
    ],
  },
  anime_series: {
    count: 10,
    types: ['anime'],
    animeFormats: ['TV', 'ONA', 'OVA', 'SPECIAL'],
    entries: [
      [['Death Note', 'DEATH NOTE'], 2006], [['My Hero Academia', '僕のヒーローアカデミア'], 2016],
      [['One-Punch Man', 'ワンパンマン'], 2015], [['ONE PIECE'], 1999], [['Naruto', 'NARUTO -ナルト-'], 2002],
      [['Sword Art Online', 'ソードアート・オンライン'], 2012], [['Mob Psycho 100', 'モブサイコ100'], 2016],
      [['Assassination Classroom', '暗殺教室'], 2015], [['Your lie in April', '四月は君の嘘'], 2014],
      [['Naruto: Shippuden', 'NARUTO -ナルト- 疾風伝'], 2007], [['ERASED', '僕だけがいない街'], 2016],
      [['HAIKYU!!', 'ハイキュー!!'], 2014], [['SPY x FAMILY', 'SPY×FAMILY'], 2022],
      [['Kaguya-sama: Love is War', 'かぐや様は告らせたい～天才たちの恋愛頭脳戦～'], 2019], [['Dr. STONE', 'Dr.STONE'], 2019],
    ],
  },
  anime_movies: {
    count: 5,
    types: ['anime'],
    animeFormats: ['MOVIE'],
    entries: [
      [['A Silent Voice', '聲の形'], 2016], [['Your Name.', '君の名は。'], 2016],
      [['Wolf Children', 'おおかみこどもの雨と雪'], 2012], [['The Girl Who Leapt Through Time', '時をかける少女'], 2006],
      [['Perfect Blue', 'パーフェクトブルー'], 1997], [['Akira'], 1988],
      [['Millennium Actress', '千年女優'], 2001],
    ],
  },
  mixed: {
    count: 5,
    types: ['movie', 'series', 'anime'],
    entries: [
      [['Crouching Tiger, Hidden Dragon', '臥虎藏龍'], 2000],
      [['The Battle of Algiers', 'La battaglia di Algeri'], 1966],
      [['My Brilliant Friend', "L'amica geniale"], 2018],
      [['Empresses in the Palace', '甄嬛传'], 2011],
      [['Akira'], 1988],
      [['Millennium Actress', '千年女優'], 2001],
      [['Borgen'], 2010],
    ],
  },
}

const selected = []
const used = new Set()
const missing = []
const skipped = []

for (const [bucket, spec] of Object.entries(specs)) {
  let picked = 0
  for (const [names, year] of spec.entries) {
    if (picked >= spec.count) break
    const entry = findEntry(names, year, spec.types)
    if (!entry) {
      missing.push({ bucket, title: names[0], year, reason: 'no strict catalogue match' })
      continue
    }
    if (used.has(entry.id)) {
      skipped.push({ bucket, title: names[0], year, reason: `already selected as ${entry.id}` })
      continue
    }
    if (spec.animeFormats && !spec.animeFormats.includes(entry.animeFormat)) {
      skipped.push({ bucket, title: names[0], year, reason: `anime format ${entry.animeFormat ?? 'unknown'} not in ${spec.animeFormats.join('/')}` })
      continue
    }
    const episodes = spec.requireEpisodes ? episodeInfo(entry.id) : null
    if (spec.requireEpisodes && !episodes) {
      skipped.push({ bucket, title: names[0], year, reason: 'no published 1-based season/episode' })
      continue
    }
    used.add(entry.id)
    selected.push({
      bucket,
      cinemax_id: entry.id,
      title: entry.title,
      original_title: entry.originalTitle ?? null,
      content_type: entry.type,
      country: Array.isArray(entry.countries) && entry.countries.length ? entry.countries.join('; ') : null,
      language: entry.language ?? null,
      release_year: entry.year ?? null,
      genres: entry.genres ?? [],
      source_id: entry.sourceId ?? null,
      imdb_id: entry.imdbId ?? null,
      anilist_id: entry.anilistId ?? null,
      mal_id: entry.idMal ?? null,
      anime_format: entry.animeFormat ?? null,
      season_count: episodes?.seasonCount ?? (entry.type === 'anime' ? 0 : null),
      tested_season: episodes?.season ?? null,
      tested_episode: episodes?.episode ?? null,
      tested_episode_title: episodes?.episodeTitle ?? null,
      tested_episode_year: episodes?.episodeYear ?? null,
      has_published_episode_data: Boolean(episodes),
      existing_playback_source: false,
      errors: [],
    })
    picked += 1
  }
  if (picked < spec.count) {
    missing.push({ bucket, title: `bucket shortfall`, reason: `selected ${picked}/${spec.count}` })
  }
}

await mkdir(path.dirname(outPath), { recursive: true })
await mkdir(path.dirname(reportPath), { recursive: true })
await writeFile(outPath, `${JSON.stringify({ generatedAt: new Date().toISOString(), count: selected.length, titles: selected, missing, skipped }, null, 2)}\n`)
const byType = selected.reduce((acc, entry) => { acc[entry.content_type] = (acc[entry.content_type] ?? 0) + 1; return acc }, {})
const report = `# CINEMAX 100-title playback pilot — selection\n\nGenerated: ${new Date().toISOString()}\n\n- Selected unique titles: **${selected.length}/100**\n- Types: ${Object.entries(byType).map(([type, count]) => `${count} ${type}`).join(', ')}\n- Buckets: ${Object.entries(specs).map(([bucket, spec]) => `${selected.filter((entry) => entry.bucket === bucket).length}/${spec.count} ${bucket}`).join(', ')}\n- Missing/shortfalls: ${missing.length}\n- Skipped duplicates/invalid: ${skipped.length}\n\n| # | Bucket | CINEMAX id | Type | Year | Country | Language | Title | Original title | Season | Episode |\n| ---: | --- | --- | --- | ---: | --- | --- | --- | --- | ---: | ---: |\n${selected.map((entry, index) => `| ${index + 1} | ${entry.bucket} | \`${entry.cinemax_id}\` | ${entry.content_type} | ${entry.release_year ?? '—'} | ${entry.country ?? '—'} | ${entry.language ?? '—'} | ${entry.title} | ${entry.original_title ?? '—'} | ${entry.tested_season ?? '—'} | ${entry.tested_episode ?? '—'} |`).join('\n')}\n\n## Missing or shortfalls\n\n${missing.length ? missing.map((entry) => `- ${entry.bucket}: ${entry.title} (${entry.year ?? '—'}) — ${entry.reason}`).join('\n') : '- None.'}\n\n## Skipped\n\n${skipped.length ? skipped.map((entry) => `- ${entry.bucket}: ${entry.title} (${entry.year ?? '—'}) — ${entry.reason}`).join('\n') : '- None.'}\n\nNo TMDB id, episode, season, or provider result is invented in this file. Episodes shown here come from the published CINEMAX episode dataset and are verified against TMDB in the next step.\n`
await writeFile(reportPath, report)
console.log(`Selected ${selected.length}/100; missing ${missing.length}; skipped ${skipped.length}`)
for (const entry of selected) console.log(`${entry.bucket}\t${entry.cinemax_id}\t${entry.content_type}\t${entry.release_year}\t${entry.title}`)
if (missing.length) console.log('\nMISSING:', missing)
