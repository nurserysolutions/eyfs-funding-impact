// UNIT TEST: parity with the original calculator (calculations.jsx). Design section 6, "Parity".
// Set EYF_ORIGINAL_CALC to the path of the original calculations.jsx to run it; skipped when unset.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculate } from '../skills/eyfs-funding-impact/scripts/funding-impact.mjs';

const ORIGINAL = process.env.EYF_ORIGINAL_CALC;
const skip = ORIGINAL ? false : 'EYF_ORIGINAL_CALC is not set';
const TOL = 1e-9;
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const S = ['FD', 'AM', 'PM'];
const Y = { baseline: '2425', projection: '2526' };

let originalPromise = null;
function loadOriginal() {
  if (!originalPromise) {
    const src = readFileSync(ORIGINAL, 'utf8');
    originalPromise = import('data:text/javascript,' + encodeURIComponent(src)).then((m) => m.calculateResults);
  }
  return originalPromise;
}

function near(a, e, label) {
  const tol = TOL;
  assert.ok(Math.abs(a - e) <= tol, `${label}: port ${a}, original ${e}`);
}

/**
 * A parity case: per band, per-day cells {total, funded} for each year.
 * Returns [portInput, originalFormData].
 */
function build(c) {
  const port = {
    openWeeks: c.weeks,
    sessionHours: c.h,
    privateFees: c.fees,
    extras: { baseline: c.ex24, projection: c.ex25 },
    baselineAnnualRevenue: c.actual === undefined ? null : c.actual,
    enforceCaps: false,
    bands: {},
  };
  const fd = {
    ageBands: Object.keys(c.bands),
    openWeeks: c.weeks,
    sessionHours: c.h,
    privateFees: c.fees,
    extras2425: c.ex24,
    extras2526: c.ex25,
    laRates2425: {},
    laRates2526: {},
    annualisationMethod: c.actual === undefined ? 'none' : 'snapshot',
    annual2425Actual: c.actual === undefined ? null : c.actual,
    grid2425: {},
    grid2526: {},
  };
  for (const [b, v] of Object.entries(c.bands)) {
    const sum = (key) => {
      const o = { FD: 0, AM: 0, PM: 0 };
      for (const d of DAYS) for (const s of S) o[s] += v.days[d][s][key];
      return o;
    };
    const total = sum('total');
    port.bands[b] = {
      rates: { baseline: v.r[0], projection: v.r[1] },
      sessions: { total, fundedBaseline: sum('f24'), fundedProjection: sum('f25') },
    };
    fd.laRates2425[b] = { total_rate: v.r[0] };
    fd.laRates2526[b] = { total_rate: v.r[1] };
    for (const [gk, fk] of [['grid2425', 'f24'], ['grid2526', 'f25']]) {
      fd[gk][b] = {};
      for (const d of DAYS) {
        fd[gk][b][d] = {};
        for (const s of S) fd[gk][b][d][s] = { total: v.days[d][s].total, funded: v.days[d][s][fk] };
      }
    }
  }
  return [port, fd];
}

/** Put weekly totals on Monday (the original only sums the days). */
function monday(total, f24, f25) {
  const days = {};
  for (const d of DAYS) {
    days[d] = {};
    for (const s of S) {
      days[d][s] = d === 'Monday'
        ? { total: total[s] || 0, f24: f24[s] || 0, f25: f25[s] || 0 }
        : { total: 0, f24: 0, f25: 0 };
    }
  }
  return days;
}

function compare(name, port, fd, calculateResults) {
  const p = calculate(port);
  const o = calculateResults(fd);
  near(p.revenue.baseline, o.revenue2425, `${name} revenue2425`);
  near(p.revenue.projection, o.revenue2526, `${name} revenue2526`);
  near(p.deltaAnnual, o.deltaAnnual, `${name} deltaAnnual`);
  near(p.deltaPerOpenWeek, o.deltaWeekly, `${name} deltaWeekly`);
  for (const b of Object.keys(port.bands)) {
    for (const [y, oy] of Object.entries(Y)) {
      const pw = p.bands[b].typical[y];
      const ow = o.byBand[b]['revenue' + oy];
      near(pw.funded, ow.funded, `${name} ${b} ${y} funded`);
      near(pw.paid, ow.paid, `${name} ${b} ${y} paid`);
      near(pw.fundedHours, ow.hours.funded, `${name} ${b} ${y} hours`);
    }
  }
}

const H = { FD: 10, AM: 5, PM: 5 };
const Z = { perFundedFullDay: 0, perFundedHalfDay: 0 };
const exC = { perFundedFullDay: 8, perFundedHalfDay: 5 };
const CASES = {
  A: { weeks: 38, h: { FD: 6, AM: 3, PM: 3 }, fees: { FD: 36, AM: 18, PM: 18 }, ex24: Z, ex25: Z,
    bands: { '3to4': { r: [5.90, 6.25], days: monday({ FD: 20, AM: 10, PM: 10 }, { FD: 15, AM: 10, PM: 5 }, { FD: 18, AM: 10, PM: 5 }) } } },
  B: { weeks: 51, h: H, fees: { FD: 70, AM: 38, PM: 38 }, ex24: { perFundedFullDay: 6, perFundedHalfDay: 3 }, ex25: { perFundedFullDay: 6, perFundedHalfDay: 3 }, actual: 160000,
    bands: { '3to4': { r: [5.71, 6.01], days: monday({ FD: 40, AM: 10, PM: 10 }, { FD: 20, AM: 6, PM: 4 }, { FD: 21, AM: 6, PM: 4 }) } } },
  C: { weeks: 51, h: H, fees: { FD: 80, AM: 45, PM: 45 }, ex24: exC, ex25: exC, actual: 290000,
    bands: {
      U2: { r: [11.10, 11.55], days: monday({ FD: 15 }, { FD: 8 }, { FD: 10 }) },
      '2to3': { r: [8.20, 8.55], days: monday({ FD: 20, AM: 5, PM: 5 }, { FD: 12, AM: 2 }, { FD: 14, AM: 3 }) },
      '3to4': { r: [6.00, 6.30], days: monday({ FD: 25, AM: 5, PM: 5 }, { FD: 20, AM: 5, PM: 5 }, { FD: 20, AM: 5, PM: 5 }) },
    } },
  D: { weeks: 51, h: H, fees: { FD: 60, AM: 0, PM: 0 }, ex24: Z, ex25: Z,
    bands: { '3to4': { r: [6, 6.3], days: monday({ FD: 10 }, {}, {}) } } },
  E: { weeks: 51, h: H, fees: { FD: 65, AM: 0, PM: 0 }, ex24: { perFundedFullDay: 10, perFundedHalfDay: 0 }, ex25: Z,
    bands: { '3to4': { r: [5.50, 5.60], days: monday({ FD: 30 }, { FD: 20 }, { FD: 20 }) } } },
};

for (const [name, c] of Object.entries(CASES)) {
  test(`parity ${name}`, { skip }, async () => {
    const calculateResults = await loadOriginal();
    const [port, fd] = build(c);
    compare(name, port, fd, calculateResults);
  });
}

// Seeded generator (mulberry32), so a failure is repeatable.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('parity: 500-case seeded sweep', { skip }, async () => {
  const calculateResults = await loadOriginal();
  const rand = rng(20261211);
  const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const money = (lo, hi) => Math.round((lo + rand() * (hi - lo)) * 100) / 100;
  const allBands = ['U2', '2to3', '3to4'];
  for (let i = 0; i < 500; i++) {
    const bandList = allBands.filter(() => rand() < 0.7);
    if (bandList.length === 0) bandList.push(allBands[int(0, 2)]);
    const c = {
      weeks: int(30, 60),
      h: { FD: int(1, 10), AM: int(1, 10), PM: int(1, 10) },
      fees: { FD: money(0, 120), AM: money(0, 70), PM: money(0, 70) },
      ex24: { perFundedFullDay: money(0, 15), perFundedHalfDay: money(0, 8) },
      ex25: { perFundedFullDay: money(0, 15), perFundedHalfDay: money(0, 8) },
      bands: {},
    };
    if (rand() < 0.5) c.actual = money(1000, 500000);
    for (const b of bandList) {
      const days = {};
      for (const d of DAYS) {
        days[d] = {};
        for (const s of S) {
          const total = int(0, 12);
          days[d][s] = { total, f24: int(0, total), f25: int(0, total) };
        }
      }
      c.bands[b] = { r: [money(4, 14), money(4, 14)], days };
    }
    const [port, fd] = build(c);
    compare(`sweep #${i}`, port, fd, calculateResults);
  }
});
