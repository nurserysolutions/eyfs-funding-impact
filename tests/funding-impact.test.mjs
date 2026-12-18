// UNIT TEST: design section 6 cases A to H, errors and edges. Run: node --test (from the plugin root).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculate, formatResult, parseNumber, InputError, CapError } from '../skills/eyfs-funding-impact/scripts/funding-impact.mjs';

const TOL = 1e-9;
function near(actual, expected, label, tol = TOL) {
  assert.ok(Math.abs(actual - expected) <= tol, `${label}: got ${actual}, expected ${expected} (tolerance ${tol})`);
}
const ss = (FD = 0, AM = 0, PM = 0) => ({ FD, AM, PM });
const zeroClaim = { fifteenStretched: 0, thirtyStretched: 0, thirtyStretchedTwoDay: 0, fifteenTerm: 0, thirtyTerm: 0 };
const claim = (c) => ({ ...zeroClaim, ...c });

// ---------- Case inputs ----------

const caseA = () => ({
  openWeeks: 38,
  sessionHours: ss(6, 3, 3),
  privateFees: ss(36, 18, 18),
  bands: {
    '3to4': {
      rates: { baseline: 5.90, projection: 6.25 },
      sessions: { total: ss(20, 10, 10), fundedBaseline: ss(15, 10, 5), fundedProjection: ss(18, 10, 5) },
      claimants: claim({ fifteenTerm: 10, thirtyTerm: 8 }),
    },
  },
});

const caseB = (fdProj = 21) => ({
  openWeeks: 51,
  sessionHours: ss(10, 5, 5),
  privateFees: ss(70, 38, 38),
  extras: { baseline: { perFundedFullDay: 6, perFundedHalfDay: 3 } },
  baselineAnnualRevenue: 160000,
  bands: {
    '3to4': {
      rates: { baseline: 5.71, projection: 6.01 },
      sessions: { total: ss(40, 10, 10), fundedBaseline: ss(20, 6, 4), fundedProjection: ss(fdProj, 6, 4) },
      claimants: claim({ fifteenStretched: 4, thirtyStretched: 10, thirtyStretchedTwoDay: 3 }),
    },
  },
});

const caseC = () => ({
  openWeeks: 51,
  sessionHours: ss(10, 5, 5),
  privateFees: ss(80, 45, 45),
  extras: { baseline: { perFundedFullDay: 8, perFundedHalfDay: 5 }, projection: { perFundedFullDay: 8, perFundedHalfDay: 5 } },
  baselineAnnualRevenue: 290000,
  bands: {
    U2: {
      rates: { baseline: 11.10, projection: 11.55 },
      sessions: { total: ss(15), fundedBaseline: ss(8), fundedProjection: ss(10) },
      claimants: claim({ thirtyStretched: 5, thirtyStretchedTwoDay: 5 }),
    },
    '2to3': {
      rates: { baseline: 8.20, projection: 8.55 },
      sessions: { total: ss(20, 5, 5), fundedBaseline: ss(12, 2), fundedProjection: ss(14, 3) },
      claimants: claim({ fifteenStretched: 4, thirtyStretched: 6 }),
    },
    '3to4': {
      rates: { baseline: 6.00, projection: 6.30 },
      sessions: { total: ss(25, 5, 5), fundedBaseline: ss(20, 5, 5), fundedProjection: ss(20, 5, 5) },
      claimants: claim({ fifteenStretched: 2, thirtyStretched: 5, fifteenTerm: 3, thirtyTerm: 4 }),
    },
  },
});

const caseD = () => ({
  openWeeks: 51,
  sessionHours: ss(10, 5, 5),
  privateFees: ss(60, 0, 0),
  bands: { '3to4': { sessions: { total: ss(10), fundedBaseline: ss(), fundedProjection: ss() }, claimants: claim({}) } },
});

const caseD2 = () => ({
  openWeeks: 51,
  sessionHours: ss(10, 5, 5),
  privateFees: ss(60, 0, 0),
  baselineAnnualRevenue: 50000,
  bands: { '3to4': { sessions: { total: ss(), fundedBaseline: ss() } } },
});

const caseE = () => ({
  openWeeks: 51,
  sessionHours: ss(10, 5, 5),
  privateFees: ss(65, 0, 0),
  extras: { baseline: { perFundedFullDay: 10, perFundedHalfDay: 0 }, projection: { perFundedFullDay: 0, perFundedHalfDay: 0 } },
  bands: {
    '3to4': {
      rates: { baseline: 5.50, projection: 5.60 },
      sessions: { total: ss(30), fundedBaseline: ss(20), fundedProjection: ss(20) },
      claimants: claim({ thirtyStretched: 10 }),
    },
  },
});

const caseE0 = () => ({
  openWeeks: 51,
  sessionHours: ss(10, 5, 5),
  privateFees: ss(60, 0, 0),
  bands: {
    '3to4': {
      rates: { baseline: 6.00, projection: 5.90 },
      sessions: { total: ss(10), fundedBaseline: ss(10), fundedProjection: ss(10) },
      claimants: claim({ thirtyStretched: 5 }),
    },
  },
});

const caseF = (withHoliday) => ({
  openWeeks: 51,
  sessionHours: ss(10, 5, 5),
  privateFees: ss(60, 0, 0),
  bands: {
    '3to4': {
      rates: { baseline: 6.00, projection: 6.30 },
      sessions: { total: ss(20), fundedBaseline: ss(15), fundedProjection: ss(15) },
      holidayWeek: withHoliday ? { total: ss(10), fundedBaseline: ss(0) } : null,
      claimants: claim({ fifteenTerm: 0, thirtyTerm: 5 }),
    },
  },
});

const caseG = (hourly) => ({
  openWeeks: 51,
  sessionHours: ss(10.5, 5, 5),
  privateFees: ss(70, 0, 0),
  privateHourlyFee: hourly,
  bands: {
    '3to4': {
      rates: { baseline: 6.00, projection: 6.30 },
      sessions: { total: ss(10), fundedBaseline: ss(10), fundedProjection: ss(10) },
      claimants: claim({ thirtyStretched: 5 }),
    },
  },
});

const caseH = () => ({
  openWeeks: 51,
  sessionHours: ss(10, 5, 5),
  privateFees: ss(75, 0, 0),
  bands: {
    '3to4': {
      rates: { baseline: 6.00, projection: 6.30 },
      sessions: { total: ss(3), fundedBaseline: ss(2.235), fundedProjection: ss(2.235) },
      claimants: claim({ thirtyStretched: 1 }),
    },
  },
});

const hasWarning = (r, re) => r.warnings.some((w) => re.test(w));
const TERM_WARN = /term-time funded children are counted as funded in every open week/;
const SCALE_WARN = /your annual figure and your typical weeks differ by/;

// ---------- Cases ----------

test('A: term-time 3-4 only', () => {
  const r = calculate(caseA());
  near(r.bands['3to4'].capTypical, 390, 'cap');
  near(r.typicalWeek.baseline.total, 1066.50, 'weekly baseline');
  near(r.typicalWeek.projection.total, 1118.25, 'weekly projection');
  near(r.revenue.baseline, 40527.00, 'annual baseline', 1e-8);
  near(r.revenue.projection, 42493.50, 'annual projection', 1e-8);
  near(r.deltaAnnual, 1966.50, 'change', 1e-8);
  near(r.deltaPercent, 1966.5 / 40527 * 100, 'percent');
  assert.equal(r.deltaPercent.toFixed(4), '4.8523');
  near(r.deltaPerOpenWeek, 51.75, 'per week');
  near(r.drivers.dFunded, 159.75, 'dFunded');
  near(r.drivers.dPaid, -108, 'dPaid');
  near(r.drivers.dHours, 18, 'dHours');
  assert.equal(r.breakEven, null);
  assert.equal(r.k, 1);
  assert.ok(!hasWarning(r, TERM_WARN), 'no term-time warning at 38 weeks');
});

test('B: stretched 3-4 with annual revenue', () => {
  const r = calculate(caseB());
  near(r.bands['3to4'].capTypical, 4 * 570 / 51 + 7 * 1140 / 51 + 60, 'cap');
  assert.equal(r.bands['3to4'].capTypical.toFixed(4), '261.1765');
  near(r.typicalWeek.projection.fundedHours, 260, 'funded hours');
  near(r.typicalWeek.baseline.total, 3357.50, 'weekly baseline');
  near(r.typicalWeek.projection.total, 3428.60, 'weekly projection', 1e-9);
  near(r.k, 160000 / 171232.5, 'k');
  assert.equal(r.k.toFixed(4), '0.9344');
  assert.ok(!hasWarning(r, SCALE_WARN), 'no scale warning');
  near(r.revenue.baseline, 160000, 'rev baseline');
  near(r.revenue.projection, 160000 / 171232.5 * (3428.6 * 51), 'rev projection', 1e-8);
  assert.equal(r.revenue.projection.toFixed(2), '163388.24');
  assert.equal(r.deltaAnnual.toFixed(2), '3388.24');
  assert.equal(r.deltaPercent.toFixed(4), '2.1176');
  assert.equal(r.deltaPerOpenWeek.toFixed(2), '66.44');
  assert.ok(r.scaled);
  assert.equal(formatResult(r).headline.perOpenWeekLabel, 'per open week, scaled to your annual figure');
  near(r.drivers.dFunded, 141.10, 'dFunded', 1e-9);
  near(r.drivers.dPaid, -70, 'dPaid');
  near(r.drivers.dHours, 10, 'dHours');
  assert.equal(r.breakEven, null);
});

test('B-over: FD22 funded is 270 h, over by 8.8235, exit 2', () => {
  assert.throws(() => calculate(caseB(22)), (e) => {
    assert.ok(e instanceof CapError);
    assert.equal(e.exitCode, 2);
    assert.match(e.message, /270 funded hours/);
    assert.match(e.message, /261\.1765/);
    assert.match(e.message, /8\.8235/);
    assert.match(e.message, /3to4/);
    return true;
  });
});

test('B-48: stretchedWeeks 48 and FD22 passes at cap 273.75', () => {
  const raw = caseB(22);
  raw.stretchedWeeks = 48;
  const r = calculate(raw);
  near(r.bands['3to4'].capTypical, 273.75, 'cap');
  near(r.typicalWeek.projection.fundedHours, 270, 'hours');
});

test('B-scale: revenue 200,000 gives k 1.1680 and the scale warning', () => {
  const raw = caseB();
  raw.baselineAnnualRevenue = 200000;
  const r = calculate(raw);
  near(r.k, 200000 / 171232.5, 'k');
  assert.equal(r.k.toFixed(4), '1.1680');
  assert.ok(hasWarning(r, SCALE_WARN));
});

test('C: mixed ages with under 2s', () => {
  const r = calculate(caseC());
  near(r.bands.U2.capTypical, 100, 'cap U2');
  near(r.bands.U2.typical.projection.fundedHours, 100, 'U2 hours at cap');
  assert.equal(r.bands['2to3'].capTypical.toFixed(2), '178.82');
  assert.equal(r.bands['3to4'].capTypical.toFixed(2), '299.12');
  near(r.typicalWeek.baseline.total, 5794.00, 'weekly baseline');
  near(r.typicalWeek.projection.total, 6067.25, 'weekly projection');
  assert.equal(r.revenue.projection.toFixed(2), '303676.65');
  assert.equal(r.deltaAnnual.toFixed(2), '13676.65');
  assert.equal(r.deltaPercent.toFixed(4), '4.7161');
  assert.equal(r.deltaPerOpenWeek.toFixed(2), '268.17');
  near(r.bands.U2.typical.baseline.total, 1512, 'U2 b');
  near(r.bands.U2.typical.projection.total, 1635, 'U2 p');
  near(r.bands['2to3'].typical.baseline.total, 2172, '2s b');
  near(r.bands['2to3'].typical.projection.total, 2247.25, '2s p');
  near(r.bands['3to4'].typical.baseline.total, 2110, '34 b');
  near(r.bands['3to4'].typical.projection.total, 2185, '34 p');
  near(r.drivers.dFunded, 638.25, 'dFunded');
  near(r.drivers.dPaid, -365, 'dPaid');
  near(r.drivers.dHours, 45, 'dHours');
  assert.ok(hasWarning(r, TERM_WARN));
  assert.ok(r.warnings.some((w) => /^3 and 4-year-olds: term-time/.test(w)), 'warning names the 3-4s band');
  assert.equal(r.warnings.filter((w) => TERM_WARN.test(w)).length, 1, 'only the 3-4s band warns');
});

test('D: no funded children, no rates given', () => {
  const r = calculate(caseD());
  near(r.bands['3to4'].capTypical, 0, 'cap 0');
  near(r.typicalWeek.baseline.total, 600, 'weekly b');
  near(r.typicalWeek.projection.total, 600, 'weekly p');
  near(r.revenue.baseline, 30600, 'annual b');
  near(r.revenue.projection, 30600, 'annual p');
  near(r.deltaAnnual, 0, 'change');
  assert.deepEqual(r.warnings, []);
});

test('D2: no sessions, revenue ignored with a warning, percent n/a', () => {
  const r = calculate(caseD2());
  assert.ok(r.warnings.includes('revenue ignored: no sessions'));
  assert.equal(r.revenue.baseline, 0);
  assert.equal(r.revenue.projection, 0);
  assert.equal(r.deltaPercent, null);
  assert.equal(formatResult(r).headline.changePercent, 'n/a');
});

test('E-next: break-even uses next year\'s paid sessions, not this year\'s', () => {
  const raw = caseE();
  raw.bands['3to4'].sessions.fundedProjection = ss(25);
  raw.bands['3to4'].claimants = claim({ thirtyStretched: 12 });
  const r = calculate(raw);
  near(r.typicalWeek.projection.paid, 325, 'paid projection');
  near(r.typicalWeek.baseline.paid, 650, 'paid baseline');
  near(r.weeklyDelta, -225, 'weekly change');
  near(r.breakEven.upliftPercent, 225 / 325 * 100, 'break-even on 325, not 650');
});

test('C at cap passes; 0.5 h over the cap is exit 2', () => {
  const raw = caseC();
  raw.bands.U2.sessions.fundedProjection = ss(10.05);
  raw.bands.U2.sessions.total = ss(15);
  assert.throws(() => calculate(raw), (e) => e instanceof CapError && /U2/.test(e.message) && /100\.5 funded hours/.test(e.message));
});

test('holiday-week cap has no term-time part: funded holiday hours with term-only claims is exit 2', () => {
  const raw = caseF(true);
  raw.bands['3to4'].holidayWeek.fundedBaseline = ss(5);
  assert.throws(() => calculate(raw), (e) => e instanceof CapError && /holiday week/.test(e.message) && /cap of 0 hours/.test(e.message));
});

test('E: shortfall and break-even', () => {
  const r = calculate(caseE());
  near(r.typicalWeek.baseline.total, 1950, 'weekly b');
  near(r.typicalWeek.projection.total, 1770, 'weekly p');
  near(r.revenue.baseline, 99450, 'annual b');
  near(r.revenue.projection, 90270, 'annual p', 1e-8);
  near(r.deltaAnnual, -9180, 'change', 1e-8);
  assert.equal(r.deltaPercent.toFixed(4), '-9.2308');
  near(r.deltaPerOpenWeek, -180, 'per week');
  near(r.typicalWeek.projection.paid, 650, 'paid projection');
  near(r.breakEven.upliftPercent, 180 / 650 * 100, 'break-even');
  assert.equal(r.breakEven.upliftPercent.toFixed(4), '27.6923');
});

test('E0: no paid sessions, break-even null with text', () => {
  const r = calculate(caseE0());
  near(r.typicalWeek.baseline.total, 600, 'b');
  near(r.typicalWeek.projection.total, 590, 'p');
  assert.equal(r.breakEven.upliftPercent, null);
  assert.equal(r.breakEven.note, 'no paid sessions, so a fee rise cannot close the gap');
  assert.equal(formatResult(r).breakEven, 'no paid sessions, so a fee rise cannot close the gap');
});

test('F1: term-time claims, no holiday week', () => {
  const r = calculate(caseF(false));
  near(r.bands['3to4'].capTypical, 150, 'cap');
  near(r.typicalWeek.baseline.total, 1200, 'b');
  near(r.typicalWeek.projection.total, 1245, 'p');
  near(r.revenue.baseline, 61200, 'annual b');
  near(r.revenue.projection, 63495, 'annual p');
  near(r.deltaAnnual, 2295, 'change', 1e-8);
  assert.ok(hasWarning(r, TERM_WARN));
});

test('F2: with a holiday week', () => {
  const r = calculate(caseF(true));
  near(r.holidayWeek.baseline.total, 600, 'holiday b');
  near(r.holidayWeek.projection.total, 600, 'holiday p');
  near(r.revenue.baseline, 53400, 'annual b');
  near(r.revenue.projection, 55110, 'annual p');
  near(r.deltaAnnual, 1710, 'change', 1e-8);
  near(r.deltaAnnual, 150 * 0.30 * 38, 'change = 150 h x 0.30 x 38', 1e-8);
  assert.equal(r.deltaPercent.toFixed(4), '3.2022');
  assert.equal(r.deltaPerOpenWeek.toFixed(4), '33.5294');
  assert.ok(!hasWarning(r, TERM_WARN));
  near(r.bands['3to4'].capHoliday, 0, 'holiday cap has no term part');
});

test('G1: long day with an hourly fee', () => {
  const r = calculate(caseG(7));
  assert.equal(r.bands['3to4'].capTypical.toFixed(4), '111.7647');
  near(r.typicalWeek.baseline.fundedHours, 100, 'funded hours');
  near(r.bands['3to4'].typical.baseline.overHours, 5, 'over hours');
  near(r.bands['3to4'].typical.baseline.overValue, 35, 'over value');
  near(r.typicalWeek.baseline.total, 635, 'b');
  near(r.typicalWeek.projection.total, 665, 'p');
  near(r.revenue.baseline, 32385, 'annual b');
  near(r.revenue.projection, 33915, 'annual p');
  near(r.deltaAnnual, 1530, 'change', 1e-8);
  assert.ok(!r.warnings.some((w) => /count as £0/.test(w)));
});

test('G2: long day without an hourly fee', () => {
  const r = calculate(caseG(null));
  near(r.typicalWeek.baseline.total, 600, 'b');
  near(r.typicalWeek.projection.total, 630, 'p');
  assert.ok(r.warnings.includes('funded sessions over 10 hours: the extra hours are chargeable, but no hourly fee was given, so they count as £0'));
});

test('H: decimal funded count', () => {
  const r = calculate(caseH());
  assert.equal(r.bands['3to4'].capTypical.toFixed(4), '22.3529');
  near(r.typicalWeek.projection.fundedHours, 22.35, 'hours', 1e-9);
  near(r.typicalWeek.baseline.total, 191.475, 'b', 1e-9);
  near(r.typicalWeek.projection.total, 198.18, 'p', 1e-9);
  near(r.revenue.baseline, 9765.225, 'annual b', 1e-8);
  near(r.revenue.projection, 10107.18, 'annual p', 1e-8);
  near(r.deltaAnnual, 341.955, 'change', 1e-8);
});

// ---------- Errors and edges ----------

function throwsInput(raw, re) {
  assert.throws(() => calculate(raw), (e) => {
    assert.ok(e instanceof InputError, `expected InputError, got ${e && e.name}: ${e && e.message}`);
    assert.equal(e.exitCode, 1);
    if (re) assert.match(e.message, re);
    return true;
  });
}

test('caps on, claimants missing for a funded band: exit 1', () => {
  const raw = caseB();
  delete raw.bands['3to4'].claimants;
  throwsInput(raw, /bands\.3to4\.claimants/);
});

test('caps off, claimants missing: runs', () => {
  const raw = caseB(22);
  delete raw.bands['3to4'].claimants;
  raw.enforceCaps = false;
  const r = calculate(raw);
  near(r.typicalWeek.projection.fundedHours, 270, 'hours, no cap check');
});

test('a negative value: exit 1 naming the field', () => {
  const raw = caseB();
  raw.bands['3to4'].sessions.total.AM = -1;
  throwsInput(raw, /bands\.3to4\.sessions\.total\.AM.*negative/);
});

test('"abc" as a fee: exit 1 naming the field', () => {
  const raw = caseB();
  raw.privateFees.FD = 'abc';
  throwsInput(raw, /privateFees\.FD: "abc" is not a number/);
});

test('missing required number: exit 1 naming the field, never a silent 0', () => {
  const raw = caseB();
  delete raw.privateFees.PM;
  throwsInput(raw, /privateFees\.PM: missing/);
  const raw2 = caseB();
  delete raw2.openWeeks;
  throwsInput(raw2, /openWeeks: missing/);
  const raw3 = caseB();
  raw3.sessionHours.FD = '';
  throwsInput(raw3, /sessionHours\.FD/);
  const raw4 = caseB();
  raw4.sessionHours.FD = true;
  throwsInput(raw4, /sessionHours\.FD/);
});

test('"£6.25" and "1,140" parse to 6.25 and 1140', () => {
  assert.equal(parseNumber('£6.25', 'x'), 6.25);
  assert.equal(parseNumber('1,140', 'x'), 1140);
  assert.equal(parseNumber(' £160,000.50 ', 'x'), 160000.5);
  assert.equal(parseNumber('2.235', 'x'), 2.235);
  assert.throws(() => parseNumber('1,14', 'x'), InputError);
  assert.throws(() => parseNumber('6.25p', 'x'), InputError);
  assert.throws(() => parseNumber('Infinity', 'x'), InputError);
  const raw = caseB();
  raw.bands['3to4'].rates.projection = '£6.01';
  raw.baselineAnnualRevenue = '£160,000';
  const r = calculate(raw);
  assert.equal(r.revenue.projection.toFixed(2), '163388.24');
});

test('a funded band with no rate for that year: exit 1', () => {
  const raw = caseB();
  delete raw.bands['3to4'].rates.projection;
  throwsInput(raw, /bands\.3to4\.rates\.projection: missing/);
});

test('cap 0 with funded hours above 0: exit 2', () => {
  const raw = caseE0();
  raw.bands['3to4'].claimants = claim({});
  assert.throws(() => calculate(raw), (e) => e instanceof CapError && e.exitCode === 2 && /cap of 0 hours/.test(e.message));
});

test('weeks 60 clamps to 52, weeks 30 clamps to 38, each with a warning', () => {
  const a = caseD(); a.openWeeks = 60;
  const ra = calculate(a);
  assert.equal(ra.weeks, 52);
  assert.ok(ra.warnings.includes('open weeks 60 is outside 38 to 52; 52 weeks used'));
  near(ra.revenue.baseline, 600 * 52, 'annual at 52');
  const b = caseD(); b.openWeeks = 30;
  const rb = calculate(b);
  assert.equal(rb.weeks, 38);
  assert.ok(rb.warnings.includes('open weeks 30 is outside 38 to 52; 38 weeks used'));
});

test('funded > total: clamped with a warning', () => {
  const raw = caseD();
  raw.bands['3to4'] = {
    rates: { baseline: 6, projection: 6.3 },
    sessions: { total: ss(10), fundedBaseline: ss(12) },
    claimants: claim({ thirtyStretched: 10 }),
  };
  const r = calculate(raw);
  near(r.typicalWeek.baseline.fundedHours, 100, 'clamped to 10 sessions');
  assert.ok(r.warnings.some((w) => /funded sessions \(12\) are more than total sessions \(10\); counted as 10/.test(w)));
});

test('stretchedWeeks outside 38 to 52: exit 1', () => {
  const raw = caseB(); raw.stretchedWeeks = 30;
  throwsInput(raw, /stretchedWeeks/);
});

test('unknown band key: exit 1', () => {
  const raw = caseB(); raw.bands.fours = raw.bands['3to4'];
  throwsInput(raw, /bands\.fours: unknown band/);
});

// ---------- Fix round 1 (design brief-v3 section 10) ----------

const caseI3 = () => ({
  openWeeks: 51,
  sessionHours: ss(10, 5, 5),
  privateFees: ss(60, 0, 0),
  bands: {
    '3to4': {
      rates: { baseline: 6.00, projection: 5.50 },
      sessions: { total: ss(20), fundedBaseline: ss(15), fundedProjection: ss(15) },
      holidayWeek: { total: ss(20), fundedBaseline: ss(0) },
      claimants: claim({ thirtyTerm: 5 }),
    },
  },
});

test('10.1 I3: break-even over the year with a holiday week is 10.5556%', () => {
  const r = calculate(caseI3());
  near(r.modelledAnnual.baseline, 61200, 'annual b');
  near(r.modelledAnnual.projection, 58350, 'annual p');
  near(r.breakEven.annualGap, 2850, 'annual gap', 1e-8);
  near(r.breakEven.annualPaidProjection, 27000, 'annual paid', 1e-8);
  near(r.breakEven.upliftPercent, 2850 / 27000 * 100, 'uplift');
  assert.equal(r.breakEven.upliftPercent.toFixed(4), '10.5556');
  assert.equal(formatResult(r).breakEven, 'raise private fees by 10.56% to close the gap over the year');
});

test('10.1 E keeps 27.6923% and the new wording; no fall gives no fee rise', () => {
  const r = calculate(caseE());
  assert.equal(r.breakEven.upliftPercent.toFixed(4), '27.6923');
  near(r.breakEven.annualPaidProjection, 650 * 51, 'annual paid');
  assert.equal(formatResult(r).breakEven, 'raise private fees by 27.69% to close the gap over the year');
  assert.equal(formatResult(calculate(caseA())).breakEven, 'no fee rise needed: income over the year does not fall');
});

// 10.2: one test per level. Each mutates a known-good input and must give exit 1 naming the path and the allowed keys.
const UNKNOWN_KEY_CASES = [
  ['top level', (r) => { r.baselineRevenue = 1; }, /^baselineRevenue: unknown key; use labels, openWeeks/],
  ['labels', (r) => { r.labels = { baseline: '2026/27', projecton: '2027/28' }; }, /^labels\.projecton: unknown key; use baseline, projection$/],
  ['sessionHours', (r) => { r.sessionHours.Fd = 10; }, /^sessionHours\.Fd: unknown key; use FD, AM, PM$/],
  ['privateFees', (r) => { r.privateFees.FULL = 70; }, /^privateFees\.FULL: unknown key; use FD, AM, PM$/],
  ['extras', (r) => { r.extras.thisYear = {}; }, /^extras\.thisYear: unknown key; use baseline, projection$/],
  ['extras.baseline', (r) => { r.extras.baseline.perFundedFullday = 6; }, /^extras\.baseline\.perFundedFullday: unknown key; use perFundedFullDay, perFundedHalfDay$/],
  ['extras.projection', (r) => { r.extras.projection = { perFundedHalfday: 3 }; }, /^extras\.projection\.perFundedHalfday: unknown key/],
  ['bands', (r) => { r.bands['3-4'] = r.bands['3to4']; }, /^bands\.3-4: unknown band; use U2, 2to3, 3to4$/],
  ['band', (r) => { r.bands['3to4'].holidayweek = null; }, /^bands\.3to4\.holidayweek: unknown key; use rates, sessions, holidayWeek, claimants$/],
  ['sessions', (r) => { r.bands['3to4'].sessions.fundedprojection = ss(21, 6, 4); }, /^bands\.3to4\.sessions\.fundedprojection: unknown key; use total, fundedBaseline, fundedProjection$/],
  ['holidayWeek', (r) => { r.bands['3to4'].holidayWeek = { total: ss(10), fundedBaseline: ss(), funded: ss() }; }, /^bands\.3to4\.holidayWeek\.funded: unknown key/],
  ['session set (total)', (r) => { r.bands['3to4'].sessions.total.Am = 1; }, /^bands\.3to4\.sessions\.total\.Am: unknown key; use FD, AM, PM$/],
  ['session set (fundedProjection)', (r) => { r.bands['3to4'].sessions.fundedProjection.pm = 4; }, /^bands\.3to4\.sessions\.fundedProjection\.pm: unknown key/],
  ['rates', (r) => { r.bands['3to4'].rates.next = 6.01; }, /^bands\.3to4\.rates\.next: unknown key; use baseline, projection$/],
  ['claimants', (r) => { r.bands['3to4'].claimants.thirty = 10; }, /^bands\.3to4\.claimants\.thirty: unknown key; use fifteenStretched, thirtyStretched, thirtyStretchedTwoDay, fifteenTerm, thirtyTerm$/],
];
for (const [level, mutate, re] of UNKNOWN_KEY_CASES) {
  test(`10.2 unknown key refused: ${level}`, () => {
    const raw = caseB();
    raw.extras.projection = { perFundedFullDay: 6, perFundedHalfDay: 3 };
    calculate(raw); // the good input runs
    mutate(raw);
    throwsInput(raw, re);
  });
}

test('10.2 an object field given as something else is refused, not ignored', () => {
  const a = caseB(); a.labels = '2026/27';
  throwsInput(a, /^labels: must be an object/);
  const b = caseB(); b.bands['3to4'].rates = 6.01;
  throwsInput(b, /^bands\.3to4\.rates: must be an object/);
  const c = caseB(); c.extras.baseline = 6;
  throwsInput(c, /^extras\.baseline: must be an object/);
  const d = caseB(); d.labels = { baseline: 2026, projection: '2027/28' };
  throwsInput(d, /^labels\.baseline: must be text/);
});

test('10.3a caps off: the result says the cap check was not done', () => {
  const raw = caseB(); raw.enforceCaps = false;
  const r = calculate(raw);
  assert.ok(r.warnings.includes('cap check not done: funded hours were not checked against the 15 and 30-hour entitlements'));
  assert.ok(!calculate(caseB()).warnings.some((w) => /cap check not done/.test(w)), 'not when caps are on');
});

test('10.3b no claimants, no holiday week, open over 38 weeks: the term-time risk is said', () => {
  const raw = caseF(false);
  delete raw.bands['3to4'].claimants;
  raw.enforceCaps = false;
  const r = calculate(raw);
  assert.ok(r.warnings.includes('3 and 4-year-olds: if any funded child in this band is term-time only, the funded change may be overstated; give a holiday week'));
  const at38 = caseF(false); delete at38.bands['3to4'].claimants; at38.enforceCaps = false; at38.openWeeks = 38;
  assert.ok(!calculate(at38).warnings.some((w) => /term-time only/.test(w)), 'not at 38 weeks');
  const withH = caseF(true); delete withH.bands['3to4'].claimants; withH.enforceCaps = false;
  assert.ok(!calculate(withH).warnings.some((w) => /term-time only/.test(w)), 'not with a holiday week');
  assert.ok(!calculate(caseD()).warnings.some((w) => /term-time only/.test(w)), 'not with no funded sessions');
});

test('10.4 the same label for both years: exit 1', () => {
  const raw = caseD(); raw.labels = { baseline: '2027/28', projection: '2027/28' };
  throwsInput(raw, /^labels: both years are "2027\/28"/);
  const raw2 = caseD(); raw2.labels = { baseline: '2027/28' };
  throwsInput(raw2, /^labels: both years are "2027\/28"/);
});

test('10.5 a holiday week at 38 weeks is ignored, not cap-checked, with a warning', () => {
  const raw = caseF(true);
  raw.openWeeks = 38;
  raw.bands['3to4'].holidayWeek = { total: ss(10), fundedBaseline: ss(5) }; // 50 h against a holiday cap of 0
  const r = calculate(raw);
  assert.ok(r.warnings.includes('holiday week ignored: open 38 weeks'));
  assert.equal(r.useHolidayWeek, false);
  assert.equal(r.holidayWeek, null);
  near(r.revenue.baseline, 1200 * 38, 'typical week x 38');
  const clamped = caseF(true); clamped.openWeeks = 30;
  assert.ok(calculate(clamped).warnings.includes('holiday week ignored: open 38 weeks'), 'also when clamped to 38');
  assert.ok(!calculate(caseF(true)).warnings.some((w) => /holiday week ignored/.test(w)), 'not at 51 weeks');
});

test('10.6 the exit-2 message names claimant counts taken as 0', () => {
  const raw = caseE0(); raw.bands['3to4'].claimants = {};
  assert.throws(() => calculate(raw), (e) => e instanceof CapError
    && e.message.endsWith('(claimant counts not given were taken as 0: fifteenStretched, thirtyStretched, fifteenTerm, thirtyTerm)'));
  const raw2 = caseB(22); // all five counts given
  assert.throws(() => calculate(raw2), (e) => e instanceof CapError && !/taken as 0/.test(e.message));
  const raw3 = caseB(22); delete raw3.bands['3to4'].claimants.fifteenTerm;
  assert.throws(() => calculate(raw3), (e) => /taken as 0: fifteenTerm\)$/.test(e.message));
});

// Design section 11 item 4 (Calvin N1): the two-day count is never asked, so it is never named as taken as 0.
test('11.4 the exit-2 message does not name thirtyStretchedTwoDay; it still names other defaulted counts', () => {
  const only = caseB(23); delete only.bands['3to4'].claimants.thirtyStretchedTwoDay; // 280 h against 268.2353
  assert.throws(() => calculate(only), (e) => e instanceof CapError
    && /over the cap of 268\.2353/.test(e.message) && !/taken as 0/.test(e.message) && !/thirtyStretchedTwoDay/.test(e.message));
  const both = caseB(23); delete both.bands['3to4'].claimants.thirtyStretchedTwoDay; delete both.bands['3to4'].claimants.thirtyTerm;
  assert.throws(() => calculate(both), (e) => e instanceof CapError
    && e.message.endsWith('(claimant counts not given were taken as 0: thirtyTerm)'));
});

// Design section 11 item 5 (Calvin N3): labels are compared after trimming spaces and ignoring case.
test('11.5 labels equal after trim and case are exit 1', () => {
  const sp = caseD(); sp.labels = { baseline: '2027/28', projection: ' 2027/28 ' };
  throwsInput(sp, /^labels: both years are "2027\/28"/);
  const cs = caseD(); cs.labels = { baseline: 'Year A', projection: 'year a' };
  throwsInput(cs, /^labels: both years are/);
  const ok = caseD(); ok.labels = { baseline: '2026/27', projection: ' 2027/28 ' };
  assert.equal(calculate(ok).labels.projection, ' 2027/28 ', 'different labels still pass');
});

// Design section 11 item 3 (Mach M12): "hr" and "hrs" are hours too, as well as "h" and "hours".
test('11.3 "hr" and "hrs" are hours in a funded field, like "h" and "hours"', () => {
  const h = calculate(caseH());
  for (const form of ['22.35hr', '22.35 hr', '22.35hrs', '22.35 HRS', ' 22.35Hr ', '22.35h', '22.35 hours']) {
    const raw = caseH();
    raw.bands['3to4'].sessions.fundedBaseline.FD = form;
    raw.bands['3to4'].sessions.fundedProjection.FD = form;
    const r = calculate(raw);
    near(r.typicalWeek.projection.fundedHours, 22.35, `${form} hours`);
    near(r.deltaAnnual, h.deltaAnnual, `${form} change`, 1e-8);
    assert.equal(r.inputs.fundedHoursConverted.length, 2, `${form} converted`);
  }
  const bad = caseH(); bad.bands['3to4'].sessions.fundedBaseline.FD = 'abchrs';
  throwsInput(bad, /fundedBaseline\.FD: "abchrs" is not a number of hours/);
  const am = caseC(); am.bands['2to3'].sessions.fundedBaseline.AM = '10hrs'; // 5 h AM sessions: 2 sessions
  near(calculate(am).bands['2to3'].typical.baseline.fundedHours, calculate(caseC()).bands['2to3'].typical.baseline.fundedHours, 'AM 10hrs = AM 2');
  const totalHr = caseH(); totalHr.bands['3to4'].sessions.total.FD = '30hrs';
  throwsInput(totalHr, /sessions\.total\.FD: "30hrs" is not a number/);
});

test('10.7 "22.35h" funded FD with 10 h sessions equals case H', () => {
  const h = calculate(caseH());
  for (const form of ['22.35h', '22.35 hours', ' 22.35H ']) {
    const raw = caseH();
    raw.bands['3to4'].sessions.fundedBaseline.FD = form;
    raw.bands['3to4'].sessions.fundedProjection.FD = form;
    const r = calculate(raw);
    near(r.typicalWeek.projection.fundedHours, 22.35, `${form} hours`);
    near(r.typicalWeek.baseline.total, h.typicalWeek.baseline.total, `${form} weekly b`);
    near(r.typicalWeek.projection.total, h.typicalWeek.projection.total, `${form} weekly p`);
    near(r.revenue.baseline, h.revenue.baseline, `${form} annual b`, 1e-8);
    near(r.revenue.projection, h.revenue.projection, `${form} annual p`, 1e-8);
    near(r.deltaAnnual, 341.955, `${form} change`, 1e-8);
    assert.equal(r.inputs.fundedHoursConverted.length, 2);
  }
  const raw = caseH(); raw.bands['3to4'].sessions.fundedBaseline.FD = '22.35h'; delete raw.bands['3to4'].sessions.fundedProjection;
  assert.deepEqual(formatResult(calculate(raw)).fundedHoursConverted,
    ['bands.3to4.sessions.fundedBaseline.FD: 22.35 funded hours given, taken as 2.235 sessions of 10 hours']);
});

test('10.7 hours use min(session length, 10); bad hours are exit 1', () => {
  const g = caseG(7); // FD 10.5 h: funded hours per FD session are 10
  g.bands['3to4'].sessions.fundedBaseline.FD = '100h';
  g.bands['3to4'].sessions.fundedProjection.FD = '100h';
  near(calculate(g).bands['3to4'].typical.baseline.overHours, 5, '10 sessions of 10.5 h');
  const zero = caseH(); zero.sessionHours.AM = 0; zero.bands['3to4'].sessions.fundedBaseline.AM = '5h';
  throwsInput(zero, /fundedBaseline\.AM: "5h" is hours, but the AM session length is 0/);
  const pound = caseH(); pound.bands['3to4'].sessions.fundedBaseline.FD = '£22h';
  throwsInput(pound, /fundedBaseline\.FD/);
  const word = caseH(); word.bands['3to4'].sessions.fundedBaseline.FD = 'abch';
  throwsInput(word, /fundedBaseline\.FD: "abch" is not a number of hours/);
  const neg = caseH(); neg.bands['3to4'].sessions.fundedBaseline.FD = '-5h';
  throwsInput(neg, /fundedBaseline\.FD: -5 is negative/);
  const total = caseH(); total.bands['3to4'].sessions.total.FD = '30h';
  throwsInput(total, /sessions\.total\.FD: "30h" is not a number/);
});

test('10.8 rate sense check: 0, above £25, or a change over 25% is a warning, never an error', () => {
  const RATE_WARN = /check (this rate|both rates) against your LA's rate letter/;
  assert.ok(!calculate(caseB()).warnings.some((w) => RATE_WARN.test(w)), 'no warning on normal rates');
  const z = caseB(); z.bands['3to4'].rates.projection = 0;
  const rz = calculate(z);
  assert.ok(rz.warnings.includes("3 and 4-year-olds: the 2027/28 hourly rate is £0; check this rate against your LA's rate letter"));
  const hi = caseB(); hi.bands['3to4'].rates.projection = '1e2';
  const rh = calculate(hi);
  assert.ok(rh.warnings.includes("3 and 4-year-olds: the 2027/28 hourly rate of £100 is above £25 an hour; check this rate against your LA's rate letter"));
  assert.ok(rh.warnings.some((w) => /changes by 1651\.3% from 2026\/27 to 2027\/28/.test(w)));
  const jump = caseB(); jump.bands['3to4'].rates = { baseline: 5.71, projection: 7.20 };
  assert.ok(calculate(jump).warnings.some((w) => /changes by 26\.1%/.test(w)));
  const edge = caseB(); edge.bands['3to4'].rates = { baseline: 4, projection: 5 }; // exactly 25%
  assert.ok(!calculate(edge).warnings.some((w) => RATE_WARN.test(w)), 'exactly 25% does not warn');
  const notReq = caseD(); notReq.bands['3to4'].rates = { baseline: 0, projection: 99 };
  assert.ok(!calculate(notReq).warnings.some((w) => RATE_WARN.test(w)), 'a rate not used is not checked');
});

test('formatResult gives pennies and signs', () => {
  const f = formatResult(calculate(caseE()));
  assert.equal(f.headline.change, '-£9,180.00');
  assert.equal(f.headline.changePercent, '-9.23%');
  assert.equal(f.headline.annualIncome['2026/27'], '£99,450.00');
  assert.match(f.breakEven, /27\.69%/);
  const fb = formatResult(calculate(caseB()));
  assert.equal(fb.headline.change, '+£3,388.24');
  assert.equal(fb.headline.changePerOpenWeek, '+£66.44');
  assert.equal(fb.drivers.label, 'typical week, before scaling');
});
