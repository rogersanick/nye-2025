// Brings last year's goals (table goals_2025 on Supabase) into this year's database.
//
//   npm run import:last-year -- goals.csv            a CSV or JSON export of the table
//   npm run import:last-year -- backup.sql.gz        a database backup downloaded from Supabase
//   npm run import:last-year                         straight from Supabase, with VITE_SUPABASE_URL
//                                                    and VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY
//
// It only shows what it found. Add --write to save. Safe to run again: goals that are already
// there are left alone, with their answers.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { neon } from '@neondatabase/serverless'

const YEAR = 2026
const CATS = 'ember inkwell barley drift pearl copper moss thunder moth'.split(' ')
const args = process.argv.slice(2)
const file = args.find((a) => !a.startsWith('--'))

function csv(text) {
  const rows = [[]]
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') cell += text[++i]
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',' || c === '\n') {
      rows.at(-1).push(cell)
      cell = ''
      if (c === '\n') rows.push([])
    } else if (c !== '\r') cell += c
  }
  rows.at(-1).push(cell)
  const [head, ...body] = rows.filter((r) => r.length > 1)
  return body.map((r) => Object.fromEntries(head.map((name, i) => [name.trim(), r[i]])))
}

function backup(text) {
  const found = text.match(/^COPY public\.goals_2025 \(([^)]*)\) FROM stdin;\n([\s\S]*?)^\\\.$/m)
  if (!found) throw new Error('There is no goals_2025 table in this backup.')
  const names = found[1].split(',').map((n) => n.trim().replaceAll('"', ''))
  const special = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v' }
  return found[2]
    .split('\n')
    .filter(Boolean)
    .map((line) =>
      Object.fromEntries(
        line.split('\t').map((v, i) => [names[i], v.replace(/\\(.)/g, (_, c) => special[c] ?? c)]),
      ),
    )
}

async function supabase() {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY: key } = process.env
  const response = await fetch(`${url}/rest/v1/goals_2025?select=*&order=created_at`, {
    headers: { apikey: key },
  }).catch(() => {
    throw new Error(`${url} does not answer. The project is paused or deleted.`)
  })
  if (!response.ok) throw new Error(`Supabase said ${response.status}: ${await response.text()}`)
  return response.json()
}

let goals
if (file) {
  const raw = readFileSync(file)
  const text = (file.endsWith('.gz') ? gunzipSync(raw) : raw)
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .replaceAll('\r\n', '\n')
  goals = /^\s*\[/.test(text) ? JSON.parse(text) : /\nCOPY /.test(text) ? backup(text) : csv(text)
} else goals = await supabase()

const good = goals.filter((g) => g.id && g.display_name && g.title)
console.log(`${good.length} goals found, ${goals.length - good.length} unreadable.`)
for (const g of good) console.log(`  ${g.display_name}: ${g.title}`)

if (args.includes('--write')) {
  const sql = neon(process.env.DATABASE_URL)
  let added = 0
  for (const [i, g] of good.entries()) {
    const rows = await sql`
      insert into goals (id, year, display_name, title, goal_text, cat, created_at)
      values (${g.id}, ${YEAR}, ${g.display_name.trim()}, ${g.title.trim()}, ${g.goal_text ?? ''},
              ${CATS[i % CATS.length]}, ${g.created_at ?? new Date().toISOString()})
      on conflict (id) do nothing returning id`
    added += rows.length
  }
  console.log(`${added} added.`)
} else console.log('Nothing saved yet. Add --write to save them.')
