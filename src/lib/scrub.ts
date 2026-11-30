/**
 * Removes personal and financial details from error messages and stack traces
 * before they're stored: amounts, emails, long numbers (account, card, phone),
 * tokens and query strings. What's left is enough to find the bug.
 */
const RULES: [RegExp, string][] = [
  // Emails
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]'],
  // JWTs and long tokens or keys
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[token]'],
  [/\b(sk|pk|sb|rk)_[\w-]{10,}/gi, '[key]'],
  // Query strings and fragments on URLs
  // (stops at ":" so line and column numbers in stack traces survive)
  [/(https?:\/\/[^\s?#"')]+)[?#][^\s"'):]*/g, '$1'],
  // Money: $1,234.56  1.234,56 €  AED 300  300 USD
  [/[$€£¥]\s?-?\d[\d,.\s]*\d|[$€£¥]\s?\d/g, '[amount]'],
  [/\b(?:AED|USD|EUR|GBP|SAR|QAR|KWD|BHD|OMR)\s?-?\d[\d,.]*/gi, '[amount]'],
  [/-?\d[\d,.]*\s?(?:AED|USD|EUR|GBP|SAR|QAR|KWD|BHD|OMR)\b/gi, '[amount]'],
  // Long digit runs (card, account, phone numbers), with or without separators
  [/\b\d(?:[\s-]?\d){6,}\b/g, '[number]'],
  // Decimals that look like money (12.50)
  [/\b\d+\.\d{2}\b/g, '[amount]'],
]

export function scrub(text: string, max: number): string {
  let out = text
  for (const [re, to] of RULES) out = out.replace(re, to)
  return out.length > max ? `${out.slice(0, max - 1)}…` : out
}

/** The path only, without query string, hash or ids that could identify a record. */
export function scrubRoute(path: string): string {
  return path
    .split(/[?#]/)[0]!
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
    .slice(0, 200)
}
