/**
 * Range-capable local media fixture for browser tests.
 *
 * The fixture is a generated FFmpeg test pattern (colour bars / moving test
 * card), not film content and not a catalogue source. It exists so player and
 * progress tests can run when the external archive.org origin is unreachable
 * from the test environment. The application source metadata is unchanged;
 * only the test browser's network request is fulfilled locally.
 */
import { readFileSync } from 'node:fs'

const fixture = readFileSync(new URL('./fixtures/player-test-564x240.mp4', import.meta.url))

export async function serveLocalMedia(route) {
  const range = route.request().headers()['range']
  const total = fixture.length

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range)
    if (match) {
      let start = match[1] ? Number(match[1]) : 0
      let end = match[2] ? Number(match[2]) : total - 1
      if (!Number.isFinite(start) || start < 0) start = 0
      if (!Number.isFinite(end) || end >= total) end = total - 1
      if (start > end) {
        await route.fulfill({ status: 416, headers: { 'Content-Range': `bytes */${total}` } })
        return
      }
      await route.fulfill({
        status: 206,
        headers: {
          'Content-Type': 'video/mp4',
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Content-Length': String(end - start + 1),
        },
        body: fixture.subarray(start, end + 1),
      })
      return
    }
  }

  await route.fulfill({
    status: 200,
    headers: {
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Content-Length': String(total),
    },
    body: fixture,
  })
}
