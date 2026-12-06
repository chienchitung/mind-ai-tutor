#!/usr/bin/env node
// Simulates a class playing a digital game at the same time, and reports how fast each kind of
// request answered. Read-only: it loads pages, reads the game manifest, checks (wrong) answers and
// asks for explanations - the same requests a guest student's browser makes - and writes nothing.
// It never calls the AI tutor (that would cost Gemini usage) and never saves learning records.
//
// Usage (see loadtest/README.md):
//   node loadtest/class-simulation.mjs --game <gameId> --students 50
//
// Options:
//   --site       https://www.mindaitutor.com   where students open the game
//   --supabase   https://<ref>.supabase.co     (or SUPABASE_URL)
//   --key        public (anon/publishable) key (or SUPABASE_ANON_KEY)
//   --game       digital game id (required)
//   --students   how many students start together (default 50)
//   --lessons    lessons each student plays (default 3)
//   --think      "min-max" ms a student pauses between actions (default 1000-4000; "0" = no pause)
//   --spread     ms over which students start (default 0: everyone at the same second)
//   --assets     also download the page's scripts and stylesheets (first visit, empty cache)

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, i, all) => {
  if (arg.startsWith('--')) pairs.push([arg.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true'])
  return pairs
}, []))

const site = (args.site || 'https://www.mindaitutor.com').replace(/\/$/, '')
const supabase = (args.supabase || process.env.SUPABASE_URL || '').replace(/\/$/, '')
const key = args.key || process.env.SUPABASE_ANON_KEY
const gameId = args.game
const students = Number(args.students || 50)
const lessonsPerStudent = Number(args.lessons || 3)
const [thinkMin, thinkMax] = String(args.think ?? '1000-4000').split('-').map(Number).concat(0).slice(0, 2)
const spread = Number(args.spread || 0)
const withAssets = args.assets === 'true'

if (!supabase || !key || !gameId) {
  console.error('Needs --supabase (or SUPABASE_URL), --key (or SUPABASE_ANON_KEY) and --game.')
  process.exit(1)
}

const stats = new Map()
let bytes = 0

async function timed(kind, url, init) {
  const started = performance.now()
  let status = 0
  let body = null
  try {
    const res = await fetch(url, { ...init, redirect: 'follow', signal: AbortSignal.timeout(30_000) })
    status = res.status
    const buf = Buffer.from(await res.arrayBuffer())
    bytes += buf.length
    body = buf
  } catch (error) {
    status = error.name === 'TimeoutError' ? 'timeout' : 'network'
  }
  const ms = performance.now() - started
  const entry = stats.get(kind) ?? { times: [], errors: {} }
  entry.times.push(ms)
  if (!(typeof status === 'number' && status < 400)) entry.errors[status] = (entry.errors[status] ?? 0) + 1
  stats.set(kind, entry)
  return { status, body }
}

const rpc = (kind, name, payload) => timed(kind, `${supabase}/rest/v1/rpc/${name}`, {
  method: 'POST',
  headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
})

const think = () => new Promise(resolve => setTimeout(resolve, thinkMax ? thinkMin + Math.random() * (thinkMax - thinkMin) : 0))

// `downloaded` is one student's browser cache: an asset is fetched the first time that student needs it
async function page(kind, path, downloaded) {
  const { body } = await timed(kind, `${site}${path}`)
  if (!withAssets || !body) return
  // A first visit downloads the page's scripts and stylesheets (a browser with a warm cache skips them)
  const html = body.toString('utf8')
  // Keep any query string Next.js appends (e.g. ?dpl=<deployment>); HTML escapes its & as &amp;
  const assets = [...new Set([...html.matchAll(/(?:src|href)="(\/games\/_next\/static\/[^"?]+\.(?:js|css)(?:\?[^"]*)?)"/g)]
    .map(m => m[1].replace(/&amp;/g, '&')))]
  const fresh = assets.filter(asset => !downloaded.has(asset))
  fresh.forEach(asset => downloaded.add(asset))
  await Promise.all(fresh.map(asset => timed('static asset', `${site}${asset}`)))
}

async function student(index, lessonIds) {
  await new Promise(resolve => setTimeout(resolve, spread ? (index / students) * spread : 0))
  const downloaded = new Set()
  await page('page: game home', `/games/${gameId}`, downloaded)
  await rpc('rpc: get_public_game_manifest', 'get_public_game_manifest', { p_game_id: gameId })
  for (const lessonId of lessonIds.slice(0, lessonsPerStudent)) {
    await think()
    await page('page: lesson', `/games/${gameId}/lessons/${lessonId}`, downloaded)
    await rpc('rpc: get_public_game_manifest', 'get_public_game_manifest', { p_game_id: gameId })
    for (let attempt = 0; attempt < 2; attempt++) {
      await think()
      await rpc('rpc: check_lesson_answer', 'check_lesson_answer', { p_game_id: gameId, p_lesson_id: lessonId, p_answer: `wrong-${index}-${attempt}`, p_reveal: false })
    }
    await rpc('rpc: check_lesson_answer (reveal)', 'check_lesson_answer', { p_game_id: gameId, p_lesson_id: lessonId, p_answer: `wrong-${index}`, p_reveal: true })
  }
}

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]

async function main() {
  // The lessons students actually answer: the manifest's lessons that have an exercise
  const manifest = await fetch(`${supabase}/rest/v1/rpc/get_public_game_manifest`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_game_id: gameId }),
  }).then(res => res.json())
  const lessonIds = (manifest?.lessons ?? [])
    .filter(lesson => {
      const role = manifest.settings?.lessonOverrides?.[lesson.id]?.role ?? lesson.metadata?.game_role
      return Array.isArray(lesson.practice_exercises) && lesson.practice_exercises.length && role !== 'intro'
    })
    .map(lesson => lesson.id)
  if (!lessonIds.length) throw new Error('This game has no lessons with exercises (is it active?)')

  console.log(`${students} students · ${Math.min(lessonsPerStudent, lessonIds.length)} lessons each · think ${thinkMin}-${thinkMax}ms · start spread ${spread}ms${withAssets ? ' · with page assets' : ''}`)
  const started = performance.now()
  await Promise.all(Array.from({ length: students }, (_, i) => student(i, lessonIds)))
  const seconds = (performance.now() - started) / 1000

  const rows = [...stats.entries()].map(([kind, { times, errors }]) => {
    const sorted = [...times].sort((a, b) => a - b)
    const failed = Object.values(errors).reduce((sum, n) => sum + n, 0)
    return {
      request: kind,
      count: sorted.length,
      failed: failed ? `${failed} (${Object.entries(errors).map(([s, n]) => `${s}×${n}`).join(', ')})` : 0,
      p50: Math.round(percentile(sorted, 50)),
      p95: Math.round(percentile(sorted, 95)),
      p99: Math.round(percentile(sorted, 99)),
      max: Math.round(sorted[sorted.length - 1]),
    }
  })
  console.table(rows)
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  console.log(`${total} requests in ${seconds.toFixed(1)}s (${(total / seconds).toFixed(1)}/s), ${(bytes / 1e6).toFixed(1)} MB downloaded`)
  if (process.env.LOADTEST_JSON) {
    const { writeFileSync } = await import('node:fs')
    writeFileSync(process.env.LOADTEST_JSON, JSON.stringify({ students, seconds, bytes, rows }, null, 2))
  }
}

main().catch(error => {
  console.error(error.message)
  process.exit(1)
})
