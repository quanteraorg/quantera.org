// Vercel Routing Middleware: runs at the edge before vercel.json's rewrites send these paths to the API server.
// It adds two request headers the API server can trust:
//   X-Quantera-Edge       the shared EDGE_SECRET (set the same value on Vercel and Render), so the server knows the
//                         request came through the website and not straight to quantera-api.onrender.com
//   X-Quantera-Client-Ip  the visitor's address as Vercel saw it, used for per-visitor rate limits
// Any value a browser sends for these headers is overwritten. Without EDGE_SECRET the header says "unset" and the
// server behaves exactly as before (it only uses the header to report "edge": true on /api/health).
import { next, ipAddress } from '@vercel/functions';

export const config = {
  matcher: ['/api/:path*', '/stock/:path*', '/private-company/:path*', '/stocks', '/private-companies', '/sitemap-markets.xml'],
};

export default function middleware(request) {
  const headers = new Headers(request.headers);
  headers.set('x-quantera-edge', (typeof process !== 'undefined' && process.env && process.env.EDGE_SECRET) || 'unset');
  const ip = ipAddress(request) || headers.get('x-real-ip') || '';
  if (ip) headers.set('x-quantera-client-ip', ip); else headers.delete('x-quantera-client-ip');
  return next({ request: { headers } });
}
