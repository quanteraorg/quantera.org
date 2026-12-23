// The price line on the homepage. The small chart on every study card is drawn once, by
// scripts/build-research.py (mini in research/index.json), from the study's own figures or its company's share price.
const path = (v: number[], w: number, top: number, h: number): string => { const lo = Math.min(...v), s = Math.max(...v) - lo || 1; return v.map((c, i) => `${i ? 'L' : 'M'}${(i / (v.length - 1) * w).toFixed(1)} ${(top + (1 - (c - lo) / s) * h).toFixed(1)}`).join(''); };

/** A price line with the event day marked, lowest and highest prices labelled. */
export function lineChart(b: { t: string; c: number }[], mark: string, label: string): string {
  if (b.length < 5) return '';
  const w = 640, h = 210, v = b.map(x => x.c), lo = Math.min(...v), hi = Math.max(...v), top = 14, ph = h - 44, i = b.findIndex(x => x.t === mark), X = (k: number) => k / (b.length - 1) * w, Y = (c: number) => top + (1 - (c - lo) / (hi - lo || 1)) * ph;
  const d = (s: string) => new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), m = i > 0 ? `<line x1="${X(i).toFixed(1)}" x2="${X(i).toFixed(1)}" y1="${top}" y2="${top + ph}" class="mk"/><circle cx="${X(i).toFixed(1)}" cy="${Y(v[i]).toFixed(1)}" r="5" class="pt"/>` : '';
  const near = i > 0 && X(i) > w - 70;
  return `<figure class="qmc-l"><figcaption>${esc(label)}, ${d(b[0].t)} to ${d(b[b.length - 1].t)}</figcaption><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}: from $${v[0].toFixed(2)} on ${d(b[0].t)} to $${v[v.length - 1].toFixed(2)} on ${d(b[b.length - 1].t)}; the news day, ${d(mark)}, is marked">
    <line x1="0" x2="${w}" y1="${top}" y2="${top}" class="z"/><line x1="0" x2="${w}" y1="${top + ph}" y2="${top + ph}" class="z"/><path d="${path(v, w, top, ph)}" class="l"/>${m}
    <text x="0" y="${top - 3}">$${hi.toFixed(0)}</text><text x="0" y="${top + ph - 4}">$${lo.toFixed(0)}</text><text x="0" y="${h - 8}">${d(b[0].t)}</text>${i > 0 ? `<text x="${X(i).toFixed(1)}" y="${h - 8}" text-anchor="${near ? 'end' : 'middle'}" class="mt">${d(mark)}: the news</text>` : ''}</svg></figure>`;
}
