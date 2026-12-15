# Drawdown Lab

Compare drawdown rules on the **same daily net P&L path**. Open the browser app offline or use the calculation engine directly in Node.js. English and 简体中文 are included.

[中文说明](README.zh-CN.md) · [Sample input](examples/daily.csv) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)

## Try it in a minute

1. Download the source archive, extract it and open `index.html` in a modern browser. Keep the four web files together. No account, server, install or package manager is needed.
2. Select **CSV replay** and run the supplied 11-day sample. Select Account B in the comparison table and inspect day 9.
3. Switch to **Simulation** and run again. Change the seed to generate another set of paths, or keep it fixed to compare settings. Select a sample path or the first path on which an account breached.

The example highlights a practical difference. A gain can tighten a trailing threshold enough to stop an account even when a fixed threshold would leave room to continue.

| Synthetic account | Floor at day 9 | Day 9 balance | Outcome |
| --- | ---: | ---: | --- |
| A · Static | $48,200 | $48,790 | Finishes day 11 at $49,390 |
| B · Trailing at close | $48,950 | $48,790 | Stops on day 9 |
| C · Capped at start | $48,950 | $48,790 | Stops on day 9 |

All three start with $50,000, a $1,800 drawdown allowance, a $750 daily loss limit and 1× exposure. The high close is $50,750. To see the cap matter, replay `2500` then `-1850` with the daily limit disabled. B stops at $50,650, while C has a $50,000 floor and survives.

## Model and semantics

- Run 1–8 accounts over a single ordered CSV series, or simulate 1–10,000 independent paths of 1–252 days each. Each simulated day draws either a fixed net win or a fixed net loss. The seeded generator is Mulberry32.
- Every account receives the same underlying series within a path. Exposure scales the daily dollar result. Each scaled change is rounded to cents, with exact half cents rounded away from zero.
- Let **S** be the starting balance, **H** the highest closing balance so far including S, and **D** the drawdown allowance. Static floor = S − D. Trailing floor = H − D. Capped floor = min(S, H − D).
- A close at or below the floor, or a daily net loss at least as large as the enabled daily limit, permanently stops that account. Zero disables the daily limit. The first breach locks the balance. Other accounts continue. A double hit counts once.
- The median ending balance includes stopped accounts. Maximum drawdown uses close-to-close peaks through the stop. “All breached” means all accounts stopped somewhere along a path, possibly on different days.
- The default 5,000 paths use seed 42, 30 days, 52% daily win probability, +$300 and −$250. The counts for 0, 1, 2 and 3 stopped accounts are **4,149 / 44 / 423 / 384**. These are reproducible examples with invented parameters.

This is an educational scenario model. It cannot infer intraday breaches from closing values. It excludes payouts, profit targets, resets, changing exposure, uncertain slippage and firm-specific exceptions. Simulated frequencies do not predict trading outcomes. Check the actual rules independently.

## Data and privacy

Use one plain signed USD value per line, in chronological order, optionally headed by `pnl`. Include fees in the values. Decimal point only, up to two decimal places. No thousands separators, symbols, dates, embedded blank lines or extra columns. Up to 10,000 days and 500 KB. The first malformed row stops parsing.

The app uses no remote dependencies, analytics, cookies or application storage. Refreshing resets the workspace. **Export report** saves a JSON file that includes your inputs, including any account labels and CSV history. **Path CSV** saves the selected account's observed path, including day 0, up to its stop or the final day. The exported path has multiple columns. Use only its daily P&L column after day 0 for input, with size set to 1 to avoid double scaling. Keep reports private.

## Recompute a report from the command line

With Node.js 20 or newer you can run the same calculation without a browser. Start with the included JSON spec, or pass an exported browser report. The runner ignores previously calculated results and recomputes from the inputs.

```sh
node cli.js examples/config.json
node cli.js examples/config.json examples/daily.csv
node cli.js drawdown-report.json
```

An optional second file replaces the model with an ordered CSV replay. The CLI writes aggregate JSON to standard output, omitting labels and raw history. The `counts` array indexes paths by the number of stopped accounts, starting at zero. Median amounts in CLI output are USD. Invalid inputs produce a nonzero exit code.

## Use the engine

With Node.js 20 or later, run `node --test` from the extracted repository. No dependencies to install.

```js
const { readFileSync } = require('node:fs')
const { replay, parseCSV, analyze } = require('./engine.js')
const a = { name: 'B', start: 50000, limit: 1800, daily: 750, size: 1, mode: 'eod' }
const values = parseCSV(readFileSync('examples/daily.csv', 'utf8'))
const stop = replay(a, values)
console.log(stop.reason, stop.day, stop.equity / 100) // drawdown 9 48790
const model = { kind: 'mc', days: 30, draws: 5000, seed: 42, rate: 52, win: 300, loss: 250 }
console.log(analyze([a], model).any) // 851
```

Inputs and example path values are dollars. Returned `equity`, `floor`, `worst`, trace `pnl` and `median` are integer cents. Modes are `static`, `eod` and `locked`. For a single replay across multiple accounts pass `{kind: 'csv', values}` to `analyze`. Invalid input throws a RangeError.

## Roadmap

- Compare the binary model against a reproducible block bootstrap of a historical series.
- Add configurable session boundaries before supporting timestamped intraday records.
- Extend the sample set with public, synthetic fixtures for additional rule conventions.

Bug reports with a minimal synthetic series and expected balances are welcome. See [safety and privacy reporting](SECURITY.md).
