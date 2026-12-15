'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { analyze, replay, parseCSV, modes } = require('../engine');
const base = {name:'A',start:1000,limit:100,daily:0,size:1,mode:'static'};
const model = {kind:'mc',days:30,draws:5000,rate:52,seed:42,win:300,loss:250};
const defaults = modes.map(mode => ({...base,mode,start:50000,limit:1800,daily:750}));
const csv = (...values) => ({kind:'csv',values});

test('floor equality stops permanently, including a later recovery', () => {
  const r = replay(base,[-99.99,-.01,200]);
  assert.deepEqual([r.day,r.reason,r.equity,r.worst,r.trace.length],[2,'drawdown',90000,10000,3]);
});
test('static floor never ratchets after gains', () => {
  const r = replay(base,[200,-150]);
  assert.equal(r.reason,'');
  assert.deepEqual(r.trace.map(x => x.floor),[90000,90000,90000]);
});
test('trailing floor moves only on new highs', () => {
  const r = replay({...base,mode:'eod'},[120,-40,10,-70]);
  assert.deepEqual(r.trace.map(x => x.floor),[90000,102000,102000,102000,102000]);
  assert.equal(r.reason,'drawdown');
});
test('capped floor locks at start even after further gains', () => {
  const r = replay({...base,mode:'locked'},[50,100,100,-220,-30]);
  assert.deepEqual(r.trace.map(x=>x.floor),[90000,95000,100000,100000,100000,100000]);
  assert.equal(r.day,5);
});
test('daily hit uses signed scaled net P&L, not distance from peak', () => {
  assert.equal(replay({...base,daily:50,size:2},[80,-25]).reason,'daily');
  assert.equal(replay({...base,daily:50},[-30,-30]).reason,'');
});
test('a simultaneous breach counts once', () => {
  const r = analyze([{...base,daily:100}],csv(-100,100));
  assert.deepEqual(r.results[0].reasons,{drawdown:0,daily:0,both:1});
  assert.equal(r.any,1);
  assert.equal(r.all,1);
});
test('opposite half cents round symmetrically', () => {
  const r = replay({...base,size:.5},[.01,-.01]);
  assert.deepEqual(r.trace.map(x=>x.pnl),[0,1,-1]);
});
test('independent stops on a shared path', () => {
  const r = analyze([base,{...base,limit:200}],csv(-150,200));
  assert.deepEqual(r.counts,[0,1,0]);
  assert.deepEqual(r.results.map(x=>x.median),[85000,105000]);
});
test('CSV accepts BOM, optional header, signs, CRLF and trailing newline', () => {
  assert.deepEqual(parseCSV('\uFEFFPNL\r\n+12.50\r\n-4\r\n0\r\n'),[12.5,-4,0]);
  assert.deepEqual(parseCSV('1\n2'),[1,2]);
});
test('invalid CSV never silently drops a bad day', () => {
  for (const x of ['pnl\n1,000','1\n\n2','1.999','pnl','Infinity','1e4','=2+3','1000001','1\n'.repeat(10001)]) {
    assert.throws(()=>parseCSV(x),RangeError);
  }
});
test('reject ambiguous, missing and out-of-bounds inputs', () => {
  for (const x of [{limit:1001},{size:0},{start:Infinity},{name:' '},{daily:-1},{mode:'intraday'}]) {
    assert.throws(()=>replay({...base,...x},[1]),RangeError);
  }
  for (const m of [{rate:101},{days:1.5},{draws:0},{seed:-1},{win:NaN},{loss:.005}]) {
    assert.throws(()=>analyze([base],{...model,...m}),RangeError);
  }
  assert.throws(()=>analyze([],model),RangeError);
  assert.throws(()=>analyze(Array(9).fill(base),model),RangeError);
});
test('all-win and all-loss boundaries', () => {
  assert.equal(analyze([base],{...model,rate:100}).any,0);
  assert.equal(analyze([base],{...model,rate:0}).any,model.draws);
});
test('seed 42 reproduces the published synthetic example', () => {
  const r = analyze(defaults,model);
  assert.deepEqual(r.counts,[4149,44,423,384]);
  assert.deepEqual(r.results.map(x=>x.hits),[384,851,807]);
  assert.deepEqual(r,analyze(defaults,model));
  assert.notDeepEqual(r.counts,analyze(defaults,{...model,seed:43}).counts);
});
test('identical accounts cannot split outcomes on any path', () => {
  const r = analyze([defaults[1],defaults[1]],model);
  assert.equal(r.counts[1],0);
  assert.equal(r.any,r.all);
});
test('all saved first-breach examples replay to a breach', () => {
  const r = analyze(defaults,model);
  r.results.forEach((s,i) => {
    const path = r.examples.find(e=>e.id===s.firstHit);
    assert.ok(replay(defaults[i],path.values).reason);
  });
});
test('sample file: only the static account survives', () => {
  const values = parseCSV(readFileSync(join(__dirname,'../examples/daily.csv'),'utf8'));
  const r = analyze(defaults,{kind:'csv',values});
  assert.deepEqual(r.counts,[0,0,1,0]);
  assert.deepEqual(r.results.map(x=>x.median),[49390_00,48790_00,48790_00]);
});
test('for equal limits a static hit implies capped and trailing hits', () => {
  for (let mask=0; mask<256; mask++){
    const path=Array.from({length:8},(_,i)=>mask & (1<<i) ? 60 : -45);
    const [s,e,c]=modes.map(mode=>Boolean(replay({...base,mode},path).reason));
    assert.ok((!s || c) && (!c || e));
  }
});
