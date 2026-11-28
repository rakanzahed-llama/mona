// Runs Supabase CLI database commands against SUPABASE_DB_URL from .env.local,
// without putting the connection string (which holds the password) on the command line you type.
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { config } from 'dotenv'

config({ path: '.env.local', quiet: true })
const url = process.env.SUPABASE_DB_URL
if (!url) {
  console.error('SUPABASE_DB_URL is missing from .env.local')
  process.exit(1)
}

const [cmd, ...rest] = process.argv.slice(2)
const run = (args, capture = false) =>
  spawnSync('npx', ['supabase', ...args, `--remote=${url}`, ...rest], {
    stdio: capture ? ['inherit', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
  })

if (cmd === 'push') {
  process.exit(run(['db', 'push']).status ?? 1)
} else if (cmd === 'types') {
  const r = run(['gen', 'types', 'typescript', '--schema', 'public'], true)
  if (r.status !== 0) process.exit(r.status ?? 1)
  writeFileSync('src/lib/supabase/database.types.ts', r.stdout)
  console.log('Wrote src/lib/supabase/database.types.ts')
} else {
  console.error('Usage: node scripts/db.mjs push|types')
  process.exit(1)
}
