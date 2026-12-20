// A mixed visitor: lands, the app loads quotes and markets, opens a stock, then the stocks or private directory.
import { sleep } from 'k6';
import { WEB, API, get, probeHealth, healthProbe, thresholds } from './lib.js';
const PEAK = Number(__ENV.PEAK || 100);
export const options = {
  scenarios: {
    visitors: { executor: 'ramping-vus', startVUs: 1, stages: [ { target: PEAK / 4, duration: '30s' }, { target: PEAK / 2, duration: '40s' }, { target: PEAK, duration: '80s' }, { target: 0, duration: '10s' } ] },
    health: healthProbe,
  },
  thresholds,
};
const SYMS = ['AAPL', 'MSFT', 'NVDA', 'TSLA', 'AMZN'];
export default function () {
  const s = SYMS[Math.floor(Math.random() * SYMS.length)];
  get(`${WEB}/`, 'landing'); get(`${WEB}/app.js`, 'app.js'); get(`${WEB}/assets/modules.js`, 'modules.js');
  get(`${API}/api/quotes?symbols=%5EGSPC,%5ENDX,BTC-USD`, 'api quotes'); get(`${API}/api/markets`, 'api markets');
  sleep(2 + Math.random() * 3);
  get(`${API}/seo/stock/${s}`, 'seo stock'); get(`${API}/api/quote?symbol=${s}`, 'api quote');
  sleep(3 + Math.random() * 4);
  get(`${API}${Math.random() < 0.5 ? '/seo/stocks' : '/seo/private'}`, 'directory');
  sleep(2 + Math.random() * 3);
}
export function healthCheck() { probeHealth(); }
