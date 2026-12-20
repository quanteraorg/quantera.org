// Read-only production CDN check: about 1 request a second for a few minutes, nothing else.
// For each URL it records x-vercel-cache (HIT / STALE / MISS / PRERENDER ...), age and status, then estimates the share
// served at the edge and the origin (Render) requests per 10,000 visitors for the journey mix below.
// Usage: node loadtests/cdn-check.mjs [minutes=3]
const BASE = 'https://quanteraorg.vercel.app';
const MIN = Math.min(Number(process.argv[2] || 3), 5);
// What one visitor's journey requests (weights = requests per visitor), as in journey.js
const MIX = [
  ['/', 1], ['/app.js', 1], ['/assets/modules.js', 1], ['/api/quotes?symbols=%5EGSPC,%5ENDX,BTC-USD', 1], ['/api/markets', 1],
  ['/stock/AAPL', 0.2], ['/stock/MSFT', 0.2], ['/stock/NVDA', 0.2], ['/stock/TSLA', 0.2], ['/stock/AMZN', 0.2],
  ['/api/quote?symbol=AAPL', 0.2], ['/api/quote?symbol=MSFT', 0.2], ['/api/quote?symbol=NVDA', 0.2], ['/api/quote?symbol=TSLA', 0.2], ['/api/quote?symbol=AMZN', 0.2],
  ['/stocks', 0.5], ['/private-companies', 0.5], ['/api/private', 0.1], ['/api/health', 0],
];
const seen = new Map();
const end = Date.now() + MIN * 60_000;
let i = 0;
while (Date.now() < end) {
  const [path] = MIX[i++ % MIX.length];
  const t = Date.now();
  try {
    const r = await fetch(BASE + path, { headers: { 'user-agent': 'quantera-cdn-check (read-only, 1 req/s)' }, redirect: 'manual' });
    await r.arrayBuffer();
    const row = seen.get(path) || { n: 0, edge: 0, codes: {}, caches: {}, ages: [], ms: [] };
    const c = (r.headers.get('x-vercel-cache') || 'none').toUpperCase();
    row.n++; row.caches[c] = (row.caches[c] || 0) + 1; row.codes[r.status] = (row.codes[r.status] || 0) + 1;
    if (['HIT', 'STALE', 'PRERENDER'].includes(c)) row.edge++;
    const age = r.headers.get('age'); if (age) row.ages.push(Number(age));
    row.ms.push(Date.now() - t); row.cc = r.headers.get('cache-control');
    seen.set(path, row);
  } catch (err) { console.error(path, String(err)); }
  await new Promise(res => setTimeout(res, Math.max(0, 1000 - (Date.now() - t))));
}
let vis = 0, edgeW = 0, originW = 0;
console.log('path | n | edge share | x-vercel-cache | status | median age s | median ms | cache-control');
for (const [path, w] of MIX) {
  const r = seen.get(path); if (!r) continue;
  const share = r.edge / r.n, med = a => a.length ? a.sort((x, y) => x - y)[Math.floor(a.length / 2)] : '-';
  console.log(`${path} | ${r.n} | ${(share * 100).toFixed(0)}% | ${JSON.stringify(r.caches)} | ${JSON.stringify(r.codes)} | ${med(r.ages)} | ${med(r.ms)} | ${r.cc}`);
  vis += w; edgeW += w * share; originW += w * (1 - share);
}
console.log(`\nRequests per visitor: ${vis.toFixed(1)}; served at the edge: ${(edgeW / vis * 100).toFixed(1)}%`);
console.log(`Estimated requests reaching Vercel functions/Render per 10,000 visitors: ~${Math.round(originW * 10000)} (an upper bound: a MISS on a static file is served by Vercel, not Render)`);
