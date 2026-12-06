#!/usr/bin/env node
// Simulates a class of guest students asking the AI tutor and finishing lessons at the same time,
// and reports how fast each step answered. Unlike class-simulation.mjs this one WRITES to the
// database and CALLS GEMINI (costs money), so it needs --confirm-writes.
//
// What each virtual student does, mirroring the lesson page in guest mode:
//   for each question: save the student's message (guest_chat_messages)
//                      -> POST /games/api/chat (Gemini, with the lesson as context)
//                      -> save the tutor's reply (guest_chat_messages)
//   then: check a (wrong) answer, and save a finished lesson (guest_play_stats)
//
// Every row it writes is marked so it can be deleted afterwards (see loadtest/README.md):
//   guest_chat_messages.message_content starts with "[loadtest]"
//   guest_play_stats.started_at = 2000-01-01 and answer_attempts = 4242
//
// Usage:
//   node loadtest/class-ai-and-writes.mjs --game <id> --students 50 --questions 3 --spread 60000 --confirm-writes
//   add --no-ai to test only the writes (no Gemini calls, no cost)

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, i, all) => {
  if (arg.startsWith('--')) pairs.push([arg.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true'])
  return pairs
}, []))

const site = (args.site || 'https://www.mindaitutor.com').replace(/\/$/, '')
const supabase = (args.supabase || process.env.SUPABASE_URL || '').replace(/\/$/, '')
const key = args.key || process.env.SUPABASE_ANON_KEY
const gameId = args.game
const students = Number(args.students || 50)
const questions = Number(args.questions || 3)
const spread = Number(args.spread || 0)
const withAi = args['no-ai'] !== 'true'

if (!supabase || !key || !gameId || args['confirm-writes'] !== 'true') {
  console.error('Needs --supabase (or SUPABASE_URL), --key (or SUPABASE_ANON_KEY), --game and --confirm-writes (this writes test rows and calls Gemini).')
  process.exit(1)
}

const QUESTIONS = [
  '這一關要我做什麼？可以給我一個提示嗎？',
  '我試了但答案不對，我應該先檢查哪裡？',
  '可以舉一個簡單的例子說明嗎？',
  '這個函數的參數順序是什麼？',
  '為什麼我的結果會出現錯誤訊息？',
]

const stats = new Map()
const errorSamples = new Map()

async function timed(kind, url, init) {
  const started = performance.now()
  let status = 0
  let json = null
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(90_000) })
    status = res.status
    const text = await res.text()
    try { json = JSON.parse(text) } catch { json = text }
  } catch (error) {
    status = error.name === 'TimeoutError' ? 'timeout' : 'network'
  }
  const ms = performance.now() - started
  const entry = stats.get(kind) ?? { times: [], errors: {} }
  entry.times.push(ms)
  const ok = typeof status === 'number' && status < 400
  if (!ok) {
    const label = `${status}${json?.error ? ` ${json.error}` : ''}`
    entry.errors[label] = (entry.errors[label] ?? 0) + 1
    if (!errorSamples.has(kind)) errorSamples.set(kind, typeof json === 'string' ? json.slice(0, 200) : JSON.stringify(json)?.slice(0, 200))
  }
  stats.set(kind, entry)
  return { ok, status, json }
}

const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
const rpc = (kind, name, payload) => timed(kind, `${supabase}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(payload) })
const insert = (kind, table, row) => timed(kind, `${supabase}/rest/v1/${table}`, {
  method: 'POST', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify([row]),
})
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const think = () => pause(withAi ? 3000 + Math.random() * 7000 : 500 + Math.random() * 1500)

function lessonInfo(lesson) {
  const question = Array.isArray(lesson.practice_exercises) ? lesson.practice_exercises[0]?.question : ''
  return [
    `關卡名稱：${lesson.title || '目前關卡'}`,
    lesson.description && `關卡簡介：${String(lesson.description).slice(0, 600)}`,
    `【學習內容】\n${[lesson.markdown_content, lesson.teaching_content].filter(Boolean).join('\n\n').slice(0, 28_000) || '本關未提供教材文字。'}`,
    question && `【挑戰題】\n${String(question).slice(0, 6_000)}`,
  ].filter(Boolean).join('\n\n')
}

let answeredChars = 0

async function student(index, lesson, title) {
  await pause(spread ? (index / students) * spread : 0)
  const deviceId = crypto.randomUUID()
  const history = []
  const started = new Date()
  for (let q = 0; q < questions; q++) {
    await think()
    const message = QUESTIONS[(index + q) % QUESTIONS.length]
    await insert('write: guest_chat_messages (student)', 'guest_chat_messages', {
      game_id: gameId, lesson_id: lesson.id, message_content: `[loadtest] ${message}`, is_user: true,
    })
    let reply = '[loadtest] (no AI)'
    if (withAi) {
      const res = await timed('ai: /games/api/chat', `${site}/games/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: site, 'User-Agent': 'Mozilla/5.0 (X11; CrOS x86_64) loadtest' },
        body: JSON.stringify({
          message, deviceId,
          context: { context: history.slice(-4), lessonInfo: lessonInfo(lesson), gameId, gameTitle: title },
        }),
      })
      reply = res.ok && typeof res.json?.response === 'string' ? res.json.response : '# 系統錯誤'
      if (res.ok) answeredChars += reply.length
      history.push({ content: message, isUser: true }, { content: reply.slice(0, 4_000), isUser: false })
    }
    await insert('write: guest_chat_messages (tutor)', 'guest_chat_messages', {
      game_id: gameId, lesson_id: lesson.id, message_content: `[loadtest] ${reply}`.slice(0, 8_000), is_user: false,
    })
  }
  await rpc('rpc: check_lesson_answer', 'check_lesson_answer', { p_game_id: gameId, p_lesson_id: lesson.id, p_answer: `wrong-${index}`, p_reveal: false })
  await insert('write: guest_play_stats', 'guest_play_stats', {
    game_id: gameId, lesson_id: lesson.id,
    started_at: '2000-01-01T00:00:00Z', completed_at: new Date().toISOString(),
    time_spent_seconds: Math.min(86_399, Math.round((Date.now() - started.getTime()) / 1000)),
    answer_attempts: 4242, is_final_lesson: false,
  })
}

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]

async function main() {
  const manifest = await fetch(`${supabase}/rest/v1/rpc/get_public_game_manifest`, { method: 'POST', headers, body: JSON.stringify({ p_game_id: gameId }) }).then(res => res.json())
  const lessons = (manifest?.lessons ?? []).filter(lesson => {
    const role = manifest.settings?.lessonOverrides?.[lesson.id]?.role ?? lesson.metadata?.game_role
    return Array.isArray(lesson.practice_exercises) && lesson.practice_exercises.length && role !== 'intro' && role !== 'final'
  })
  if (!lessons.length) throw new Error('This game has no lessons with exercises (is it active?)')

  console.log(`${students} guest students · ${questions} questions each · start spread ${spread}ms · ${withAi ? 'with AI tutor (Gemini)' : 'writes only, no AI'}`)
  const started = performance.now()
  await Promise.all(Array.from({ length: students }, (_, i) => student(i, lessons[i % lessons.length], manifest.title)))
  const seconds = (performance.now() - started) / 1000

  const rows = [...stats.entries()].map(([kind, { times, errors }]) => {
    const sorted = [...times].sort((a, b) => a - b)
    const failed = Object.values(errors).reduce((sum, n) => sum + n, 0)
    return {
      request: kind, count: sorted.length,
      failed: failed ? `${failed} (${Object.entries(errors).map(([s, n]) => `${s}×${n}`).join(', ')})` : 0,
      p50: Math.round(percentile(sorted, 50)), p95: Math.round(percentile(sorted, 95)),
      p99: Math.round(percentile(sorted, 99)), max: Math.round(sorted[sorted.length - 1]),
    }
  })
  console.table(rows)
  for (const [kind, sample] of errorSamples) console.log(`first error, ${kind}: ${sample}`)
  console.log(`finished in ${seconds.toFixed(1)}s${withAi ? `, ${answeredChars} characters of tutor replies` : ''}`)
  if (process.env.LOADTEST_JSON) {
    const { writeFileSync } = await import('node:fs')
    writeFileSync(process.env.LOADTEST_JSON, JSON.stringify({ students, questions, seconds, rows }, null, 2))
  }
}

main().catch(error => {
  console.error(error.message)
  process.exit(1)
})
