// Private companies: the directory page, the API list and one company page.
import { API, get, ramp, probeHealth, healthProbe, thresholds } from './lib.js';
export const options = { scenarios: { load: ramp(Number(__ENV.PEAK || 40)), health: healthProbe }, thresholds };
export default function () { get(`${API}/seo/private`, 'seo private'); get(`${API}/api/private`, 'api private'); get(`${API}/seo/private/spacex`, 'seo private spacex'); }
export function healthCheck() { probeHealth(); }
