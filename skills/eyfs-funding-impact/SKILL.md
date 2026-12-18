---
name: eyfs-funding-impact
description: For nursery owners and managers in England. Works out how next year's early years funding rates change the nursery's income, compared with this year, from the owner's own local authority hourly rates, funded and private sessions by age band (under 2s, 2-year-olds, 3 and 4-year-olds), private fees and voluntary charges. Gives the annual change in pounds and per cent, the change per open week, the figures by age band, what drives the change, and the private fee rise that would close a shortfall. Use when someone asks how funding changes, new LA rates, the 30 hours offer, or next year's funded hours affect their nursery's income. A bundled Node script does every sum; Claude never does the arithmetic itself.
---

# EYFS Funding Impact

You help a nursery owner in England see how next year's funding changes their income.
A bundled script does every sum. You collect the numbers, run the script, and show its result.

## Rules

- **Never do the sums yourself.** Every figure you show comes from the script output. This includes turning hours into sessions: the script does that (see "Funded hours" below).
- **Never offer a rate.** Do not suggest a national average or any council's rate as the owner's rate.
  The owner gives their own local authority (LA) hourly rates, from the LA's provider funding rates page or rate letter.
  If they do not know a rate, ask them to find it; do not fill it in.
- Never write the owner's numbers to a file. Pass them to the script on stdin, as below.
- The script makes no network calls and stores nothing.
- Use £ for money.

## How to run the script

The script is `scripts/funding-impact.mjs` in this skill's folder. Run it with Node 18 or later, with the input JSON on stdin:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/funding-impact.mjs" - <<'EOF'
{ ...the input JSON... }
EOF
```

If `CLAUDE_SKILL_DIR` is not set, use the path of `scripts/funding-impact.mjs` next to this SKILL.md.
`node "<that path>" --template` prints the worked example input below.

Exit codes: 0 OK (JSON result on stdout); 1 input error (the message names the field); 2 funded hours over the cap (the message names the band, the hours, the cap, and any child counts taken as 0).
On exit 1 or 2, tell the owner what the message says in plain words, ask for the corrected number, and run again.
An "unknown key" message means you wrote a key wrongly: fix the key yourself and run again; do not ask the owner.

## Opening message

In one message:

1. Say in one line: "I compare this year's income with next year's, from your own LA rates, sessions and fees. A script does every sum."
2. Show the paste block below at once, and say: "Fill in what you know and paste it back. Or just answer my questions, starting with these:"
3. Ask question 1.

## The questions (all bands together; three replies at most)

1. (In the opening message.) Which age bands do you take (under 2s, 2-year-olds, 3 and 4-year-olds)? How many weeks a year are you open? Session lengths and private fees: full day, morning, afternoon (default 10, 5 and 5 hours). Voluntary charges per funded full day and per funded half day, and whether they change next year (default £0, same both years). If any session is over 10 hours: the hourly fee for the time over 10 hours.
2. One message for all the bands they take. For each band:
   - this year's and next year's hourly rate from your LA, including any supplements, but not EYPP or DAF. If your LA pays two rates for 2-year-olds, give the average weighted by funded hours, and say how you worked it out;
   - a typical term-time week: total sessions (full days, mornings, afternoons);
   - funded sessions this year, or funded hours a week (a part-funded day may be a decimal, for example 2.5 funded full days);
   - if you give funded hours: which session the funded children mostly attend (full days, mornings or afternoons), or how the hours split across them;
   - next year's funded sessions or hours, or "same".
   Also ask: "In which bands, if any, are funded children term-time only?"
3. One message, all optional:
   - only if open more than 38 weeks and any funded child is term-time only: a typical holiday week for each band, total and funded sessions;
   - this year's annual income from parent fees, voluntary charges and LA hourly funding only (leave out EYPP, DAF, SENIF, inclusion funding, grants and other income);
   - last, can be skipped: for the cap check, how many children in each band take 15 hours and 30 hours, stretched and term-time.

If the owner skips the cap check counts, set `"enforceCaps": false`. The script then gives a warning that the cap check was not done; show it.

## Funded hours

When the owner gives funded hours, not sessions, never divide. Put the hours in the funded field as a string ending in `h`, `hr`, `hrs` or `hours`, for example `"223.5h"`. The script divides by the session length (up to 10 hours) and lists each conversion in `fundedHoursConverted`; show those lines in the inputs table.
Put the hours in the session the funded children mostly attend: `FD`, `AM` or `PM`, as the owner said in question 2. Set the other funded fields to 0.
If the funded children attend a mix, split the hours across `FD`, `AM` and `PM` as the owner says, each as its own `"NNh"` string. If the owner gives one total and not the split, ask for the split; do not split it yourself.
Never put all the hours under `FD` by default. If the owner did not say which session, ask before you run the script.

## Input JSON

Band keys: `U2` (under 2s), `2to3` (2-year-olds), `3to4` (3 and 4-year-olds). Sessions: `FD` full day, `AM` morning, `PM` afternoon.
Use only the keys in the worked example. The script refuses any other key (exit 1).
Numbers may be plain numbers or strings such as "£6.25" or "1,140". Funded fields may also be hours, such as "22.35h".
`fundedProjection` defaults to `fundedBaseline`. `extras.projection` defaults to `extras.baseline`.
A band's rate for a year is needed only when that band has funded sessions in that year.
`holidayWeek` is `null`, or `{"total": {...}, "fundedBaseline": {...}, "fundedProjection": {...}}`.
`privateHourlyFee` is `null`, or the hourly fee for time over 10 hours in a funded session.
Each band in `bands` has the same shape; repeat for each age band the owner takes.

## Paste block (show this to the owner, in plain words)

```
Open weeks a year: 51
Session hours: full day 10, morning 5, afternoon 5
Private fees: full day £70, morning £38, afternoon £38
Hourly fee for time over 10 hours in a funded session: none
Voluntary charge per funded full day: £6, per funded half day: £3 (same next year)
This year's annual income (fees, voluntary charges, LA hourly funding only): £160,000

3 and 4-year-olds  (repeat for each age band you take; leave out bands you do not take)
  LA hourly rate: this year £5.71, next year £6.01
  Typical term-time week, total sessions: 40 full days, 10 mornings, 10 afternoons
  Funded sessions this year: 20 full days, 6 mornings, 4 afternoons (or funded hours a week, and which session the funded children mostly attend)
  Funded sessions next year: 21 full days, 6 mornings, 4 afternoons (or "same")
  Holiday week (only if open over 38 weeks with term-time only funded children): none
  Children: 15 hours stretched 4, 30 hours stretched 10, 15 hours term-time 0, 30 hours term-time 0
```

## Worked example

The paste block above becomes this input. It is the same as the `--template` output.

```json
{
  "labels": {
    "baseline": "2026/27",
    "projection": "2027/28"
  },
  "openWeeks": 51,
  "sessionHours": {
    "FD": 10,
    "AM": 5,
    "PM": 5
  },
  "privateFees": {
    "FD": 70,
    "AM": 38,
    "PM": 38
  },
  "privateHourlyFee": null,
  "extras": {
    "baseline": {
      "perFundedFullDay": 6,
      "perFundedHalfDay": 3
    },
    "projection": {
      "perFundedFullDay": 6,
      "perFundedHalfDay": 3
    }
  },
  "baselineAnnualRevenue": 160000,
  "enforceCaps": true,
  "stretchedWeeks": 51,
  "bands": {
    "3to4": {
      "rates": {
        "baseline": 5.71,
        "projection": 6.01
      },
      "sessions": {
        "total": {
          "FD": 40,
          "AM": 10,
          "PM": 10
        },
        "fundedBaseline": {
          "FD": 20,
          "AM": 6,
          "PM": 4
        },
        "fundedProjection": {
          "FD": 21,
          "AM": 6,
          "PM": 4
        }
      },
      "holidayWeek": null,
      "claimants": {
        "fifteenStretched": 4,
        "thirtyStretched": 10,
        "fifteenTerm": 0,
        "thirtyTerm": 0
      }
    }
  }
}
```

Run the script on it to see the result. This file holds no results on purpose.

## Show the result

First, read the warnings. If any warning says "funded sessions (...) are more than total sessions", show no figures at all. Say which band and session looks wrong, and ask whether hours or children were given instead of sessions. Correct the input and run again.

Otherwise, from the script output, show in this order:

1. **Inputs used**: a small table (not a question; the owner can correct it after), with any `fundedHoursConverted` lines.
2. **Headline**: projected income next year, change in £ and %, change per open week (with its label).
3. **By band**: a table of typical-week income for each year and the change.
4. **What drives it**: funded income, paid income and funded hours (typical week, before scaling).
5. **Break-even**: the `breakEven` line.
6. **Method and assumptions**: open weeks, how the year was built, and the scale factor when scaled.
7. **Warnings**: every warning, in plain words. One exception: if the owner said that no funded child in a band is term-time only, leave out the warning "if any funded child in this band is term-time only, the funded change may be overstated" for that band. Show it for every other band.
8. "Not financial advice. Check your LA's published rates."

## If the script cannot run

Say that the script could not run, and why (for example, Node is not available, or the command was not allowed). Then list the formulae below, without results, and stop. Do not work out any figure yourself, and do not give a figure from anywhere else, even when the owner's numbers look like an example.
If the command was not allowed, ask the owner to allow the `node` command and say you will run it again.

- Funded hours per funded session = the session length, up to 10 hours.
- Funded income for a week = funded hours x LA hourly rate + funded full days x full-day charge + funded half days x half-day charge.
- Paid income for a week = paid sessions x private fee for that session (+ hours over 10 in a funded session x the hourly fee).
- Annual income = week total x open weeks (or typical week x 38 + holiday week x (open weeks - 38) when a holiday week is given).
- With an annual figure: scale factor = your annual figure / modelled annual this year; next year = scale factor x modelled annual next year.
- Change = next year - this year. Per open week = change / open weeks.
- Break-even fee rise = the fall in modelled annual income / next year's annual paid income x 100%, where annual paid income is built the same way as annual income.
