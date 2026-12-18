import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeRecords, normalizeUsage } from '../src/usage.js';

const record = (overrides: Record<string, unknown> = {}) => ({
  date: '2026-10-19',
  service: 'payments-api',
  region: 'ap-south-1',
  requests: 100,
  errors: 3,
  p95_ms: 120,
  cost_usd: 8.5,
  ...overrides,
});

test('normalizes service labels and preserves missing latency and negative adjustments', () => {
  const normalized = normalizeUsage(record({ service: ' Payments-API ', p95_ms: null, cost_usd: -12.25 }));

  assert.equal(normalized.service, 'payments-api');
  assert.equal(normalized.p95_ms, null);
  assert.equal(normalized.cost_usd, -12.25);
});

test('removes exact duplicates and merges service case variants safely', () => {
  const result = normalizeRecords([
    record(),
    record({ service: 'Payments-API', requests: 900, errors: 18, p95_ms: 155, cost_usd: 12.5 }),
    record(),
  ]);

  assert.equal(result.duplicatesRemoved, 1);
  assert.equal(result.aliasesMerged, 1);
  assert.equal(result.records.length, 1);
  assert.deepEqual(result.records[0], {
    date: '2026-10-19',
    service: 'payments-api',
    region: 'ap-south-1',
    requests: 1000,
    errors: 21,
    p95_ms: 155,
    cost_usd: 21,
  });
});
