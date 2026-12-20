// /api/quote: cached 60 s, 60 requests a minute per visitor. Spread over symbols so the cache is exercised realistically.
import { API, get, ramp, probeHealth, healthProbe, thresholds } from './lib.js';
const SYMS = ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'JPM', 'V', 'BTC-USD'];
export const options = { scenarios: { load: ramp(Number(__ENV.PEAK || 100)), health: healthProbe }, thresholds };
export default function () { get(`${API}/api/quote?symbol=${SYMS[Math.floor(Math.random() * SYMS.length)]}`, 'api quote'); }
export function healthCheck() { probeHealth(); }
