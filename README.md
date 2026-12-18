# Service Usage Dashboard

A full-stack MERN take-home project for reviewing thirty days of service usage.

## Stack

- MongoDB for local persistence
- Express and Node.js for the API
- React, TypeScript, and Vite for the dashboard
- Recharts for the usage trend visualization

## Run locally

Requirements: Node.js 20+, and either Docker with Compose or a local `mongod` installation. Install dependencies once:

```sh
npm install
npm run dev
```

`npm run dev` starts MongoDB through Compose, then starts the API and web app together. If Docker is unavailable, it falls back to a local `mongod` on port 27018.
The dashboard runs at <http://localhost:5173> and the API at <http://localhost:4000>. `GET /api/health` reports API and database connectivity.

## Data review (Phase 1)

The provided file contains 241 daily records from 2026-10-01 through 2026-10-30. Fields are `date`, `service`, `region`, `requests`, `errors`, `p95_ms`, and `cost_usd`. It has four regions and eight intended services; capitalization creates both `Payments-API` and `payments-api` labels.

Data issues and handling:

- Two records have a null `p95_ms` value. Preserve each record and omit missing latency from latency summaries.
- One exact duplicate `(date, service, region)` record occurs on `2026-10-12`; ingestion removes one copy.
- On `2026-10-19`, `payments-api` and `Payments-API` share a normalized date/service/region key but have different values. Ingestion treats this as two alias records: sums requests, errors, and cost, and keeps the higher p95 latency as a conservative summary because raw percentile values cannot be statistically pooled.
- One `cost_usd` value is negative (`-130.28`). It is retained as a credit/adjustment and included in net spend.
- There are nine raw service labels because `Payments-API` differs in case from `payments-api`; ingestion lowercases service names for consistent filtering and aggregation.
- One date has nine records while the other 29 dates have eight, consistent with the duplicate above.
- After merging the capitalization variants, `2026-10-19` has only seven of the eight normalized services; `web-gateway` is absent for that day. No synthetic record is created.

The source file is preserved unchanged at `server/data/service-usage.json`; normalization happens during ingestion. Negative cost is retained as a credit/adjustment. Missing latency is retained as null and excluded naturally from latency averages.

## Progress

- Phase 1: inspect the input data and record its shape and rough edges.
- Phase 2: create the MERN project foundation and local MongoDB setup.
- Phase 3: add the Mongo document model, startup ingestion, and filtered usage API.
- Phase 4: build the dashboard summary metrics, trend chart, service breakdown, and filters.
- Phase 5: add data-handling tests, run build and type checks, and finish submission documentation.

## API

- `GET /api/health` reports API and MongoDB connectivity.
- `GET /api/services` returns normalized service names.
- `GET /api/usage` returns daily records; optional `service`, `from`, `to`, and `search` query parameters filter results. Search matches service and region.

The API ingests the included JSON at startup using idempotent MongoDB upserts and returns 239 normalized records. Exact duplicates are removed, the case variant is merged, and the incomplete service-day is left absent rather than invented.

## Checks

Run the data normalization tests and TypeScript checks with:

```sh
npm test
npm run check
npm run build
```

The tests cover normalized service names, null latency, negative cost adjustments, exact duplicate removal, and case-variant merging.

## One thing I would change

The source only provides daily p95 summaries, so the merged `Payments-API`/`payments-api` latency uses the slower of the two values as a conservative signal. With more time, I would request latency histograms or raw observations and calculate a statistically valid combined p95.
