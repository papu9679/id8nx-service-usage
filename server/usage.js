const dayMilliseconds = 86_400_000;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class UsageQueryError extends Error {}

function dateKey(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }

  if (typeof value !== 'string') return null;
  const date = value.trim();
  if (!datePattern.test(date)) return null;

  const timestamp = Date.parse(date);
  if (!Number.isFinite(timestamp)) return null;
  return new Date(timestamp).toISOString().slice(0, 10) === date ? date : null;
}

function offsetDate(date, days) {
  return new Date(Date.parse(date) + days * dayMilliseconds).toISOString().slice(0, 10);
}

function number(value) {
  if (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())) {
    value = Number(value.trim());
  }
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function slug(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function serviceName(id) {
  return id.split('-').map((word) => word === 'api' ? 'API' : word[0].toUpperCase() + word.slice(1)).join(' ');
}

function cleanRow(raw) {
  const date = dateKey(raw?.date);
  const id = slug(raw?.service);
  const region = slug(raw?.region);
  const requests = number(raw?.requests);
  const errors = number(raw?.errors);

  if (!date || !slugPattern.test(id) || !slugPattern.test(region) || !Number.isSafeInteger(requests) ||
      !Number.isSafeInteger(errors) || errors > requests) {
    return null;
  }

  const cost = number(raw.cost_usd);
  const costCents = cost === null ? null : Math.round(cost * 100);
  return {
    date,
    id,
    region,
    requests,
    errors,
    costCents: Number.isSafeInteger(costCents) ? costCents : null,
    p95Ms: number(raw.p95_ms),
    canonicalService: raw.service === id,
  };
}

export function cleanUsage(rawRows) {
  const rowsByKey = new Map();
  const quality = {
    sourceRows: rawRows.length,
    usableRows: 0,
    rejectedRows: 0,
    duplicateRows: 0,
    conflictingRows: 0,
    missingLatencyRows: 0,
    missingCostRows: 0,
    missingServiceDays: 0,
  };

  for (const raw of rawRows) {
    const row = cleanRow(raw);
    if (!row) {
      quality.rejectedRows += 1;
      continue;
    }

    const key = `${row.date}:${row.id}:${row.region}`;
    const previous = rowsByKey.get(key);
    if (previous) {
      quality.duplicateRows += 1;
      if (row.requests !== previous.requests || row.errors !== previous.errors ||
          row.costCents !== previous.costCents || row.p95Ms !== previous.p95Ms) {
        quality.conflictingRows += 1;
      }
      if (!row.canonicalService || previous.canonicalService) continue;
    }

    rowsByKey.set(key, row);
  }

  const rows = [...rowsByKey.values()].sort((a, b) => a.date.localeCompare(b.date));
  const ids = new Set(rows.map((row) => row.id));
  const services = [...ids].map((id) => ({ id, name: serviceName(id) }));
  services.sort((a, b) => a.name.localeCompare(b.name));
  const availableRange = { from: rows[0]?.date ?? null, to: rows.at(-1)?.date ?? null };

  quality.usableRows = rows.length;
  quality.missingLatencyRows = rows.filter((row) => row.p95Ms === null).length;
  quality.missingCostRows = rows.filter((row) => row.costCents === null).length;
  if (availableRange.from) {
    const days = (Date.parse(availableRange.to) - Date.parse(availableRange.from)) / dayMilliseconds + 1;
    const observedServiceDays = new Set(rows.map((row) => `${row.id}:${row.date}`));
    quality.missingServiceDays = services.length * days - observedServiceDays.size;
  }

  return { rows, services, availableRange, quality };
}

function summarize(rows) {
  let requests = 0;
  let errors = 0;
  let costCents = null;
  let maxP95Ms = null;

  for (const row of rows) {
    requests += row.requests;
    errors += row.errors;
    if (row.costCents !== null) costCents = (costCents ?? 0) + row.costCents;
    if (row.p95Ms !== null) maxP95Ms = Math.max(maxP95Ms ?? 0, row.p95Ms);
  }

  return {
    requests,
    errors,
    errorRate: requests ? errors / requests * 100 : null,
    costUsd: costCents === null ? null : costCents / 100,
    maxP95Ms,
  };
}

function readFilters(query, availableRange, services) {
  for (const key of ['service', 'from', 'to', 'q']) {
    if (query[key] !== undefined && typeof query[key] !== 'string') {
      throw new UsageQueryError(`Provide one value for ${key}.`);
    }
  }

  const service = query.service?.trim().toLowerCase();
  const search = query.q?.trim().toLowerCase();
  if (service && !services.some(({ id }) => service === id)) {
    throw new UsageQueryError('Choose a service from the available list.');
  }

  const from = query.from ? dateKey(query.from) : availableRange.from;
  const to = query.to ? dateKey(query.to) : availableRange.to;
  if ((query.from && !from) || (query.to && !to)) {
    throw new UsageQueryError('Use YYYY-MM-DD for both dates.');
  }
  if (from && to && from > to) {
    throw new UsageQueryError('The start date must be on or before the end date.');
  }
  if (availableRange.from && (from < availableRange.from || to > availableRange.to)) {
    throw new UsageQueryError('Dates must be within the available data range.');
  }

  return { from, to, service, search };
}

function worseningService(rows, services, { from, to }) {
  if (!from || !to || Date.parse(to) - Date.parse(from) < 13 * dayMilliseconds) return null;

  const previousRange = { from: offsetDate(to, -13), to: offsetDate(to, -7) };
  const recentRange = { from: offsetDate(to, -6), to };
  let insight = null;

  for (const { id, name } of services) {
    const measured = rows.filter((row) => row.id === id && row.date >= previousRange.from && row.requests > 0);
    const previousRows = measured.filter((row) => row.date <= previousRange.to);
    const recentRows = measured.filter((row) => row.date >= recentRange.from);
    const previousDays = new Set(previousRows.map((row) => row.date));
    const recentDays = new Set(recentRows.map((row) => row.date));
    if (previousDays.size < 4 || recentDays.size < 4) continue;

    const previous = summarize(previousRows);
    const recent = summarize(recentRows);
    if (previous.requests < 100 || recent.requests < 100) continue;

    const deltaPercentagePoints = recent.errorRate - previous.errorRate;
    if (deltaPercentagePoints < Math.max(0.35, previous.errorRate * 0.25)) continue;
    if (insight && deltaPercentagePoints <= insight.deltaPercentagePoints) continue;

    insight = {
      serviceId: id,
      serviceName: name,
      previousErrorRate: previous.errorRate,
      recentErrorRate: recent.errorRate,
      deltaPercentagePoints,
      previousRange,
      recentRange,
    };
  }

  return insight;
}

export function usageReport(data, query = {}, source = 'fixture') {
  const { services, availableRange, quality } = data;
  const { from, to, service, search } = readFilters(query, availableRange, services);
  const matching = services.filter(({ id, name }) => (!service || id === service) &&
    (!search || id.includes(search) || name.toLowerCase().includes(search)));
  const ids = new Set(matching.map(({ id }) => id));
  const selectedRows = data.rows.filter((row) => ids.has(row.id) && row.date >= from && row.date <= to);
  const reportRows = [];
  const timeline = [];

  const dates = [];
  for (let time = Date.parse(from); time <= Date.parse(to); time += dayMilliseconds) {
    dates.push(new Date(time).toISOString().slice(0, 10));
  }

  const rowsByDate = Map.groupBy(selectedRows, (row) => row.date);
  for (const date of dates) {
    const rows = rowsByDate.get(date);
    const stats = rows ? summarize(rows) : { ...summarize([]), requests: null, errors: null };
    timeline.push({ date, ...stats, daysObserved: new Set(rows?.map((row) => row.id)).size });
  }

  const rowsByService = Map.groupBy(selectedRows, (row) => row.id);
  for (const { id, name } of matching) {
    const rows = rowsByService.get(id);
    if (!rows) continue;

    const observed = Map.groupBy(rows, (row) => row.date);
    const trend = dates.map((date) => ({ date, errorRate: summarize(observed.get(date) ?? []).errorRate }));
    const regions = [...new Set(rows.map((row) => row.region))].sort();
    reportRows.push({ id, name, ...summarize(rows), daysObserved: observed.size, regions, trend });
  }

  const range = { from, to };
  return {
    range,
    availableRange,
    services,
    summary: { ...summarize(selectedRows), serviceCount: reportRows.length },
    timeline,
    rows: reportRows,
    insight: worseningService(selectedRows, matching, range),
    quality: { ...quality, source },
  };
}
