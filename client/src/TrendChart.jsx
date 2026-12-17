import React, { useState } from 'react'
import { formatAxisCost, formatCompact, formatCost, formatCount, formatDate, formatRange, formatRate } from './display.js'

const metrics = [
  { key: 'requests', label: 'Requests', format: formatCount, axisFormat: formatCompact },
  { key: 'errorRate', label: 'Error rate', format: formatRate, axisFormat: formatRate },
  { key: 'costUsd', label: 'Cost', format: formatCost, axisFormat: formatAxisCost },
]

const plot = { width: 760, height: 176, inset: 5 }
const gridFractions = [0, 0.25, 0.5, 0.75, 1]

function scaleMaximum(maximum) {
  if (maximum <= 0) return 1
  const targetStep = maximum / 4
  const magnitude = 10 ** Math.floor(Math.log10(targetStep))
  const step = [1, 2, 2.5, 5, 10].find((value) => value * magnitude >= targetStep)
  return step * magnitude * 4
}

function makeSegments(series, width, height, max, inset) {
  const segments = []
  let segment = []
  for (const [index, value] of series.entries()) {
    if (value == null) {
      if (segment.length) segments.push(segment)
      segment = []
      continue
    }
    const x = series.length === 1 ? width / 2 : index * width / (series.length - 1)
    const y = inset + (height - inset * 2) * (1 - value / max)
    segment.push({ index, x, y })
  }
  if (segment.length) segments.push(segment)
  return segments
}

function lineFor(segment) {
  return segment.map(({ x, y }, index) => `${index ? 'L' : 'M'}${x},${y}`).join(' ')
}

export function Sparkline({ points, maximum }) {
  const segments = makeSegments(points.map((point) => point.errorRate), 100, 24, maximum, 2)
  if (!segments.length) return <span className="muted">—</span>

  return (
    <svg className="sparkline" width="100" height="24" viewBox="0 0 100 24" aria-hidden="true">
      {segments.map((segment) => segment.length === 1
        ? <circle key={segment[0].index} cx={segment[0].x} cy={segment[0].y} r="1.4" />
        : <path key={segment[0].index} d={lineFor(segment)} />)}
    </svg>
  )
}

export default function TrendChart({ timeline, range, metricKey, onMetricChange }) {
  const metric = metrics.find((option) => option.key === metricKey)
  const [activeIndex, setActiveIndex] = useState(null)
  const values = timeline.map((day) => day[metric.key])
  const hasValues = values.some((value) => value != null)
  const max = scaleMaximum(Math.max(0, ...values.filter((value) => value != null)))
  const segments = makeSegments(values, plot.width, plot.height, max, plot.inset)
  const point = segments.flat().find(({ index }) => index === activeIndex)
  const activeDay = timeline[activeIndex]
  const lastIndex = timeline.length - 1
  const tickIndices = [...new Set(gridFractions.map((fraction) => Math.round(fraction * lastIndex)))].filter((index) => index >= 0)

  function handlePointer(event) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const fraction = (event.clientX - bounds.left) / bounds.width
    setActiveIndex(Math.min(lastIndex, Math.max(0, Math.round(fraction * lastIndex))))
  }

  function handleKey(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    if (event.key === 'Home') setActiveIndex(0)
    else if (event.key === 'End') setActiveIndex(lastIndex)
    else {
      const adjustment = event.key === 'ArrowLeft' ? -1 : 1
      setActiveIndex((previous) => Math.min(lastIndex, Math.max(0, (previous ?? 0) + adjustment)))
    }
  }

  return (
    <section className={`panel trend-panel chart-${metric.key}`} aria-labelledby="trend-heading">
      <div className="panel-heading trend-heading">
        <div>
          <h2 id="trend-heading">Usage trend</h2>
          <p>Daily activity for the selected services</p>
        </div>
        <div className="metric-switch" role="group" aria-label="Chart metric">
          {metrics.map((option) => (
            <button key={option.key} type="button" aria-pressed={metric.key === option.key} onClick={() => onMetricChange(option.key)}>{option.label}</button>
          ))}
        </div>
      </div>
      {hasValues ? (
        <div className="chart">
          <div className="chart-caption">
            <span><i className="chart-key" />{metric.label}</span>
            <span aria-live="polite">
              {activeDay ? `${formatDate(activeDay.date)} · ${activeDay[metric.key] == null ? 'No data' : metric.format(activeDay[metric.key])}` : formatRange(range)}
            </span>
          </div>
          <div className="chart-grid">
            <div className="chart-axis" aria-hidden="true">
              {gridFractions.map((fraction) => (
                <span key={fraction} style={{ top: `${(plot.inset + (plot.height - plot.inset * 2) * fraction) / plot.height * 100}%` }}>{metric.axisFormat(max * (1 - fraction))}</span>
              ))}
            </div>
            <div
              className="chart-plot"
              role="group"
              aria-label={`${metric.label} by day. Use the arrow keys to explore dates.`}
              tabIndex={0}
              onPointerDown={handlePointer}
              onPointerMove={handlePointer}
              onPointerLeave={() => setActiveIndex(null)}
              onFocus={() => setActiveIndex((previous) => previous ?? 0)}
              onBlur={() => setActiveIndex(null)}
              onKeyDown={handleKey}
            >
              <svg viewBox={`0 0 ${plot.width} ${plot.height}`} preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="usage-fill" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0" stopColor="currentColor" stopOpacity="0.23" />
                    <stop offset="1" stopColor="currentColor" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                {gridFractions.map((fraction) => {
                  const y = plot.inset + (plot.height - plot.inset * 2) * fraction
                  return <line className="grid-line" key={fraction} x1="0" x2={plot.width} y1={y} y2={y} />
                })}
                {segments.map((segment) => {
                  const first = segment[0]
                  const last = segment.at(-1)
                  const bottom = plot.height - plot.inset
                  return segment.length === 1 ? <circle key={first.index} cx={first.x} cy={first.y} r="3.5" fill="currentColor" /> : (
                    <g key={first.index}>
                      <path d={`${lineFor(segment)}L${last.x},${bottom}L${first.x},${bottom}Z`} fill="url(#usage-fill)" />
                      <path className="chart-line" d={lineFor(segment)} />
                    </g>
                  )
                })}
                {activeDay && <line className="hover-line" x1={lastIndex === 0 ? plot.width / 2 : activeIndex * plot.width / lastIndex} x2={lastIndex === 0 ? plot.width / 2 : activeIndex * plot.width / lastIndex} y1="0" y2={plot.height} />}
              </svg>
              {point && <span className="point-marker" style={{ left: `${point.x / plot.width * 100}%`, top: `${point.y / plot.height * 100}%` }} />}
            </div>
            <div className="chart-dates" aria-hidden="true">
              {tickIndices.map((index, tick) => (
                <span key={index} className={tick !== 0 && tick !== tickIndices.length - 1 && tick % 2 === 1 ? 'optional-tick' : undefined} style={{ left: `${lastIndex === 0 ? 50 : index / lastIndex * 100}%` }}>{formatDate(timeline[index].date)}</span>
              ))}
            </div>
          </div>
        </div>
      ) : <div className="chart-empty">No daily {metric.label.toLowerCase()} data for this selection.</div>}
    </section>
  )
}
