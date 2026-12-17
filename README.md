# ID8NX Service Usage

A morning dashboard for reviewing 30 days of usage across eight services. Start with request volume, error rate, and reported cost. The error watch identifies the service with the largest sustained increase in errors. Use the service, date, and search filters to investigate or select an individual service from the table.

## Run locally

With Node.js 22.12 or later installed, run the following from the project folder.

```sh
npm ci && npm start
```

Open [the dashboard](http://127.0.0.1:3001). Express serves the React build and its API on the same port. The supplied usage file works immediately without credentials.

To use MongoDB, copy `.env.example` to `.env`, set `MONGODB_URI` to a running MongoDB instance, and run `npm start`. On startup the app seeds an empty collection with the supplied observations. If the collection already has imported usage documents, the app reads those documents instead. Import one document per observation using the same fields as the supplied JSON. Keep local credentials in `.env`, which Git ignores.

For development with live reload, run `npm run dev`. Open the local URL printed by Vite (usually http://127.0.0.1:5173). Vite forwards API calls to Express on port 3001. If that port is busy, set `PORT` in `.env` before starting. Press Ctrl+C to stop both servers.

## Data handling

- The supplied file covers October 1–30, 2026. The API normalizes service and region IDs and keeps one observation per date, service, and region. It drops an exact Payments API duplicate and keeps the consistently spelled `payments-api` row when an October 19 row with different values uses `Payments-API`. It leaves the October 19 Web Gateway observation missing.
- Missing latency stays unknown. The negative October 9 Search cost is excluded from reported cost, while that row’s requests and errors still count. The dashboard labels cost as reported and shows missing observations in the data notes.
- Error rate is total errors divided by total requests. The service table’s worst reported p95 is the highest recorded regional daily p95. This highlights a spike without estimating a pooled latency percentile from precomputed values.
- The error watch compares the final seven days in the selected range with the previous seven. Each window needs at least four days with traffic and 100 requests. A service qualifies when error rate increases by at least 0.35 percentage points and at least 25% relative to the earlier window.

## API and tests

`GET /api/usage` returns the summary, daily series, service rows, error watch, and dataset quality counts. It accepts `service`, `from`, `to`, and `q`. Dates are inclusive and use `YYYY-MM-DD`. For example, `GET /api/usage?service=search&from=2026-10-17&to=2026-10-30` returns the two weeks associated with the Search alert.

`GET /api/health` returns the active data source. Run `npm test` for data-handling and regression checks against the supplied file.
