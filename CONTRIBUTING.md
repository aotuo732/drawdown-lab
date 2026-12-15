# Contributing

Open `index.html` locally. For an engine change, use Node.js 20+ and run `node --test`. There is no build step.

## Reporting a discrepancy

Give the version, mode, starting balance, limits, size and a minimal **synthetic** P&L series. Specify the expected floor and balance on the first day that differs. Include the seed and model settings for a simulation. Keep account identifiers, real trading history and exported reports private.

## Pull requests

1. Keep one behavior change per pull request. Add a failing example in `test/engine.test.js` and explain the arithmetic.
2. Keep the monetary state in integer cents and make rules explicit. Maintain the identical sequence across accounts.
3. Run the test suite. For UI changes, check both languages, keyboard navigation, a narrow screen, CSV errors and exported units.
4. Update both guides if assumptions change. Use synthetic examples and explain any changes to seeded reference counts.

Contributions are accepted under the repository's MIT license.
