import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import mongoose, { Schema } from 'mongoose';

export type UsageRecord = {
  date: string;
  service: string;
  region: string;
  requests: number;
  errors: number;
  p95_ms: number | null;
  cost_usd: number;
};

type RawUsageRecord = Record<string, unknown>;

const usageSchema = new Schema<UsageRecord>({
  date: { type: String, required: true },
  service: { type: String, required: true },
  region: { type: String, required: true },
  requests: { type: Number, required: true, min: 0 },
  errors: { type: Number, required: true, min: 0 },
  p95_ms: { type: Number, default: null, min: 0 },
  cost_usd: { type: Number, required: true },
}, { versionKey: false, suppressReservedKeysWarning: true });

usageSchema.index({ date: 1, service: 1, region: 1 }, { unique: true });

export const Usage = mongoose.models.Usage
  ?? mongoose.model<UsageRecord>('Usage', usageSchema);

const isValidDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
};

const finiteNumber = (value: unknown, field: string, allowNull = false): number | null => {
  if (allowNull && value == null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Invalid ${field} value in service-usage.json`);
  }
  return value;
};

export function normalizeUsage(raw: RawUsageRecord): UsageRecord {
  if (!isValidDate(raw.date)) throw new Error('Invalid date in service-usage.json');
  if (typeof raw.service !== 'string' || !raw.service.trim()) throw new Error('Invalid service in service-usage.json');
  if (typeof raw.region !== 'string' || !raw.region.trim()) throw new Error('Invalid region in service-usage.json');

  const requests = finiteNumber(raw.requests, 'requests') as number;
  const errors = finiteNumber(raw.errors, 'errors') as number;
  const p95_ms = finiteNumber(raw.p95_ms, 'p95_ms', true);
  const cost_usd = finiteNumber(raw.cost_usd, 'cost_usd') as number;
  if (requests < 0 || errors < 0 || (p95_ms !== null && p95_ms < 0)) {
    throw new Error('Negative usage or latency value in service-usage.json');
  }

  return {
    date: raw.date,
    service: raw.service.trim().toLowerCase(),
    region: raw.region.trim(),
    requests,
    errors,
    p95_ms,
    cost_usd,
  };
}

export type NormalizedUsage = {
  records: UsageRecord[];
  duplicatesRemoved: number;
  aliasesMerged: number;
};

export function normalizeRecords(raw: unknown): NormalizedUsage {
  if (!Array.isArray(raw)) throw new Error('Expected service-usage.json to contain an array');

  const byKey = new Map<string, UsageRecord>();
  const seenRecords = new Set<string>();
  let duplicatesRemoved = 0;
  let aliasesMerged = 0;
  for (const item of raw) {
    if (!item || typeof item !== 'object') throw new Error('Invalid record in service-usage.json');
    const record = normalizeUsage(item as RawUsageRecord);
    const key = `${record.date}|${record.service}|${record.region}`;
    const fingerprint = JSON.stringify(record);
    if (seenRecords.has(fingerprint)) {
      duplicatesRemoved += 1;
      continue;
    }
    seenRecords.add(fingerprint);
    const previous = byKey.get(key);
    if (previous) {
      // Case variants of one service can represent separate source records.
      // Add volume, error, and cost values; use the slower p95 as a conservative
      // summary because percentile values cannot be pooled from summary data.
      byKey.set(key, {
        ...previous,
        requests: previous.requests + record.requests,
        errors: previous.errors + record.errors,
        p95_ms: previous.p95_ms === null ? record.p95_ms
          : record.p95_ms === null ? previous.p95_ms
            : Math.max(previous.p95_ms, record.p95_ms),
        cost_usd: previous.cost_usd + record.cost_usd,
      });
      aliasesMerged += 1;
      continue;
    }
    byKey.set(key, record);
  }

  return { records: [...byKey.values()], duplicatesRemoved, aliasesMerged };
}

export async function seedUsage(): Promise<{ imported: number; duplicatesRemoved: number; aliasesMerged: number }> {
  const sourcePath = fileURLToPath(new URL('../data/service-usage.json', import.meta.url));
  const raw = JSON.parse(await readFile(sourcePath, 'utf8')) as unknown;
  const normalized = normalizeRecords(raw);
  const { records } = normalized;
  await Usage.bulkWrite(records.map((record) => ({
    updateOne: {
      filter: { date: record.date, service: record.service, region: record.region },
      update: { $set: record },
      upsert: true,
    },
  })), { ordered: true });

  return { imported: records.length, duplicatesRemoved: normalized.duplicatesRemoved, aliasesMerged: normalized.aliasesMerged };
}

export function isIsoDate(value: string): boolean {
  return isValidDate(value);
}
