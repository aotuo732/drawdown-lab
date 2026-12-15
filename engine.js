/* Drawdown Lab · MIT. No clock, network, or DOM dependencies. */
(function (root) {
  'use strict';
  const modes = ['static', 'eod', 'locked'];
  const reasons = ['drawdown', 'daily', 'both'];

  function ensure(ok, field) {
    if (!ok) throw new RangeError(field);
  }
  function integer(n, min, max, field) {
    ensure(Number.isInteger(n) && n >= min && n <= max, field);
    return n;
  }
  function cents(n, field, min = 0, max = 10000000) {
    const rounded = Math.round(n * 100);
    ensure(Number.isFinite(n) && n >= min && n <= max &&
      Math.abs(n * 100 - rounded) < 0.000001, field);
    return rounded;
  }
  function account(a) {
    ensure(a && typeof a.name === 'string' && a.name.trim() && a.name.length <= 32, 'name');
    ensure(modes.includes(a.mode), 'mode');
    return {
      name: a.name.trim(), start: cents(a.start, 'start', 0.01),
      limit: cents(a.limit, 'limit', 0.01, a.start),
      daily: cents(a.daily, 'daily', 0, a.start),
      size: cents(a.size, 'size', 0.01, 10), mode: a.mode
    };
  }

  // Round absolute values before restoring the sign so +0.005 and -0.005 mirror.
  function scaled(pnl, size) {
    return Math.sign(pnl) * Math.round(Math.abs(pnl) * size / 100);
  }

  // Called once per path per account. Use a trace only when it will be displayed.
  function run(a, path, trace) {
    let equity = a.start, peak = equity, floor = equity - a.limit;
    let worst = 0, reason = '', day = 0;
    if (trace) trace.push({ day, equity, floor, pnl: 0 });
    for (const gross of path) {
      const pnl = scaled(gross, a.size);
      day++;
      equity += pnl;
      peak = Math.max(peak, equity);
      worst = Math.max(worst, peak - equity);
      if (a.mode === 'eod') floor = peak - a.limit;
      if (a.mode === 'locked') floor = Math.min(a.start, peak - a.limit);
      if (trace) trace.push({ day, equity, floor, pnl });
      const hitFloor = equity <= floor;
      const hitDaily = a.daily > 0 && pnl <= -a.daily;
      if (hitFloor || hitDaily) {
        reason = hitFloor && hitDaily ? 'both' : hitFloor ? 'drawdown' : 'daily';
        break;
      }
    }
    return { equity, floor, worst, day, reason };
  }

  function replay(config, values) {
    ensure(Array.isArray(values) && values.length > 0 && values.length <= 10000, 'rows');
    const trace = [];
    const result = run(account(config), values.map(x => cents(x, 'pnl', -1000000, 1000000)), trace);
    return { ...result, trace };
  }

  // Mulberry32. A fixed seed gives the same stream across browsers and Node.
  function random(seed) {
    let state = seed >>> 0;
    return function () {
      state = (state + 0x6D2B79F5) >>> 0;
      let z = Math.imul(state ^ (state >>> 15), 1 | state);
      z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    };
  }

  function analyze(configs, model) {
    ensure(Array.isArray(configs) && configs.length > 0 && configs.length <= 8, 'accounts');
    const accounts = configs.map(account);
    const csv = model.kind === 'csv';
    ensure(csv || model.kind === 'mc', 'kind');
    let draws, path, probability, win, loss, rng;
    if (csv) {
      ensure(Array.isArray(model.values) && model.values.length > 0 && model.values.length <= 10000, 'rows');
      draws = 1;
      path = model.values.map(x => cents(x, 'pnl', -1000000, 1000000));
    } else {
      draws = integer(model.draws, 1, 10000, 'draws');
      path = new Array(integer(model.days, 1, 252, 'days'));
      probability = cents(model.rate, 'rate', 0, 100) / 10000;
      win = cents(model.win, 'win', 0.01, 1000000);
      loss = cents(model.loss, 'loss', 0.01, 1000000);
      rng = random(integer(model.seed, 0, 4294967295, 'seed'));
    }
    const results = accounts.map(a => ({
      name: a.name, hits: 0, reasons: { drawdown: 0, daily: 0, both: 0 },
      firstHit: 0, endings: []
    }));
    const counts = new Array(accounts.length + 1).fill(0);
    const examples = [];
    for (let i = 0; i < draws; i++) {
      // Each account sees the SAME sequence, even if an earlier account stopped.
      if (!csv) for (let d = 0; d < path.length; d++) path[d] = rng() < probability ? win : -loss;
      let hits = 0;
      for (let j = 0; j < accounts.length; j++) {
        const stats = results[j];
        const r = run(accounts[j], path);
        stats.endings.push(r.equity);
        if (r.reason) {
          hits++;
          stats.hits++;
          stats.reasons[r.reason]++;
          if (!stats.firstHit) stats.firstHit = i + 1;
        }
      }
      counts[hits]++;
      if (i === 0 || results.some(r => r.firstHit === i + 1)) {
        examples.push({ id: i + 1, values: path.map(x => x / 100) });
      }
    }
    for (const stats of results) {
      stats.endings.sort((x, y) => x - y);
      const mid = Math.floor(draws / 2);
      stats.median = Math.round((stats.endings[mid] + stats.endings[draws - 1 - mid]) / 2);
      delete stats.endings;
    }
    return { draws, days: path.length, counts, results, examples, any: draws - counts[0], all: counts[accounts.length] };
  }

  // Intentionally narrow input: one plain numeric column. Never skip malformed data.
  function parseCSV(text) {
    ensure(typeof text === 'string' && text.length <= 500000, 'rows');
    const lines = text.replace(/^\uFEFF/, '').trim().split(/\r\n?|\n/);
    const header = lines[0].trim().toLowerCase() === 'pnl';
    if (header) lines.shift();
    ensure(lines.length > 0 && lines.length <= 10000, 'rows');
    return lines.map((raw, i) => {
      const s = raw.trim(), key = 'row ' + (i + (header ? 2 : 1));
      ensure(/^[+-]?\d+(\.\d{1,2})?$/.test(s), key);
      cents(Number(s), key, -1000000, 1000000);
      return Number(s);
    });
  }
  const api = { analyze, replay, parseCSV, modes, reasons };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Drawdown = api;
})(globalThis);
