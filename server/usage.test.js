import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { cleanUsage, usageReport, UsageQueryError } from './usage.js';

const row = {
  date: '2026-10-01',
  service: 'auth-api',
  region: 'ap-south-1',
  requests: 100,
  errors: 4,
  p95_ms: 80,
  cost_usd: 12.50,
};

test('keeps canonical rows when an alias conflicts and preserves distinct regions', () => {
  const data = cleanUsage([
    { ...row, service: 'Auth-API', requests: 900 },
    row,
    row,
    { ...row, region: 'us-east-1', requests: ' 50 ', errors: ' 1 ', p95_ms: null, cost_usd: -2 },
    { ...row, date: '2026-10-02', errors: 101 },
    { ...row, date: '2026-02-30' },
  ]);

  const report = usageReport(data, { service: 'auth-api' });
  assert.equal(report.summary.requests, 150);
  assert.equal(report.summary.errors, 5);
  assert.equal(report.summary.errorRate, 5 / 150 * 100);
  assert.equal(report.summary.costUsd, 12.50);
  assert.equal(report.summary.maxP95Ms, 80);
  assert.deepEqual(report.rows[0].regions, ['ap-south-1', 'us-east-1']);
  assert.equal(report.rows[0].daysObserved, 1);
  assert.equal(report.rows[0].trend[0].errorRate, 5 / 150 * 100);
  assert.equal(report.quality.duplicateRows, 2);
  assert.equal(report.quality.conflictingRows, 1);
  assert.equal(report.quality.rejectedRows, 2);
  assert.equal(report.quality.missingLatencyRows, 1);
  assert.equal(report.quality.missingCostRows, 1);
  assert.equal(report.quality.missingServiceDays, 0);
});

test('filters the inclusive date window and leaves missing observations as gaps', () => {
  const data = cleanUsage([
    row,
    { ...row, date: '2026-10-02', service: 'ledger' },
    { ...row, date: '2026-10-03', requests: 0, errors: 0, cost_usd: 0 },
  ]);

  const report = usageReport(data, { q: ' AUTH API ', from: '2026-10-02', to: '2026-10-03' });
  assert.deepEqual(report.timeline.map(({ requests, costUsd, errorRate }) => ({ requests, costUsd, errorRate })), [
    { requests: null, costUsd: null, errorRate: null },
    { requests: 0, costUsd: 0, errorRate: null },
  ]);
  assert.equal(report.summary.serviceCount, 1);
  assert.equal(report.summary.errorRate, null);
  assert.equal(report.insight, null);
  assert.throws(() => usageReport(data, { from: '2026-10-03', to: '2026-10-02' }), UsageQueryError);
  assert.throws(() => usageReport(data, { service: ['auth-api', 'ledger'] }), UsageQueryError);
});

test('reports weighted totals and the Search error-rate increase in the bundled data', async () => {
  const fixture = JSON.parse(await readFile(new URL('../data/usage.json', import.meta.url), 'utf8'));
  const data = cleanUsage(fixture);
  const report = usageReport(data);

  assert.equal(report.summary.requests, 44_229_319);
  assert.equal(report.summary.errors, 167_518);
  assert.equal(report.summary.costUsd, 16_713.25);
  assert.equal(report.quality.usableRows, 239);
  assert.equal(report.quality.missingServiceDays, 1);
  assert.equal(report.insight.serviceId, 'search');
  assert.equal(report.insight.previousErrorRate.toFixed(4), '0.8405');
  assert.equal(report.insight.recentErrorRate.toFixed(4), '2.6951');

  const gateway = usageReport(data, { service: 'web-gateway' });
  const missingDay = gateway.timeline.find(({ date }) => date === '2026-10-19');
  assert.equal(missingDay.requests, null);
  assert.equal(gateway.rows[0].daysObserved, 29);
});
