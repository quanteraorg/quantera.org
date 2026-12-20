// Shared helpers for the k6 load tests. LOCAL ONLY: these never point at production.
// API = the Java backend (java -cp out com.quantera.Main, default http://localhost:8080)
// WEB = the built frontend (vite preview / any static server over frontend/public, default http://localhost:4173)
import http from 'k6/http';
import { check } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';

export const API = __ENV.API || 'http://localhost:8080';
export const WEB = __ENV.WEB || 'http://localhost:4173';
for (const u of [API, WEB]) {
  if (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(u)) throw new Error(`Refusing to load-test ${u}: local servers only`);
}

export const busy = new Rate('busy_429_503');
export const health = new Trend('health_ms', true);
export const status = new Counter('status_other');

/** GET and record whether the server pushed back (429/503). */
export function get(url, name) {
  const r = http.get(url, { tags: { name }, timeout: '30s' });
  busy.add(r.status === 429 || r.status === 503);
  if (r.status !== 200 && r.status !== 429 && r.status !== 503) status.add(1, { name, code: String(r.status) });
  check(r, { [`${name} 200`]: x => x.status === 200 });
  return r;
}

/** Probe /api/health once; its latency is the number that decides whether Render restarts the server (5 s limit). */
export function probeHealth() {
  const r = http.get(`${API}/api/health`, { tags: { name: 'health' }, timeout: '10s' });
  health.add(r.timings.duration);
  check(r, { 'health 200': x => x.status === 200, 'health < 1 s': x => x.timings.duration < 1000 });
}

/** Ramp in steps so the report shows where things start to bend. */
export const ramp = (peak) => ({
  executor: 'ramping-arrival-rate', startRate: 1, timeUnit: '1s', preAllocatedVUs: 50, maxVUs: Math.max(100, peak * 4),
  stages: [ { target: Math.ceil(peak / 8), duration: '30s' }, { target: Math.ceil(peak / 4), duration: '30s' },
            { target: Math.ceil(peak / 2), duration: '30s' }, { target: peak, duration: '60s' }, { target: 0, duration: '10s' } ],
});
export const healthProbe = { executor: 'constant-arrival-rate', rate: 2, timeUnit: '1s', duration: '160s', preAllocatedVUs: 4, exec: 'healthCheck' };
export const thresholds = { health_ms: ['p(95)<1000'], http_req_failed: ['rate<0.05'] };
