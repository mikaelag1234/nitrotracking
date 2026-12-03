// Builds data.json for https://nitrotracking-u7qt.vercel.app/ from three Square reporting answers.
// Usage: node build.mjs <folder with hourly.json store.json trio.json> "<label, e.g. Thu Dec 3, 1:29pm>" [output path]
// Each input file is the full answer of a Square reporting "load" call (see README.md), or just its "data" array.
import fs from "fs";
import path from "path";

// Fixed settings for the dashboard. Change these if the menu, prices or costs change.

const LOCATION_ID = 'L4N0BY8NNZ6F2'; // Purebread 5th (Mount Pleasant, 5 E 5th Ave)
const TIME_ZONE = 'America/Vancouver';
const LAUNCH_DATE = '2026-11-14';

const NITRO = 'Nitro - Salted Brown Butter Oat Latte';
const FEATURED = [
  {key: 'nitro', item: NITRO, label: 'Nitro Salted Brown Butter Oat Latte', short: 'Nitro'},
  {key: 'caramel', item: 'Caramel Brulee Latte', label: 'Caramel Brulee Latte', short: 'Caramel Brulee Latte'},
  {key: 'marshmallow', item: 'Toasted Marshmallow Mocha', label: 'Toasted Marshmallow Mocha', short: 'Toasted Marshmallow Mocha'}
];

// Payback
const EQUIPMENT_COST = 4605.21;
const COST_PER_DRINK = 2.35;
const NITRO_PRICE = 7.9;
const EQUIPMENT_LINES = [
  ['Keg system installation quote (KegMaster fridge, tap/tower, regulator, fittings, shipping, installation)', 3422.16],
  ['5-gallon Corny keg', 202.5],
  ['SpinStick 9" beverage mixer', 884.25],
  ['Mixer order shipping', 96.3]
];


const Q = 'ProductMixReport.items_sold_quantity';
const S = 'ProductMixReport.net_sales';
const T = 'ProductMixReport.local_created_at';
const r2 = (x) => Math.round(x * 100) / 100;
const sum = (rows, k) => rows.reduce((a, r) => a + (r[k] || 0), 0);

// "local_created_at" holds store-local time, so queries use UTC to avoid shifting it twice.
function range(granularity) {
  const td = {dimension: T, dateRange: [LAUNCH_DATE, '2027-12-31']};
  if (granularity) td.granularity = granularity;
  return td;
}
const atStore = {member: 'ProductMixReport.location_id', operator: 'equals', values: [LOCATION_ID]};

function localNow(now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', {timeZone: TIME_ZONE}).format(now);
  const hour = Number(new Intl.DateTimeFormat('en-GB', {timeZone: TIME_ZONE, hour: '2-digit', hourCycle: 'h23'}).format(now));
  const yday = new Date(Date.parse(today + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
  return {today, yday, hour};
}

function compute({hourly, store, trio}, now = new Date()) {
  const {today, yday, hour} = localNow(now);

  // Nitro headline numbers
  const t = hourly.filter((r) => r.date === today);
  const y = hourly.filter((r) => r.date === yday);
  const days = {};
  hourly.forEach((r) => { days[r.date] = (days[r.date] || 0) + r.units; });
  let bestDate = null, bestUnits = 0;
  Object.keys(days).forEach((k) => { if (days[k] > bestUnits) { bestUnits = days[k]; bestDate = k; } });
  const nitroSales = sum(hourly, 'net_sales');
  const storeSales = sum(store, 'net_sales');
  const launchUnits = sum(hourly, 'units');

  const nitro = {
    today_units: sum(t, 'units'),
    today_sales: r2(sum(t, 'net_sales')),
    yday_same_time_units: sum(y.filter((r) => r.hour <= hour), 'units'),
    yday_units: sum(y, 'units'),
    yday_sales: r2(sum(y, 'net_sales')),
    launch_units: launchUnits,
    launch_sales: r2(nitroSales),
    best_units: bestUnits,
    best_date: bestDate,
    store_share_pct: storeSales ? Math.round(nitroSales / storeSales * 1000) / 10 : null
  };

  // Nitro by day, launch to today, zero days filled in
  const daily = [];
  for (let ms = Date.parse(LAUNCH_DATE + 'T00:00:00Z'); ; ms += 864e5) {
    const k = new Date(ms).toISOString().slice(0, 10);
    if (k > today) break;
    const rows = hourly.filter((r) => r.date === k);
    daily.push({date: k, units: sum(rows, 'units'), net_sales: r2(sum(rows, 'net_sales')), is_today: k === today});
  }

  // Nitro today vs yesterday by hour
  let lo = 8, hi = 17;
  hourly.forEach((r) => { if (r.date === today || r.date === yday) { lo = Math.min(lo, r.hour); hi = Math.max(hi, r.hour); } });
  const todayHourly = [];
  for (let h = lo; h <= hi; h++) {
    const pick = (d) => sum(hourly.filter((r) => r.date === d && r.hour === h), 'units');
    todayHourly.push({hour: h, today: pick(today), yesterday: pick(yday)});
  }

  // Three featured drinks
  const featured = FEATURED.map((f) => {
    const rows = trio.filter((r) => r.item === f.item);
    const td = rows.filter((r) => r.date === today);
    const yd = rows.filter((r) => r.date === yday);
    return {
      key: f.key, label: f.label, short: f.short,
      units: sum(td, 'units'), net_sales: r2(sum(td, 'net_sales')),
      yday_units: sum(yd, 'units'), yday_sales: r2(sum(yd, 'net_sales')),
      launch_units: sum(rows, 'units'), launch_sales: r2(sum(rows, 'net_sales'))
    };
  });
  const featuredTotal = {
    units: sum(featured, 'units'), net_sales: r2(sum(featured, 'net_sales')),
    yday_units: sum(featured, 'yday_units'), yday_sales: r2(sum(featured, 'yday_sales'))
  };
  const byLaunch = featured.slice().sort((a, b) => b.launch_units - a.launch_units);
  const nitroRank = byLaunch.findIndex((f) => f.key === 'nitro') + 1;
  const byToday = featured.slice().sort((a, b) => b.units - a.units);
  const leader = !byToday[0].units ? null : (byToday[1] && byToday[1].units === byToday[0].units ? 'Tied' : byToday[0].short);

  // Payback: nitro sales only
  // Drink cost was $2.65 until Nov 24, $2.35 from Nov 25 on
  const OLD_COST = 2.65, COST_CHANGE = '2026-11-25';
  const costOn = (k) => (k < COST_CHANGE ? OLD_COST : COST_PER_DRINK);
  const margin = r2(NITRO_PRICE - COST_PER_DRINK);
  let run = 0, paidDate = null;
  daily.forEach((x) => { run += x.net_sales - x.units * costOn(x.date); if (!paidDate && run >= EQUIPMENT_COST) paidDate = x.date; });
  const paid = Math.max(0, r2(run));
  const remaining = Math.max(0, r2(EQUIPMENT_COST - paid));
  const fullDays = Object.keys(days).filter((k) => k < today).map((k) => days[k]).filter((u) => u >= 5);
  const avg = fullDays.length ? Math.round(sum(fullDays.map((u) => ({u})), 'u') / fullDays.length * 10) / 10 : null;
  const toGo = Math.ceil(remaining / margin);
  const daysToGo = avg ? Math.ceil(toGo / avg) : null;
  const payback = {
    equipment: EQUIPMENT_COST, cost_per_drink: COST_PER_DRINK, price: NITRO_PRICE, margin_per_drink: margin,
    breakeven_drinks: Math.ceil(EQUIPMENT_COST / margin),
    drinks_sold: launchUnits, paid_off: paid, remaining,
    pct_paid: Math.round(Math.min(1, paid / EQUIPMENT_COST) * 1000) / 10,
    drinks_to_go: toGo, avg_per_day: avg, days_to_go: daysToGo,
    payoff_date: paidDate || (daysToGo == null ? null : new Date(Date.parse(today + 'T00:00:00Z') + daysToGo * 864e5).toISOString().slice(0, 10)),
    old_cost_per_drink: OLD_COST, cost_change_date: COST_CHANGE
  };

  return {fetched_at: now.toISOString(), today, nitro, daily, todayHourly, featured, featuredTotal, nitroRank, leader, byLaunch, payback};
}

const rows = (f) => { const j = JSON.parse(fs.readFileSync(f, "utf8")); return Array.isArray(j) ? j : (j.data || []); };
const [dir = ".", label = "", out = "data.json"] = process.argv.slice(2);
const hourly = rows(path.join(dir, "hourly.json")).map((r) => { const ts = String(r[T + ".hour"] || r[T]); return {date: ts.slice(0, 10), hour: Number(ts.slice(11, 13)), units: Number(r[Q]) || 0, net_sales: Number(r[S]) || 0}; });
const store = rows(path.join(dir, "store.json")).map((r) => ({date: String(r[T + ".day"] || r[T]).slice(0, 10), net_sales: Number(r[S]) || 0}));
const trio = rows(path.join(dir, "trio.json")).map((r) => ({item: r["ProductMixReport.item_name"], date: String(r[T + ".day"] || r[T]).slice(0, 10), units: Number(r[Q]) || 0, net_sales: Number(r[S]) || 0}));
const d = compute({hourly, store, trio});
if (label) d.as_of_label = label;
fs.writeFileSync(out, JSON.stringify(d, null, 2));
console.log(d.as_of_label || d.fetched_at, "today", d.nitro.today_units, "launch", d.nitro.launch_units, "paid off", d.payback.paid_off);
