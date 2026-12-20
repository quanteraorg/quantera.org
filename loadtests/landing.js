// Landing page and its static assets from the built frontend.
import { WEB, get, ramp, probeHealth, healthProbe, thresholds } from './lib.js';
export const options = { scenarios: { load: ramp(Number(__ENV.PEAK || 200)), health: healthProbe }, thresholds };
export default function () { get(`${WEB}/`, 'landing'); get(`${WEB}/app.js`, 'app.js'); get(`${WEB}/assets/modules.js`, 'modules.js'); }
export function healthCheck() { probeHealth(); }
