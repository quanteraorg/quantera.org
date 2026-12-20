# Load tests (k6)

Local only. `lib.js` refuses any URL that is not localhost, so these can't be pointed at production by mistake.

1. Backend: `cd backend && sh build.sh && java -XX:ActiveProcessorCount=2 -cp out com.quantera.Main` (port 8080).
   To mimic Render's free instance more closely, cap the JVM: `-Xmx384m` and run on one core
   (`start /affinity 1` on Windows, `taskset -c 0` on Linux).
2. Frontend: `cd frontend && npx vite build && npx vite preview --outDir public` (or any static server over
   `frontend/public`, port 4173).
3. Run one script at a time, for example `k6 run -e PEAK=100 loadtests/quote.js`.
   `API=` and `WEB=` override the two base URLs; `PEAK=` sets the top request rate (requests/s) or visitors.

Every script also probes `/api/health` twice a second. Render restarts the server if that takes over 5 s, so
`health_ms` p95 is the number to watch. `busy_429_503` is the share of requests the server turned away.

Production is checked only with `cdn-check.mjs` (read-only, ~1 request/s, a few minutes), never with k6.
