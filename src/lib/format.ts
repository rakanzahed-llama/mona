/** Display formatting only. All figures come from finance.ts. */
export function formatMoney(n: number, decimals?: number): string {
  const d = decimals ?? (Math.round(n * 100) % 100 === 0 ? 0 : 2)
  const abs = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
  return `${n < 0 ? '−' : ''}$${abs}`
}
