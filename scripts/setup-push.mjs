// Creates the keys push reminders need and adds them to .env.local, if missing:
//   VITE_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET
// Nothing secret is printed. For production, run it once more with --new to make a
// separate set, then copy the values into Vercel (see docs/DEPLOY.md).
//
//   node scripts/setup-push.mjs [--file .env.production.local] [--subject https://your-site]
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, appendFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { generateVAPIDKeys } from 'web-push'

const { values } = parseArgs({ options: { file: { type: 'string', default: '.env.local' }, subject: { type: 'string', default: 'https://localhost' } } })
if (!/^(https:\/\/|mailto:)/.test(values.subject)) throw new Error('--subject must start with https:// or mailto:')
const text = existsSync(values.file) ? readFileSync(values.file, 'utf8') : ''
const has = (k) => new RegExp(`^${k}=.+`, 'm').test(text)
const add = []
if (!has('VITE_VAPID_PUBLIC_KEY') || !has('VAPID_PRIVATE_KEY')) {
  const keys = generateVAPIDKeys()
  add.push(`VITE_VAPID_PUBLIC_KEY=${keys.publicKey}`, `VAPID_PRIVATE_KEY=${keys.privateKey}`)
}
if (!has('VAPID_SUBJECT')) add.push(`VAPID_SUBJECT=${values.subject}`)
if (!has('CRON_SECRET')) add.push(`CRON_SECRET=${randomBytes(32).toString('base64url')}`)
if (add.length) appendFileSync(values.file, `${text.endsWith('\n') || !text ? '' : '\n'}\n# Push reminders (scripts/setup-push.mjs)\n${add.join('\n')}\n`)
console.log(add.length ? `Added ${add.map((l) => l.split('=')[0]).join(', ')} to ${values.file}` : `${values.file} already has everything`)
