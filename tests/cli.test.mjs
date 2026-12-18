// UNIT TEST: the command line, run as a child process. Design section 6, CLI (M11d).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const SCRIPT = fileURLToPath(new URL('../skills/eyfs-funding-impact/scripts/funding-impact.mjs', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [SCRIPT, ...args], { input, encoding: 'utf8' });

test('--template output piped back in gives exit 0', () => {
  const t = run(['--template']);
  assert.equal(t.status, 0, t.stderr);
  const tpl = JSON.parse(t.stdout);
  assert.ok(tpl.bands['3to4']);
  const r = run(['-'], t.stdout);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.headline.change, '+£3,388.24');
  assert.equal(out.headline.annualIncome['2027/28'], '£163,388.24');
});

test('input from - (stdin) works and prints JSON', () => {
  const input = JSON.stringify({
    openWeeks: 51, sessionHours: { FD: 10, AM: 5, PM: 5 }, privateFees: { FD: 60, AM: 0, PM: 0 },
    bands: { '3to4': { sessions: { total: { FD: 10, AM: 0, PM: 0 }, fundedBaseline: { FD: 0, AM: 0, PM: 0 } } } },
  });
  const r = run(['-'], input);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).headline.annualIncome['2026/27'], '£30,600.00');
});

test('exit 1 is seen from the process, naming the field', () => {
  const t = JSON.parse(run(['--template']).stdout);
  t.privateFees.FD = 'abc';
  const r = run(['-'], JSON.stringify(t));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /privateFees\.FD/);
  assert.equal(r.stdout, '');
});

test('exit 1 for input that is not JSON, and for no argument', () => {
  assert.equal(run(['-'], 'not json').status, 1);
  assert.equal(run([]).status, 1);
});

test('exit 2 is seen from the process when over the cap, naming counts taken as 0', () => {
  const t = JSON.parse(run(['--template']).stdout);
  t.bands['3to4'].sessions.fundedProjection.FD = 23; // 280 h against 268.2353 (twoDay not given)
  const r = run(['-'], JSON.stringify(t));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /over the cap/);
  // Design section 11 item 4 (Calvin N1): the two-day count is never asked, so it is not named.
  assert.doesNotMatch(r.stderr, /taken as 0/);
  assert.doesNotMatch(r.stderr, /thirtyStretchedTwoDay/);
  assert.equal(r.stdout, '');
  delete t.bands['3to4'].claimants.fifteenTerm;
  const r2 = run(['-'], JSON.stringify(t));
  assert.equal(r2.status, 2);
  assert.match(r2.stderr, /taken as 0: fifteenTerm\)/);
});

test('exit 1 from the process for labels equal after trimming and case', () => {
  const t = JSON.parse(run(['--template']).stdout);
  t.labels = { baseline: '2027/28', projection: ' 2027/28 ' };
  const r = run(['-'], JSON.stringify(t));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /labels: both years are/);
});

test('exit 1 from the process for an unknown key', () => {
  const t = JSON.parse(run(['--template']).stdout);
  t.bands['3to4'].sessions.fundedprojection = t.bands['3to4'].sessions.fundedProjection;
  const r = run(['-'], JSON.stringify(t));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /bands\.3to4\.sessions\.fundedprojection: unknown key/);
});

// Design section 10 item 9 (Mach M8, M6): the template is the SKILL.md worked example, byte for byte.
test('--template output is the SKILL.md worked example, and shows every optional field', () => {
  const skill = readFileSync(fileURLToPath(new URL('../skills/eyfs-funding-impact/SKILL.md', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const blocks = [...skill.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]);
  assert.equal(blocks.length, 1, 'SKILL.md has one json block');
  const t = run(['--template']);
  assert.equal(t.stdout, blocks[0]);
  const tpl = JSON.parse(t.stdout);
  assert.equal(tpl.privateHourlyFee, null);
  assert.equal(tpl.bands['3to4'].holidayWeek, null);
  assert.ok(!('thirtyStretchedTwoDay' in tpl.bands['3to4'].claimants), 'two-day count is never asked');
  assert.match(skill, /repeat for each age band/i);
});
