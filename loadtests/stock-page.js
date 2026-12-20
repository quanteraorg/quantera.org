// The server-rendered stock page (/stock/AAPL in production is a rewrite to /seo/stock/AAPL). A "heavy" route.
import { API, get, ramp, probeHealth, healthProbe, thresholds } from './lib.js';
export const options = { scenarios: { load: ramp(Number(__ENV.PEAK || 40)), health: healthProbe }, thresholds };
export default function () { get(`${API}/seo/stock/AAPL`, 'seo stock AAPL'); }
export function healthCheck() { probeHealth(); }
