#!/usr/bin/env node
// EYFS Funding Impact: compares a nursery's income this year with next year.
// One file, no dependencies, Node 18 or later. No network, no disk writes.
// It reads one JSON input (a file or stdin) and prints one JSON result.
//
// Usage:
//   node funding-impact.mjs input.json     read the input from a file
//   node funding-impact.mjs -              read the input from stdin
//   node funding-impact.mjs --template     print a filled-in example input
// Exit codes: 0 OK, 1 input error, 2 funded hours over the cap.

import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SESSIONS = ['FD', 'AM', 'PM'];
export const BANDS = ['U2', '2to3', '3to4'];
export const BAND_NAMES = { U2: 'Under 2s', '2to3': '2-year-olds', '3to4': '3 and 4-year-olds' };
const YEARS = ['baseline', 'projection'];
const MAX_FUNDED_SESSION_HOURS = 10;
const EPS = 1e-9;

export class InputError extends Error {
  constructor(message) { super(message); this.name = 'InputError'; this.exitCode = 1; }
}
export class CapError extends Error {
  constructor(message) { super(message); this.name = 'CapError'; this.exitCode = 2; }
}

const isMissing = (v) => v === undefined || v === null;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Parse one number. Accepts a number or a string such as "£1,140.50". Never a silent 0. */
export function parseNumber(value, path) {
  let n;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string') {
    let s = value.trim();
    if (s.startsWith('£')) s = s.slice(1).trim();
    if (s.includes(',')) {
      if (!/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
        throw new InputError(`${path}: "${value}" is not a number`);
      }
      s = s.replace(/,/g, '');
    }
    if (s === '' || !/^-?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/.test(s)) {
      throw new InputError(`${path}: "${value}" is not a number`);
    }
    n = Number(s);
  } else {
    throw new InputError(`${path}: ${JSON.stringify(value)} is not a number`);
  }
  if (!Number.isFinite(n)) throw new InputError(`${path}: "${value}" is not a finite number`);
  if (n < 0) throw new InputError(`${path}: ${n} is negative; it must be 0 or more`);
  return n;
}

function req(obj, key, path) {
  const v = isObj(obj) ? obj[key] : undefined;
  if (isMissing(v)) throw new InputError(`${path}: missing; a number is required`);
  return parseNumber(v, path);
}

function opt(obj, key, path, fallback) {
  const v = isObj(obj) ? obj[key] : undefined;
  if (isMissing(v)) return fallback;
  return parseNumber(v, path);
}

/** Refuse any key not in the allowed set: a misspelt key must never be silently ignored. */
function checkKeys(obj, allowed, path) {
  for (const k of Object.keys(obj)) {
    if (!allowed.includes(k)) {
      throw new InputError(`${path ? path + '.' : ''}${k}: unknown key; use ${allowed.join(', ')}`);
    }
  }
}

/** An optional object field: missing gives null; present but not an object is an error. */
function optObj(parent, key, path, allowed) {
  const v = parent[key];
  if (isMissing(v)) return null;
  if (!isObj(v)) throw new InputError(`${path}: must be an object`);
  checkKeys(v, allowed, path);
  return v;
}

function sessionSet(obj, path) {
  if (!isObj(obj)) throw new InputError(`${path}: missing; give FD, AM and PM`);
  checkKeys(obj, SESSIONS, path);
  const out = {};
  for (const s of SESSIONS) out[s] = req(obj, s, `${path}.${s}`);
  return out;
}

const HOURS_RE = /^(.*?)\s*(h|hr|hrs|hours)$/i;

/**
 * A funded session set. A string such as "22.35h", "22.35hr", "22.35 hrs" or "22.35 hours" is funded hours:
 * the script turns it into sessions (hours / min(session length, 10)). Claude never does.
 */
function fundedSet(obj, path, sessionHours, conversions) {
  if (!isObj(obj)) throw new InputError(`${path}: missing; give FD, AM and PM`);
  checkKeys(obj, SESSIONS, path);
  const out = {};
  for (const s of SESSIONS) {
    const p = `${path}.${s}`;
    const v = obj[s];
    const m = typeof v === 'string' ? HOURS_RE.exec(v.trim()) : null;
    if (m) {
      const notHours = new InputError(`${p}: "${v}" is not a number of hours`);
      if (m[1].includes('£')) throw notHours;
      let hoursGiven;
      try { hoursGiven = parseNumber(m[1], p); } catch (e) { throw /negative/.test(e.message) ? e : notHours; }
      const per = Math.min(sessionHours[s], MAX_FUNDED_SESSION_HOURS);
      if (per <= 0) throw new InputError(`${p}: "${v}" is hours, but the ${s} session length is 0, so it cannot be turned into sessions`);
      out[s] = hoursGiven / per;
      conversions.push({ field: p, hoursGiven, hoursPerSession: per, sessions: out[s] });
    } else {
      out[s] = req(obj, s, p);
    }
  }
  return out;
}

/** Read and check a week shape: total sessions and funded sessions for each year. */
function weekShape(raw, path, sessionHours, conversions) {
  if (!isObj(raw)) throw new InputError(`${path}: missing`);
  checkKeys(raw, ['total', 'fundedBaseline', 'fundedProjection'], path);
  const total = sessionSet(raw.total, `${path}.total`);
  const fundedBaseline = fundedSet(raw.fundedBaseline, `${path}.fundedBaseline`, sessionHours, conversions);
  const fundedProjection = isMissing(raw.fundedProjection)
    ? { ...fundedBaseline }
    : fundedSet(raw.fundedProjection, `${path}.fundedProjection`, sessionHours, conversions);
  return { total, funded: { baseline: fundedBaseline, projection: fundedProjection } };
}

const TOP_KEYS = ['labels', 'openWeeks', 'sessionHours', 'privateFees', 'privateHourlyFee', 'extras',
  'baselineAnnualRevenue', 'enforceCaps', 'stretchedWeeks', 'bands'];
const EXTRA_KEYS = ['perFundedFullDay', 'perFundedHalfDay'];
const BAND_KEYS = ['rates', 'sessions', 'holidayWeek', 'claimants'];
export const CLAIMANT_KEYS = ['fifteenStretched', 'thirtyStretched', 'thirtyStretchedTwoDay', 'fifteenTerm', 'thirtyTerm'];

function label(lab, key, fallback) {
  if (lab === null || isMissing(lab[key])) return fallback;
  if (typeof lab[key] !== 'string' || lab[key].trim() === '') throw new InputError(`labels.${key}: must be text, for example "${fallback}"`);
  return lab[key];
}

/** Normalise the raw input. Throws InputError naming the field. */
export function normalise(raw) {
  if (!isObj(raw)) throw new InputError('input: must be a JSON object');
  checkKeys(raw, TOP_KEYS, '');
  const lab = optObj(raw, 'labels', 'labels', YEARS);
  const labels = { baseline: label(lab, 'baseline', '2026/27'), projection: label(lab, 'projection', '2027/28') };
  if (labels.baseline.trim().toLowerCase() === labels.projection.trim().toLowerCase()) {
    throw new InputError(`labels: both years are "${labels.baseline}"; give each year its own label`);
  }
  const openWeeks = req(raw, 'openWeeks', 'openWeeks');
  const sessionHours = sessionSet(raw.sessionHours, 'sessionHours');
  const privateFees = sessionSet(raw.privateFees, 'privateFees');
  const privateHourlyFee = opt(raw, 'privateHourlyFee', 'privateHourlyFee', null);

  const exRaw = optObj(raw, 'extras', 'extras', YEARS) || {};
  const exB = optObj(exRaw, 'baseline', 'extras.baseline', EXTRA_KEYS) || {};
  const exP = optObj(exRaw, 'projection', 'extras.projection', EXTRA_KEYS) || {};
  const extrasBaseline = {
    perFundedFullDay: opt(exB, 'perFundedFullDay', 'extras.baseline.perFundedFullDay', 0),
    perFundedHalfDay: opt(exB, 'perFundedHalfDay', 'extras.baseline.perFundedHalfDay', 0),
  };
  const extras = {
    baseline: extrasBaseline,
    projection: {
      perFundedFullDay: opt(exP, 'perFundedFullDay', 'extras.projection.perFundedFullDay', extrasBaseline.perFundedFullDay),
      perFundedHalfDay: opt(exP, 'perFundedHalfDay', 'extras.projection.perFundedHalfDay', extrasBaseline.perFundedHalfDay),
    },
  };

  const baselineAnnualRevenue = opt(raw, 'baselineAnnualRevenue', 'baselineAnnualRevenue', null);
  if (!isMissing(raw.enforceCaps) && typeof raw.enforceCaps !== 'boolean') {
    throw new InputError('enforceCaps: must be true or false');
  }
  const enforceCaps = raw.enforceCaps !== false;
  const stretchedWeeks = opt(raw, 'stretchedWeeks', 'stretchedWeeks', 51);
  if (stretchedWeeks < 38 || stretchedWeeks > 52) {
    throw new InputError(`stretchedWeeks: ${stretchedWeeks} is outside 38 to 52`);
  }

  if (!isObj(raw.bands)) throw new InputError('bands: missing; give at least one of U2, 2to3, 3to4');
  const bandKeys = Object.keys(raw.bands);
  if (bandKeys.length === 0) throw new InputError('bands: give at least one of U2, 2to3, 3to4');
  const bands = {};
  const conversions = [];
  for (const b of bandKeys) {
    if (!BANDS.includes(b)) throw new InputError(`bands.${b}: unknown band; use ${BANDS.join(', ')}`);
    const rb = raw.bands[b];
    if (!isObj(rb)) throw new InputError(`bands.${b}: must be an object`);
    const p = `bands.${b}`;
    checkKeys(rb, BAND_KEYS, p);
    const typical = weekShape(rb.sessions, `${p}.sessions`, sessionHours, conversions);
    const holiday = isMissing(rb.holidayWeek) ? null : weekShape(rb.holidayWeek, `${p}.holidayWeek`, sessionHours, conversions);
    const ratesRaw = optObj(rb, 'rates', `${p}.rates`, YEARS) || {};
    const rates = {
      baseline: opt(ratesRaw, 'baseline', `${p}.rates.baseline`, null),
      projection: opt(ratesRaw, 'projection', `${p}.rates.projection`, null),
    };
    let claimants = null;
    const claimantsDefaulted = [];
    const c = optObj(rb, 'claimants', `${p}.claimants`, CLAIMANT_KEYS);
    if (c !== null) {
      claimants = {};
      for (const k of CLAIMANT_KEYS) {
        claimants[k] = opt(c, k, `${p}.claimants.${k}`, 0);
        // thirtyStretchedTwoDay is never asked in the skill flow; 0 is its normal value, so it is not named.
        if (isMissing(c[k]) && k !== 'thirtyStretchedTwoDay') claimantsDefaulted.push(k);
      }
    }
    bands[b] = { typical, holiday, rates, claimants, claimantsDefaulted };
  }

  return {
    labels, openWeeks, sessionHours, privateFees, privateHourlyFee, extras,
    baselineAnnualRevenue, enforceCaps, stretchedWeeks, bands, fundedHoursConverted: conversions,
  };
}

/** One band, one year, one week shape. Returns unrounded figures. */
function weekFigures(input, shape, year, rate, ctx, warnings) {
  const { sessionHours, privateFees, privateHourlyFee } = input;
  const ex = input.extras[year];
  let fundedHours = 0;
  let overHours = 0;
  let paidSessions = 0;
  let fundedFull = 0;
  let fundedHalf = 0;
  for (const s of SESSIONS) {
    const total = shape.total[s];
    const asked = shape.funded[year][s];
    const funded = Math.min(asked, total);
    if (asked > total + EPS) {
      warnings.push(`${ctx} ${s}: funded sessions (${asked}) are more than total sessions (${total}); counted as ${total}`);
    }
    fundedHours += funded * Math.min(sessionHours[s], MAX_FUNDED_SESSION_HOURS);
    overHours += funded * Math.max(0, sessionHours[s] - MAX_FUNDED_SESSION_HOURS);
    paidSessions += (total - funded) * privateFees[s];
    if (s === 'FD') fundedFull += funded; else fundedHalf += funded;
  }
  const overValue = overHours * (privateHourlyFee === null ? 0 : privateHourlyFee);
  const paid = paidSessions + overValue;
  const extras = fundedHalf * ex.perFundedHalfDay + fundedFull * ex.perFundedFullDay;
  const funded = fundedHours * (rate === null ? 0 : rate) + extras;
  return { funded, paid, total: funded + paid, fundedHours, overHours, overValue, extras, fundedSessions: fundedFull + fundedHalf };
}

function fundedSessionCount(shape, year) {
  let n = 0;
  for (const s of SESSIONS) n += Math.min(shape.funded[year][s], shape.total[s]);
  return n;
}

function capFor(c, stretchedWeeks, fdHours, includeTerm) {
  const twoDay = Math.min(c.thirtyStretchedTwoDay, c.thirtyStretched);
  const stretchedPart = c.fifteenStretched * 570 / stretchedWeeks
    + (c.thirtyStretched - twoDay) * 1140 / stretchedWeeks
    + twoDay * 2 * Math.min(fdHours, MAX_FUNDED_SESSION_HOURS);
  const termPart = includeTerm ? c.fifteenTerm * 15 + c.thirtyTerm * 30 : 0;
  return stretchedPart + termPart;
}

const r4 = (x) => Math.round(x * 10000) / 10000;

/** Main calculation. Returns unrounded numbers. Throws InputError or CapError. */
export function calculate(raw) {
  const input = normalise(raw);
  const warnings = [];
  const { labels } = input;

  // Weeks
  let weeks = input.openWeeks;
  if (weeks < 38 || weeks > 52) {
    weeks = Math.min(52, Math.max(38, weeks));
    warnings.push(`open weeks ${input.openWeeks} is outside 38 to 52; ${weeks} weeks used`);
  }

  // Holiday week: used only when open more than 38 weeks. Otherwise it is ignored entirely.
  const anyHolidayGiven = Object.values(input.bands).some((b) => b.holiday !== null);
  const anyHoliday = anyHolidayGiven && weeks > 38;
  if (anyHolidayGiven && !anyHoliday) {
    warnings.push('holiday week ignored: open 38 weeks');
    for (const band of Object.values(input.bands)) band.holiday = null;
  }

  // Rates: required only where a band has funded sessions in that year
  for (const [b, band] of Object.entries(input.bands)) {
    const required = {};
    for (const y of YEARS) {
      required[y] = fundedSessionCount(band.typical, y) > 0 || (band.holiday !== null && fundedSessionCount(band.holiday, y) > 0);
      if (required[y] && band.rates[y] === null) {
        throw new InputError(`bands.${b}.rates.${y}: missing; ${BAND_NAMES[b]} have funded sessions in ${labels[y]}, so the hourly rate from your local authority is required`);
      }
    }
    // Rate sense check: a warning, never an error.
    for (const y of YEARS) {
      if (!required[y]) continue;
      const rate = band.rates[y];
      if (rate === 0) {
        warnings.push(`${BAND_NAMES[b]}: the ${labels[y]} hourly rate is £0; check this rate against your LA's rate letter`);
      } else if (rate > 25) {
        warnings.push(`${BAND_NAMES[b]}: the ${labels[y]} hourly rate of £${rate} is above £25 an hour; check this rate against your LA's rate letter`);
      }
    }
    if (required.baseline && required.projection && band.rates.baseline > 0) {
      const change = (band.rates.projection - band.rates.baseline) / band.rates.baseline;
      if (Math.abs(change) > 0.25 + EPS) {
        warnings.push(`${BAND_NAMES[b]}: the hourly rate changes by ${(change * 100).toFixed(1)}% from ${labels.baseline} to ${labels.projection}; check both rates against your LA's rate letter`);
      }
    }
  }

  // Weekly figures
  const bands = {};
  for (const [b, band] of Object.entries(input.bands)) {
    const out = { typical: {}, holiday: band.holiday ? {} : null };
    for (const y of YEARS) {
      out.typical[y] = weekFigures(input, band.typical, y, band.rates[y], `${BAND_NAMES[b]}, ${labels[y]}, typical week`, warnings);
      if (band.holiday) {
        out.holiday[y] = weekFigures(input, band.holiday, y, band.rates[y], `${BAND_NAMES[b]}, ${labels[y]}, holiday week`, warnings);
      }
    }
    bands[b] = out;
  }

  // Caps (projection year)
  if (input.enforceCaps) {
    for (const [b, band] of Object.entries(input.bands)) {
      const fundedProj = fundedSessionCount(band.typical, 'projection') > 0
        || (band.holiday && fundedSessionCount(band.holiday, 'projection') > 0);
      if (fundedProj && band.claimants === null) {
        throw new InputError(`bands.${b}.claimants: missing; the cap check needs the number of 15-hour and 30-hour children (or set enforceCaps to false)`);
      }
      const c = band.claimants || { fifteenStretched: 0, thirtyStretched: 0, thirtyStretchedTwoDay: 0, fifteenTerm: 0, thirtyTerm: 0 };
      const defaulted = band.claimants && band.claimantsDefaulted.length > 0
        ? ` (claimant counts not given were taken as 0: ${band.claimantsDefaulted.join(', ')})`
        : '';
      const capTypical = capFor(c, input.stretchedWeeks, input.sessionHours.FD, true);
      bands[b].capTypical = capTypical;
      const hT = bands[b].typical.projection.fundedHours;
      if (hT > capTypical + EPS) {
        throw new CapError(`${BAND_NAMES[b]} (${b}), ${labels.projection}, typical week: ${r4(hT)} funded hours is over the cap of ${r4(capTypical)} hours by ${r4(hT - capTypical)}${defaulted}`);
      }
      if (band.holiday) {
        const capHoliday = capFor(c, input.stretchedWeeks, input.sessionHours.FD, false);
        bands[b].capHoliday = capHoliday;
        const hH = bands[b].holiday.projection.fundedHours;
        if (hH > capHoliday + EPS) {
          throw new CapError(`${BAND_NAMES[b]} (${b}), ${labels.projection}, holiday week: ${r4(hH)} funded hours is over the cap of ${r4(capHoliday)} hours by ${r4(hH - capHoliday)}${defaulted}`);
        }
      }
    }
  } else {
    warnings.push('cap check not done: funded hours were not checked against the 15 and 30-hour entitlements');
  }

  // Over-10-hour warning
  const anyOver = Object.values(bands).some((bd) => YEARS.some((y) => bd.typical[y].overHours > 0 || (bd.holiday && bd.holiday[y].overHours > 0)));
  if (anyOver && input.privateHourlyFee === null) {
    warnings.push('funded sessions over 10 hours: the extra hours are chargeable, but no hourly fee was given, so they count as £0');
  }

  // Totals
  const sumOver = (shape, y, key) => Object.values(bands).reduce((acc, bd) => acc + (shape === 'holiday' ? (bd.holiday || bd.typical) : bd.typical)[y][key], 0);
  const typicalWeek = {};
  const holidayWeek = anyHoliday ? {} : null;
  for (const y of YEARS) {
    typicalWeek[y] = {
      funded: sumOver('typical', y, 'funded'),
      paid: sumOver('typical', y, 'paid'),
      total: sumOver('typical', y, 'total'),
      fundedHours: sumOver('typical', y, 'fundedHours'),
    };
    if (anyHoliday) {
      holidayWeek[y] = {
        funded: sumOver('holiday', y, 'funded'),
        paid: sumOver('holiday', y, 'paid'),
        total: sumOver('holiday', y, 'total'),
        fundedHours: sumOver('holiday', y, 'fundedHours'),
      };
    }
  }

  // Annual
  const useHoliday = anyHoliday && weeks !== 38;
  const modelledAnnual = {};
  for (const y of YEARS) {
    modelledAnnual[y] = useHoliday
      ? typicalWeek[y].total * 38 + holidayWeek[y].total * (weeks - 38)
      : typicalWeek[y].total * weeks;
  }

  // Term-time warning
  if (weeks > 38) {
    for (const [b, band] of Object.entries(input.bands)) {
      const c = band.claimants;
      if (c && c.fifteenTerm + c.thirtyTerm > 0 && band.holiday === null) {
        warnings.push(`${BAND_NAMES[b]}: term-time funded children are counted as funded in every open week; in the holiday weeks they are usually paid or absent. Give a holiday week to fix this. The funded change may be overstated.`);
      }
      const funded = YEARS.some((y) => fundedSessionCount(band.typical, y) > 0);
      if (c === null && funded && band.holiday === null) {
        warnings.push(`${BAND_NAMES[b]}: if any funded child in this band is term-time only, the funded change may be overstated; give a holiday week`);
      }
    }
  }

  // Scaling
  let k = 1;
  const revenue = { baseline: modelledAnnual.baseline, projection: modelledAnnual.projection };
  const bar = input.baselineAnnualRevenue;
  if (bar !== null && bar > 0) {
    if (modelledAnnual.baseline > 0) {
      k = bar / modelledAnnual.baseline;
      revenue.baseline = bar;
      revenue.projection = k * modelledAnnual.projection;
    } else {
      warnings.push('revenue ignored: no sessions');
    }
  }
  const scaled = k !== 1;
  if (k < 0.85 || k > 1.15) {
    const pct = Math.abs(k - 1) * 100;
    warnings.push(`your annual figure and your typical weeks differ by ${pct.toFixed(1)}%; check that the annual figure is fees, voluntary charges and hourly funding only`);
  }

  const deltaAnnual = revenue.projection - revenue.baseline;
  const deltaPerOpenWeek = deltaAnnual / weeks;
  const deltaPercent = revenue.baseline === 0 ? null : deltaAnnual / revenue.baseline * 100;

  const drivers = {
    dFunded: typicalWeek.projection.funded - typicalWeek.baseline.funded,
    dPaid: typicalWeek.projection.paid - typicalWeek.baseline.paid,
    dHours: typicalWeek.projection.fundedHours - typicalWeek.baseline.fundedHours,
  };

  // Break-even over the year (design section 10 item 1). A ratio, so the scale factor k does not change it.
  const weeklyDelta = typicalWeek.projection.total - typicalWeek.baseline.total;
  const annualModelledDelta = modelledAnnual.projection - modelledAnnual.baseline;
  let breakEven = null;
  if (annualModelledDelta < 0) {
    const annualPaidProjection = useHoliday
      ? typicalWeek.projection.paid * 38 + holidayWeek.projection.paid * (weeks - 38)
      : typicalWeek.projection.paid * weeks;
    breakEven = annualPaidProjection > 0
      ? { upliftPercent: -annualModelledDelta / annualPaidProjection * 100, annualGap: -annualModelledDelta, annualPaidProjection, note: null }
      : { upliftPercent: null, annualGap: -annualModelledDelta, annualPaidProjection, note: 'no paid sessions, so a fee rise cannot close the gap' };
  }

  return {
    labels, inputs: input, weeks, k, scaled, useHolidayWeek: useHoliday,
    typicalWeek, holidayWeek, modelledAnnual, revenue,
    deltaAnnual, deltaPerOpenWeek, deltaPercent, weeklyDelta, drivers, breakEven, bands, warnings,
  };
}

// ---------- Display ----------

const round2 = (x) => Math.round((x + Number.EPSILON * Math.sign(x)) * 100) / 100;
function money(x) {
  const v = round2(Math.abs(x));
  const [i, d] = v.toFixed(2).split('.');
  return '£' + i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + d;
}
const signedMoney = (x) => (round2(x) > 0 ? '+' : round2(x) < 0 ? '-' : '') + money(x);
const pct = (x) => (x === null ? 'n/a' : (x > 0 ? '+' : '') + x.toFixed(2) + '%');
const hours = (x) => String(Math.round(x * 100) / 100);

/** Pennies and display strings for showing the result. */
export function formatResult(r) {
  const L = r.labels;
  const perWeekLabel = r.scaled ? 'per open week, scaled to your annual figure' : 'per open week';
  const byBand = {};
  for (const [b, bd] of Object.entries(r.bands)) {
    byBand[b] = {
      name: BAND_NAMES[b],
      typicalWeek: {
        [L.baseline]: money(bd.typical.baseline.total),
        [L.projection]: money(bd.typical.projection.total),
        change: signedMoney(bd.typical.projection.total - bd.typical.baseline.total),
        fundedHours: { [L.baseline]: hours(bd.typical.baseline.fundedHours), [L.projection]: hours(bd.typical.projection.fundedHours) },
      },
      holidayWeek: bd.holiday ? {
        [L.baseline]: money(bd.holiday.baseline.total),
        [L.projection]: money(bd.holiday.projection.total),
      } : null,
      capHoursTypicalWeek: bd.capTypical === undefined ? null : hours(bd.capTypical),
    };
  }
  return {
    headline: {
      annualIncome: { [L.baseline]: money(r.revenue.baseline), [L.projection]: money(r.revenue.projection) },
      change: signedMoney(r.deltaAnnual),
      changePercent: pct(r.deltaPercent),
      changePerOpenWeek: signedMoney(r.deltaPerOpenWeek),
      perOpenWeekLabel: perWeekLabel,
    },
    byBand,
    drivers: {
      label: 'typical week, before scaling',
      fundedIncome: signedMoney(r.drivers.dFunded),
      paidIncome: signedMoney(r.drivers.dPaid),
      fundedHours: (r.drivers.dHours > 0 ? '+' : '') + hours(r.drivers.dHours),
    },
    breakEven: r.breakEven === null
      ? 'no fee rise needed: income over the year does not fall'
      : r.breakEven.upliftPercent === null
        ? r.breakEven.note
        : `raise private fees by ${r.breakEven.upliftPercent.toFixed(2)}% to close the gap over the year`,
    fundedHoursConverted: r.inputs.fundedHoursConverted.map((c) => `${c.field}: ${hours(c.hoursGiven)} funded hours given, taken as ${Math.round(c.sessions * 10000) / 10000} sessions of ${hours(c.hoursPerSession)} hours`),
    method: {
      openWeeks: r.weeks,
      annual: r.useHolidayWeek
        ? `typical week x 38 + holiday week x ${r.weeks - 38}`
        : `typical week x ${r.weeks}`,
      typicalWeek: { [L.baseline]: money(r.typicalWeek.baseline.total), [L.projection]: money(r.typicalWeek.projection.total) },
      holidayWeek: r.holidayWeek ? { [L.baseline]: money(r.holidayWeek.baseline.total), [L.projection]: money(r.holidayWeek.projection.total) } : null,
      modelledAnnual: { [L.baseline]: money(r.modelledAnnual.baseline), [L.projection]: money(r.modelledAnnual.projection) },
      scaleFactor: r.scaled ? Math.round(r.k * 10000) / 10000 : 1,
      scaledNote: r.scaled ? `both years scaled by ${(Math.round(r.k * 10000) / 10000).toFixed(4)} so ${L.baseline} matches your annual figure` : null,
    },
    inputsUsed: r.inputs,
    warnings: r.warnings,
    disclaimer: 'Not financial advice. Check your local authority\'s published rates.',
  };
}

// ---------- CLI ----------

export const TEMPLATE = {
  labels: { baseline: '2026/27', projection: '2027/28' },
  openWeeks: 51,
  sessionHours: { FD: 10, AM: 5, PM: 5 },
  privateFees: { FD: 70, AM: 38, PM: 38 },
  privateHourlyFee: null,
  extras: {
    baseline: { perFundedFullDay: 6, perFundedHalfDay: 3 },
    projection: { perFundedFullDay: 6, perFundedHalfDay: 3 },
  },
  baselineAnnualRevenue: 160000,
  enforceCaps: true,
  stretchedWeeks: 51,
  bands: {
    '3to4': {
      rates: { baseline: 5.71, projection: 6.01 },
      sessions: {
        total: { FD: 40, AM: 10, PM: 10 },
        fundedBaseline: { FD: 20, AM: 6, PM: 4 },
        fundedProjection: { FD: 21, AM: 6, PM: 4 },
      },
      holidayWeek: null,
      claimants: { fifteenStretched: 4, thirtyStretched: 10, fifteenTerm: 0, thirtyTerm: 0 },
    },
  },
};

function readStdin() {
  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => { data += c; });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', reject);
  });
}

async function main(argv) {
  const arg = argv[0];
  if (arg === '--template') {
    process.stdout.write(JSON.stringify(TEMPLATE, null, 2) + '\n');
    return 0;
  }
  if (!arg || argv.length > 1) {
    process.stderr.write('usage: node funding-impact.mjs <input.json | -> | --template\n');
    return 1;
  }
  let text;
  try {
    text = arg === '-' ? await readStdin() : readFileSync(arg, 'utf8');
  } catch (e) {
    process.stderr.write(`error: cannot read ${arg}: ${e.message}\n`);
    return 1;
  }
  let raw;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch (e) {
    process.stderr.write(`error: input is not valid JSON: ${e.message}\n`);
    return 1;
  }
  try {
    const r = calculate(raw);
    process.stdout.write(JSON.stringify(formatResult(r), null, 2) + '\n');
    return 0;
  } catch (e) {
    if (e instanceof InputError || e instanceof CapError) {
      process.stderr.write(`error (exit ${e.exitCode}): ${e.message}\n`);
      return e.exitCode;
    }
    throw e;
  }
}

const samePath = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
function realOrResolved(p) {
  try { return realpathSync(p); } catch (e) { return resolve(p); }
}
const isMain = Boolean(process.argv[1]) && samePath(realOrResolved(fileURLToPath(import.meta.url)), realOrResolved(process.argv[1]));
if (isMain) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
