import React, { useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import TrendChart, { Sparkline } from './TrendChart.jsx'
import { formatCost, formatCount, formatDate, formatRange, formatRate } from './display.js'

const emptyFilters = { service: '', from: '', to: '', q: '' }
const emptyServices = []

function Filters({ filters, availableRange, services, onChange, onReset, invalidRange, serviceRef }) {
  const { service, from, to, q } = filters
  const hasFilters = Object.values(filters).some(Boolean)
  return (
    <form className="filter-bar" aria-label="Filter usage" onSubmit={(event) => event.preventDefault()}>
      <label className="filter-service">
        <span>Service</span>
        <div className="select-wrap">
          <select ref={serviceRef} value={service} onChange={(event) => onChange('service', event.target.value)}>
            <option value="">All services</option>
            {services.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
          <Icon name="chevron" size={16} />
        </div>
      </label>
      <label>
        <span>From</span>
        <input
          type="date"
          value={from || availableRange?.from || ''}
          min={availableRange?.from}
          max={availableRange?.to}
          disabled={!availableRange?.from}
          onChange={(event) => onChange('from', event.target.value)}
          aria-invalid={invalidRange || undefined}
        />
      </label>
      <label>
        <span>To</span>
        <input
          type="date"
          value={to || availableRange?.to || ''}
          min={availableRange?.from}
          max={availableRange?.to}
          disabled={!availableRange?.to}
          onChange={(event) => onChange('to', event.target.value)}
          aria-invalid={invalidRange || undefined}
        />
      </label>
      <label className="filter-search">
        <span>Search services</span>
        <div className="search-wrap">
          <Icon name="search" size={17} />
          <input type="search" value={q} placeholder="Search by name or ID" onChange={(event) => onChange('q', event.target.value)} />
        </div>
      </label>
      <button className="clear-button" type="button" onClick={onReset} disabled={!hasFilters}>Reset</button>
    </form>
  )
}

function MetricCard({ icon, label, value, detail, tone }) {
  return (
    <div className={`panel metric-card tone-${tone}`}>
      <div className="metric-top"><span className="metric-icon"><Icon name={icon} size={18} /></span><h2>{label}</h2></div>
      <div className="metric-value">{value}</div>
      <p>{detail}</p>
    </div>
  )
}

function ErrorWatch({ insight, range, serviceCount, selectedService, onSelect }) {
  const spanInDays = (Date.parse(range.to) - Date.parse(range.from)) / 86_400_000 + 1
  const emptyTitle = serviceCount === 0 ? 'No services in this view' : 'More days needed'
  const emptyDescription = serviceCount === 0 ? 'Change the filters to compare service error rates.' : 'Select at least 14 days to compare two seven-day periods.'
  const canCompare = serviceCount > 0 && spanInDays >= 14

  return (
    <section className="panel watch-panel" aria-labelledby="watch-heading">
      <div className="panel-heading watch-heading">
        <span className={`watch-icon${insight ? ' watch-icon-alert' : ''}`}><Icon name={insight ? 'trend' : 'check'} size={19} /></span>
        <h2 id="watch-heading">Error watch</h2>
      </div>
      {insight ? (
        <>
          <p className="watch-title">{insight.serviceName}</p>
          <p className="watch-description">Error rate is up <strong>{insight.deltaPercentagePoints.toFixed(2)} percentage points</strong> from the previous seven days.</p>
          <dl className="watch-comparison">
            <div>
              <dt>{insight.previousRange ? formatRange(insight.previousRange) : 'Previous 7 days'}</dt>
              <dd>{formatRate(insight.previousErrorRate)}</dd>
            </div>
            <div>
              <dt>{insight.recentRange ? formatRange(insight.recentRange) : 'Most recent 7 days'}</dt>
              <dd>{formatRate(insight.recentErrorRate)}</dd>
            </div>
          </dl>
          {selectedService !== insight.serviceId && <button className="watch-button" type="button" onClick={() => onSelect(insight.serviceId)}>View service <Icon name="arrow" size={16} /></button>}
        </>
      ) : (
        <>
          <p className="watch-title">{canCompare ? 'No increase flagged' : emptyTitle}</p>
          <p className="watch-description">{canCompare ? 'No service met the threshold for a rising error rate across the last two seven-day periods.' : emptyDescription}</p>
        </>
      )}
    </section>
  )
}

function ServiceTable({ rows, timeline, insight, onSelect, selectedService }) {
  const sorted = [...rows].sort((left, right) => (right.errorRate ?? -1) - (left.errorRate ?? -1) || left.name.localeCompare(right.name))
  const maximumRate = Math.max(0.01, ...rows.flatMap((row) => row.trend.map((point) => point.errorRate ?? 0)))
  return (
    <section className="panel service-panel" aria-labelledby="services-heading">
      <div className="panel-heading service-heading">
        <div>
          <h2 id="services-heading">Service breakdown</h2>
          <p>Services ranked by error rate across the selected dates</p>
        </div>
        <span className="service-count"><Icon name="layers" size={17} />{rows.length} {rows.length === 1 ? 'service' : 'services'}</span>
      </div>
      {rows.length > 0 ? (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Service breakdown table">
          <table>
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col" className="numeric">Requests</th>
                <th scope="col" className="numeric" aria-sort="descending">Error rate <span className="sort-arrow" aria-hidden="true">↓</span></th>
                <th scope="col" className="numeric">Reported cost</th>
                <th scope="col" className="numeric latency-column" title="Highest reported daily p95">Worst p95</th>
                <th scope="col" className="numeric trend-column">Error trend</th>
                <th scope="col" className="numeric days-column">Days reported</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => {
                const isFlagged = row.id === insight?.serviceId
                return (
                  <tr key={row.id} className={isFlagged ? 'flagged-row' : undefined}>
                    <th scope="row">
                      {selectedService === row.id ? <span className="service-name">{row.name}</span> : <button className="service-link service-name" type="button" aria-label={`Filter to ${row.name}`} onClick={() => onSelect(row.id, true)}>{row.name}</button>}
                      {isFlagged && <span className="service-flag" title="Rising error rate"><Icon name="trend" size={15} /><span className="sr-only">Rising error rate</span></span>}
                    </th>
                    <td className="numeric">{formatCount(row.requests)}</td>
                    <td className="numeric rate-cell">{formatRate(row.errorRate)}</td>
                    <td className="numeric">{formatCost(row.costUsd)}</td>
                    <td className="numeric latency-column">{row.maxP95Ms == null ? '—' : `${formatCount(row.maxP95Ms)} ms`}</td>
                    <td className="numeric trend-column"><Sparkline points={row.trend} maximum={maximumRate} /></td>
                    <td className={`numeric days-column${row.daysObserved < timeline.length ? ' partial-days' : ''}`}>{row.daysObserved} / {timeline.length}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="table-empty">No usage records match these filters.</p>}
    </section>
  )
}

function DataNotes({ quality }) {
  return (
    <details className="data-notes">
      <summary><Icon name="info" size={17} /><span>How these numbers are calculated</span><Icon name="chevron" size={16} /></summary>
      <div className="data-notes-content">
        <p>Error rate is total errors divided by total requests. Cost adds reported USD values. Worst p95 is the highest latency p95 reported by a region on any selected day. An em dash marks an unavailable value.</p>
        <p>Error watch compares the final seven days in the selected range with the seven days before them. A service must report at least four days and 100 requests in each period. An increase must be at least 0.35 percentage points and 25% relative to be flagged.</p>
        {quality && <p>Data checks across the full dataset found {formatCount(quality.usableRows)} usable records, {formatCount(quality.duplicateRows)} duplicates removed ({formatCount(quality.conflictingRows)} conflicting), {formatCount(quality.missingServiceDays)} unreported service-days, {formatCount(quality.missingCostRows)} missing or invalid costs, and {formatCount(quality.missingLatencyRows)} missing latency values.</p>}
      </div>
    </details>
  )
}

function useSearchTerm(value) {
  const [term, setTerm] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(value), 200)
    return () => window.clearTimeout(timer)
  }, [value])
  return term
}

export default function App() {
  const [filters, setFilters] = useState(emptyFilters)
  const [metricKey, setMetricKey] = useState('requests')
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ data: null, error: null, query: null, attempt: -1 })
  const serviceRef = useRef(null)
  const searchText = filters.q.trim()
  const debouncedSearch = useSearchTerm(searchText)
  const q = searchText && debouncedSearch
  const parameters = new URLSearchParams(Object.entries({ ...filters, q }).filter(([, value]) => value))
  const query = parameters.toString()
  const { data, error } = result
  const availableRange = data?.availableRange
  const from = filters.from || availableRange?.from
  const to = filters.to || availableRange?.to
  let rangeMessage = null
  if (from && to && from > to) rangeMessage = 'Choose an end date on or after the start date.'
  else if (availableRange?.from && (from < availableRange.from || to > availableRange.to)) rangeMessage = `Choose dates within ${formatRange(availableRange, true)}.`
  const invalidRange = Boolean(rangeMessage)
  const waitingForSearch = q !== searchText
  const loading = !invalidRange && (result.query !== query || result.attempt !== attempt || waitingForSearch)
  const serviceCount = data?.summary.serviceCount ?? 0
  const requestDetails = serviceCount ? `Across ${serviceCount} reporting ${serviceCount === 1 ? 'service' : 'services'}` : 'No reported usage'

  useEffect(() => {
    if (invalidRange || waitingForSearch) return undefined
    const controller = new AbortController()

    async function loadUsage() {
      try {
        const response = await fetch(`/api/usage${query ? `?${query}` : ''}`, { signal: controller.signal })
        if (!response.ok) throw new Error(`Usage API returned ${response.status}`)
        const nextData = await response.json()
        if (!controller.signal.aborted) setResult({ data: nextData, error: null, query, attempt })
      } catch (problem) {
        if (!controller.signal.aborted) setResult((previous) => ({ ...previous, error: problem, query, attempt }))
      }
    }

    void loadUsage()
    return () => controller.abort()
  }, [query, attempt, invalidRange, waitingForSearch])

  function changeFilter(name, value) {
    setFilters((previous) => ({ ...previous, [name]: value }))
  }

  function selectService(id, returnToFilters = false) {
    setFilters((previous) => ({ ...previous, service: id, q: '' }))
    if (returnToFilters) serviceRef.current?.focus()
  }

  function inspectService(id) {
    selectService(id, true)
    setMetricKey('errorRate')
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand"><span className="brand-mark"><Icon name="pulse" size={23} /></span><span>Service <strong>Pulse</strong></span></div>
          {availableRange?.to && <div className="data-status"><i />Data through <time dateTime={availableRange.to}>{formatDate(availableRange.to, true)}</time></div>}
        </div>
      </header>
      <main className="main-shell">
        <div className="page-heading">
          <div>
            <h1>Usage overview</h1>
            <p>Monitor service traffic, errors, and spend.</p>
          </div>
          {data?.range.to && <span className="active-range">{formatRange(data.range, true)}</span>}
        </div>

        <Filters
          filters={filters}
          availableRange={availableRange}
          services={data?.services ?? emptyServices}
          onChange={changeFilter}
          onReset={() => setFilters(emptyFilters)}
          invalidRange={invalidRange}
          serviceRef={serviceRef}
        />

        {invalidRange && <p className="notice" role="alert">{rangeMessage} Showing the last loaded selection.</p>}
        {error && !loading && !invalidRange && (
          <div className="notice" role="alert">
            <span>Couldn’t load usage data.{data ? ' Showing the last loaded selection.' : ''}</span>
            <button type="button" onClick={() => setAttempt((previous) => previous + 1)}>Retry</button>
          </div>
        )}
        <div className="sr-only" role="status">{loading ? 'Updating usage data' : data && !invalidRange ? `${data.rows.length} services in this selection` : ''}</div>
        {loading && !data && <p className="notice loading-notice">Loading usage data…</p>}

        {data && (
          <div className={`dashboard${loading || invalidRange ? ' is-updating' : ''}`} aria-busy={loading}>
            <div className="metrics">
              <MetricCard icon="traffic" tone="teal" label="Total requests" value={formatCount(serviceCount ? data.summary.requests : null)} detail={requestDetails} />
              <MetricCard
                icon="alert"
                tone="coral"
                label="Error rate"
                value={formatRate(data.summary.errorRate)}
                detail={data.summary.errorRate == null ? 'Share of requests that failed' : `${formatCount(data.summary.errors)} failed requests`}
              />
              <MetricCard icon="cost" tone="gold" label="Reported cost" value={formatCost(data.summary.costUsd)} detail="USD across selected services" />
            </div>

            <div className="dashboard-middle">
              <TrendChart timeline={data.timeline} range={data.range} metricKey={metricKey} onMetricChange={setMetricKey} />
              <ErrorWatch insight={data.insight} range={data.range} serviceCount={serviceCount} selectedService={filters.service} onSelect={inspectService} />
            </div>

            <ServiceTable rows={data.rows} timeline={data.timeline} insight={data.insight} selectedService={filters.service} onSelect={selectService} />
            <DataNotes quality={data.quality} />
          </div>
        )}
      </main>
    </>
  )
}
