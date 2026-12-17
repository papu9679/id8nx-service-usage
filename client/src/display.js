const wholeNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const compactNumber = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const currencyWhole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export const formatCount = (value) => value == null ? '—' : wholeNumber.format(value)
export const formatCompact = (value) => value == null ? '—' : compactNumber.format(value)
export const formatRate = (value) => value == null ? '—' : `${value.toFixed(2)}%`
export const formatCost = (value) => value == null ? '—' : currency.format(value)
export const formatAxisCost = (value) => value == null ? '—' : currencyWhole.format(value)

export function formatDate(value, withYear = false) {
  return value ? (withYear ? fullDate : shortDate).format(new Date(`${value}T00:00:00Z`)) : '—'
}

export function formatRange(range, withYear = false) {
  if (!range.from || !range.to) return '—'
  return range.from === range.to
    ? formatDate(range.to, withYear)
    : `${formatDate(range.from, withYear && range.from.slice(0, 4) !== range.to.slice(0, 4))} – ${formatDate(range.to, withYear)}`
}
