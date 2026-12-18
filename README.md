# EYFS Funding Impact

A Claude plugin from Nursery Solutions Ltd for nurseries in England.

Made by Nursery Solutions Ltd. Not affiliated with, or endorsed by, the Department for Education, any local authority or the EYFS framework.

## What it does

It compares a nursery's income this year with next year's, after a change in early years funding.
You give your own local authority (LA) hourly funding rates for this year and next year, your funded and private sessions by age band (under 2s, 2-year-olds, 3 and 4-year-olds), your private fees and any voluntary charges.
It gives the annual change in pounds and per cent, the change per open week, the figures by age band, what drives the change, and the private fee rise that would close a shortfall.

A bundled script does every sum, so the figures are calculated, not estimated. Claude collects your numbers and shows the result; it never does the arithmetic itself.

## Who it is for

Owners, managers and finance leads of private, voluntary and independent nurseries in England that take funded early years entitlements.

## What it does not do

- No Early Years Pupil Premium (EYPP), Disability Access Fund (DAF), SEN Inclusion Fund (SENIF) or other inclusion funding.
- No tax, costs or staffing.
- Private fees are the same in both years.
- England only. The funding rules in Scotland, Wales and Northern Ireland are different.
- It does not know your LA's rates. You give them. It never offers a national average as your rate.

## What it runs, sends and stores

- It runs one Node script: `skills/eyfs-funding-impact/scripts/funding-impact.mjs`. It needs **Node 18 or later** and has no dependencies.
- It sends nothing and fetches nothing. There are no network calls and no telemetry.
- It stores nothing. The script reads your numbers from stdin (or a file you name) and prints the result. It writes no files.
- It does not keep figures between conversations.

## How to use it

Install the plugin, then ask Claude something like "How will next year's funding rates change my nursery's income?"
Claude shows a paste block to fill in, or asks a few short questions (three replies at most, for all your age bands together). It then runs the script and shows the result.
You can give funded hours instead of funded sessions; the script turns them into sessions.

You can also run the script yourself:

```bash
node skills/eyfs-funding-impact/scripts/funding-impact.mjs --template > my-nursery.json
# edit my-nursery.json, then:
node skills/eyfs-funding-impact/scripts/funding-impact.mjs my-nursery.json
```

Exit codes: 0 OK; 1 input error (the message names the field); 2 funded hours over the entitlement cap.

## Examples

Things an owner might type:

- Compare our income this year and next with our council's new rates.
- We have 3 baby-room funded places stretched over 51 weeks; what does the rate change do to us?
- Our LA is moving the 3 and 4-year-old rate from £6.00 to £6.30 an hour; what is the fee rise that keeps us level?
- Here is my filled paste block, please run it:

```
Open weeks a year: 51
Session hours: full day 10, morning 5, afternoon 5
Private fees: full day £70, morning £38, afternoon £38
Hourly fee for time over 10 hours in a funded session: none
Voluntary charge per funded full day: £6, per funded half day: £3 (same next year)
This year's annual income (fees, voluntary charges, LA hourly funding only): £160,000

3 and 4-year-olds
  LA hourly rate: this year £5.71, next year £6.01
  Typical term-time week, total sessions: 40 full days, 10 mornings, 10 afternoons
  Funded sessions this year: 20 full days, 6 mornings, 4 afternoons
  Funded sessions next year: 21 full days, 6 mornings, 4 afternoons
  Holiday week: none
  Children: 15 hours stretched 4, 30 hours stretched 10, 15 hours term-time 0, 30 hours term-time 0
```

## Sample inputs for testing

You need no account to test the script. A reviewer can run either sample from this folder.

Sample 1 is the template, a single band of 3 and 4-year-olds:

```bash
node skills/eyfs-funding-impact/scripts/funding-impact.mjs --template > sample-1.json
node skills/eyfs-funding-impact/scripts/funding-impact.mjs sample-1.json
```

Sample 2 is a nursery with all three age bands, including under 2s on 30 hours stretched. Save it as `sample-2.json` and run `node skills/eyfs-funding-impact/scripts/funding-impact.mjs sample-2.json`. The headline is "+£13,676.65" a year ("+4.72%"), "+£268.17" per open week.

```json
{
  "openWeeks": 51,
  "sessionHours": { "FD": 10, "AM": 5, "PM": 5 },
  "privateFees": { "FD": 80, "AM": 45, "PM": 45 },
  "extras": {
    "baseline": { "perFundedFullDay": 8, "perFundedHalfDay": 5 },
    "projection": { "perFundedFullDay": 8, "perFundedHalfDay": 5 }
  },
  "baselineAnnualRevenue": 290000,
  "bands": {
    "U2": {
      "rates": { "baseline": 11.10, "projection": 11.55 },
      "sessions": {
        "total": { "FD": 15, "AM": 0, "PM": 0 },
        "fundedBaseline": { "FD": 8, "AM": 0, "PM": 0 },
        "fundedProjection": { "FD": 10, "AM": 0, "PM": 0 }
      },
      "claimants": { "fifteenStretched": 0, "thirtyStretched": 5, "thirtyStretchedTwoDay": 5, "fifteenTerm": 0, "thirtyTerm": 0 }
    },
    "2to3": {
      "rates": { "baseline": 8.20, "projection": 8.55 },
      "sessions": {
        "total": { "FD": 20, "AM": 5, "PM": 5 },
        "fundedBaseline": { "FD": 12, "AM": 2, "PM": 0 },
        "fundedProjection": { "FD": 14, "AM": 3, "PM": 0 }
      },
      "claimants": { "fifteenStretched": 4, "thirtyStretched": 6, "thirtyStretchedTwoDay": 0, "fifteenTerm": 0, "thirtyTerm": 0 }
    },
    "3to4": {
      "rates": { "baseline": 6.00, "projection": 6.30 },
      "sessions": {
        "total": { "FD": 25, "AM": 5, "PM": 5 },
        "fundedBaseline": { "FD": 20, "AM": 5, "PM": 5 },
        "fundedProjection": { "FD": 20, "AM": 5, "PM": 5 }
      },
      "claimants": { "fifteenStretched": 2, "thirtyStretched": 5, "thirtyStretchedTwoDay": 0, "fifteenTerm": 3, "thirtyTerm": 4 }
    }
  }
}
```

## Facts used, with sources

These facts shaped the method. None of them is used as your rate.

| Fact | Source |
|---|---|
| 30 hours (1,140 hours a year) for working parents' children from 9 months; under 2s since 1 September 2025 | DfE statutory guidance, "Early education and childcare (valid from 1 April 2026)", A1.10 |
| 15 hours (570 hours a year) for disadvantaged 2-year-olds and universal 15 hours for 3 and 4-year-olds; minimum 38 weeks, up to 52 | same, A1.1, A1.6 |
| Stretched offers allowed; no compression under 38 weeks | same, A2.9, A2.12 |
| No funded session longer than 10 hours; no mandatory charges; extras voluntary and itemised | same, A2.4, A1.31 to A1.42 |
| DfE pays LAs three rates: under 2s, 2-year-olds, 3 and 4-year-olds. Your LA may pay providers a higher rate for disadvantaged 2-year-olds than for working-parent 2-year-olds. Pass-through 97% in 2026-27 | DfE, early years entitlements: operational guide 2026 to 2027 |
| National average LA rates 2026-27: under 2s £12.04; 2-year-olds £8.90; 3 and 4-year-olds £6.61 (£6.42 without the termly adjustment). 2025-26: £11.56, £8.54, £6.12. These are rates paid to LAs, not to providers | DfE, early years funding 2026 to 2027: technical note |
| 2027-28: DfE said LA rates "will be confirmed in autumn 2026"; it proposes more 2-year-old (EL2) money to providers from April 2027; the 2027-28 formula takes in new ACA and IDACI data, so LA changes may differ more than usual from the national average | DfE consultation summary, August 2026 |
| EYPP £1.15 an hour (up to 570 hours, minimum £655 a year); DAF £975 a year (not modelled) | operational guide; technical note |

All DfE early years funding publications: https://www.gov.uk/government/collections/early-years-funding

## Not yet confirmed

- 2027-28 LA funding rates: not yet published when this version was written (11 December 2026). The year labels are inputs, so the script needs no change when they are.
- Whether the claude.ai chat sandbox runs Node. If the script cannot run, Claude says so, lists the formulae without results, and stops.

## Changes from the original Nursery Solutions calculator

This plugin ports the Nursery Solutions EYFS funding calculator. These are the intended changes:

1. Years are labels, default 2026/27 to 2027/28.
2. Weekly totals are used as given; no rounding loss from the simplified mode.
3. Funded hours over the cap are an error (exit 2), including a cap of 0 with funded hours.
4. Optional `stretchedWeeks` (default 51).
5. Bad numbers are errors, not 0. "£" and thousands commas are accepted.
6. Funded sessions above total sessions are clamped like the original, with a warning.
7. The headline per cent is n/a when this year's income is £0.
8. Warnings for weeks clamped to 38 to 52, revenue ignored, and the scale check.
9. Next year's funded sessions and voluntary charges default to this year's.
10. Funded hours stop at 10 a session; the rest is chargeable at an optional hourly fee. The two-day cap is 2 x min(full-day hours, 10), not a fixed 20.
11. Optional holiday week, so term-time funding is counted for 38 weeks, not every open week.
12. Break-even is worked out over the year: the fall in annual income divided by next year's annual paid income (with a holiday week, the holiday weeks' paid income counts too). It says when there are no paid sessions.
13. Rates are needed only where there are funded sessions. Funded counts may be decimals.
14. One annual-revenue field replaces "snapshot" and "estimated", which did the same sum.
15. An unknown or misspelt input key is an error that names it, never silently ignored. The same label for both years is an error; labels are compared after trimming spaces and ignoring case.
16. Funded hours may be given instead of funded sessions (for example "22.35h", "22.35hr", "22.35 hrs" or "22.35 hours"); the script divides by the session length, up to 10 hours. The hours go in the session the funded children mostly attend, or are split across sessions as the owner says.
17. Warnings when the cap check is not done, when a funded band with no child counts may include term-time only children, and when a holiday week is ignored because the nursery is open 38 weeks. The skill does not show the term-time warning for a band where the owner said no funded child is term-time only.
18. A rate check: a warning when a rate used is £0, above £25 an hour, or changes by more than 25% between the years.
19. When funded hours are over the cap, the message names any child counts that were not given and so were taken as 0. The two-day count (`thirtyStretchedTwoDay`) is not named, because the skill never asks for it and 0 is its normal value.

## Tests

From this folder, run `node --test`. The parity test compares the port with the original calculator; it runs only when the environment variable `EYF_ORIGINAL_CALC` holds the path of the original `calculations.jsx`, and is skipped otherwise.

## Not financial advice

The figures depend on the numbers you give. Check your LA's published rates before you make a decision.
Every result Claude shows ends with the line "Not financial advice. Check your LA's published rates."

## Licence

MIT. See LICENSE.md. Copyright (c) 2026 Nursery Solutions Ltd.
