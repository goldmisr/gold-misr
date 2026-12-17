// ذهب مصر — بيجيب سعر الأونصة وسعر الدولار، بيحسب، وبيكتب data/latest.json و data/history.json
// بيتشغل من GitHub Actions كل 10 دقايق. مفيش أي مفتاح API مطلوب.
import { readFile, writeFile } from 'node:fs/promises';

const OZ = 31.1034768;
const API_SPOT = 'https://api.gold-api.com/price/XAU';
const API_FX = 'https://open.er-api.com/v6/latest/USD';
const KEEP_MS = 48 * 3600 * 1000;

const r2 = (n) => Math.round(n * 100) / 100;

function marketState(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t)?.value ?? '';
  const mins = (parseInt(get('hour'), 10) % 24) * 60 + parseInt(get('minute'), 10);
  const wd = get('weekday');
  if (wd === 'Fri' && mins >= 17 * 60) return 'closed';
  if (wd === 'Sat') return 'closed';
  if (wd === 'Sun' && mins < 18 * 60) return 'closed';
  return 'open';
}

async function getJson(url, tries = 3) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'gold-misr/1.0 (+static site)' } });
      if (!res.ok) throw new Error(`${url} ${res.status}`);
      return await res.json();
    } catch (e) { err = e; await new Promise((r) => setTimeout(r, 1500 * (i + 1))); }
  }
  throw err;
}

async function readJson(path, fallback) {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch { return fallback; }
}

async function main() {
  const spot = await getJson(API_SPOT);
  if (!spot || typeof spot.price !== 'number') throw new Error('spot: no price');
  const fx = await getJson(API_FX);
  const rate = fx?.rates?.EGP;
  if (!rate || typeof rate !== 'number') throw new Error('fx: no EGP rate');

  const now = new Date();
  const market = marketState(now);
  const g24 = (spot.price / OZ) * rate;
  const p21 = g24 * 21 / 24;

  const prevLatest = await readJson('data/latest.json', null);
  const samePrice = prevLatest && Math.abs((prevLatest.p21 ?? 0) - p21) < 0.005;
  if (market === 'closed' && samePrice) {
    console.log('السوق مغلق والسعر زي آخر قراءة — مفيش كتابة.');
    return;
  }

  const hist = await readJson('data/history.json', { points: [] });
  const points = (hist.points || []).filter((p) => p && p.t && now.getTime() - new Date(p.t).getTime() < KEEP_MS);
  points.push({ t: now.toISOString(), p21: r2(p21), spot: r2(spot.price), fx: r2(rate) });

  const cutoff = now.getTime() - 20 * 3600 * 1000;
  let prev = null;
  for (const p of points) if (new Date(p.t).getTime() <= cutoff) prev = p;

  const latest = {
    generated_at: now.toISOString(),
    market,
    spot_usd: r2(spot.price),
    spot_updated_at: spot.updatedAt || null,
    usd_egp: r2(rate),
    fx_date: fx.time_last_update_utc ? new Date(fx.time_last_update_utc).toISOString().slice(0, 10) : null,
    gram24: r2(g24),
    p21: r2(p21),
    karats: { '24': r2(g24), '21': r2(p21), '18': r2(g24 * 18 / 24) },
    pound: r2(p21 * 8),
    prev_day: prev ? { date: prev.t.slice(0, 10), '21': prev.p21 } : null,
  };

  await writeFile('data/history.json', JSON.stringify({ updated_at: now.toISOString(), points }, null, 1) + '\n');
  await writeFile('data/latest.json', JSON.stringify(latest, null, 1) + '\n');
  console.log(JSON.stringify({ market, p21: latest.p21, spot: latest.spot_usd, fx: latest.usd_egp, points: points.length }));
}

main().catch((e) => { console.error('فشل التحديث:', e.message); process.exit(1); });
