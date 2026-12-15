#!/usr/bin/env node
'use strict';
// A local command-line runner. Accept reports from the UI or a compact JSON spec.
const fs = require('node:fs');
const { analyze, parseCSV } = require('./engine.js');

function execute(spec, csv) {
  if (!spec || !Array.isArray(spec.configs) || !spec.model) {
    throw new Error('Expected configs and model in a JSON object.');
  }
  const { configs } = spec;
  const model = csv === undefined ? spec.model : { kind:'csv', values:parseCSV(csv) };
  const r = analyze(configs, model);
  return {
    unit:'USD', days:r.days, paths:r.draws, any:r.any, all:r.all, counts:r.counts,
    accounts:r.results.map((s,i)=>({
      account:i+1, hits:s.hits, causes:s.reasons,
      firstBreachPath:s.firstHit || null, medianFinalUSD:s.median / 100
    }))
  };
}

function read(path,max) {
  const info = fs.statSync(path);
  if (!info.isFile() || info.size > max) throw new Error('Input is too large or not a regular file.');
  return fs.readFileSync(path,'utf8').replace(/^\uFEFF/,'');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    console.log('node cli.js report-or-config.json [daily.csv]\nAn optional CSV replaces the model. Prints aggregate JSON to stdout.');
  } else {
    try {
      if (args.length < 1 || args.length > 2) throw new Error('Usage: node cli.js report-or-config.json [daily.csv]');
      let spec;
      const raw = read(args[0],2000000);
      try { spec = JSON.parse(raw); } catch { throw new Error('Invalid JSON input.'); }
      const result = execute(spec, args.length === 2 ? read(args[1],500000) : undefined);
      console.log(JSON.stringify(result,null,2));
    } catch (e) {
      console.error('Drawdown Lab:', e.code || e.message);
      process.exitCode = 1;
    }
  }
}
module.exports = {execute};
