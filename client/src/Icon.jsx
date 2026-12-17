import React from 'react'

const drawings = {
  pulse: <path d="M2 12h4l2.5-6 4.2 12 2.7-6H22" />,
  traffic: <><path d="M3 20h18M7 16v-5m5 5V5m5 11V8" /><path d="M5 11h4m1-6h4m1 3h4" /></>,
  alert: <><path d="M10.3 4.7 3 17.4A1.8 1.8 0 0 0 4.5 20h15a1.8 1.8 0 0 0 1.5-2.6L13.7 4.7a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4m0 3h.01" /></>,
  cost: <><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><circle cx="12" cy="12" r="2.2" /><path d="M6.5 9h.01m11 6h.01" /></>,
  search: <><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 4 4" /></>,
  arrow: <path d="M4 12h15m-5-5 5 5-5 5" />,
  trend: <path d="m3 16 6-6 4 4 7-8m-5 0h5v5" />,
  layers: <><rect x="4" y="4" width="16" height="6" rx="2" /><rect x="4" y="14" width="16" height="6" rx="2" /><path d="M8 7h.01M8 17h.01" /></>,
  check: <><circle cx="12" cy="12" r="8.5" /><path d="m8.5 12 2.4 2.5 4.6-5" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5m0-8h.01" /></>,
  chevron: <path d="m7 10 5 5 5-5" />,
}

export default function Icon({ name, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {drawings[name]}
    </svg>
  )
}
