'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execute } = require('../cli.js');
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const spec = require('../examples/config.json');

test('report replay ignores precomputed results and does not echo labels or raw history', () => {
  const output = execute({...spec, result:{any:9999}});
  assert.equal(output.any,851);
  assert.equal(output.accounts[0].medianFinalUSD,50750);
  assert.doesNotMatch(JSON.stringify(output),/Account A|values|examples/);
});
test('CSV overrides the simulation using the same account rules', () => {
  const output = execute(spec,'pnl\n2500\n-750');
  assert.deepEqual(output.counts,[0,0,0,1]);
  assert.equal(output.accounts[2].causes.daily,1);
});
test('malformed input fails before an aggregate is returned', () => {
  assert.throws(()=>execute(null),/configs/);
  assert.throws(()=>execute(spec,'pnl\n12\n=4+1'),/row 3/);
});
test('command line accepts the documented example files and returns JSON', () => {
  const child = spawnSync(process.execPath,['cli.js','examples/config.json','examples/daily.csv'],{
    cwd:join(__dirname,'..'),encoding:'utf8'
  });
  assert.equal(child.status,0,child.stderr);
  assert.deepEqual(JSON.parse(child.stdout).counts,[0,0,1,0]);
});
test('command line reports invalid JSON without printing file contents', () => {
  const child = spawnSync(process.execPath,['cli.js','examples/daily.csv'],{
    cwd:join(__dirname,'..'),encoding:'utf8'
  });
  assert.equal(child.status,1);
  assert.equal(child.stdout,'');
  assert.match(child.stderr,/Invalid JSON/);
  assert.doesNotMatch(child.stderr,/350/);
});
