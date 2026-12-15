'use strict';
const $ = id => document.getElementById(id);
const sample = 'pnl\n350\n400\n-250\n200\n-350\n-360\n-400\n-350\n-450\n400\n200\n';
let en = !navigator.language.toLowerCase().startsWith('zh'), kind, current, selected, pathId;
const t = s => s.split('|')[en ? 1 : 0];
const labels = {
  days:'交易日数|Trading days', draws:'路径数量|Paths', rate:'盈利日占比 (%)|Win chance (%)',
  win:'盈利日净赚 ($)|Net win ($)', loss:'亏损日净亏 ($)|Net loss ($)', seed:'随机种子|Seed',
  name:'账户名|Account name', start:'初始余额 ($)|Start ($)', limit:'回撤额度 ($)|Drawdown ($)',
  daily:'日亏损限额 ($)|Daily limit ($)', size:'盈亏倍数|Size multiplier', mode:'底线规则|Floor rule',
  static:'固定底线|Static', eod:'日终追踪|Trailing EOD', locked:'追踪至保本|Capped at start',
  drawdown:'触及底线|Floor hit', both:'同时触限|Both limits', dailyHit:'日亏触限|Daily hit',
  accounts:'账户数量|Account count', rows:'数据行数或文件大小|Row count or file size', pnl:'每日盈亏|Daily P&L'
};
const limits = {days:[1,252],draws:[1,10000],rate:[0,100],win:[.01,1000000],loss:[.01,1000000],
  seed:[0,4294967295],start:[.01,10000000],limit:[.01,10000000],daily:[0,10000000],size:[.01,10]};
const number = x => x.toLocaleString('en-US',{maximumFractionDigits:2});
const money = cents => (cents < 0 ? '−' : '') + '$' + number(Math.abs(cents)/100);
const pct = (n,total) => {
  if (n === 0 || n === total) return n === 0 ? '0%' : '100%';
  const p = n * 100 / total;
  return p < .05 ? '<0.1%' : p >= 99.95 ? '>99.9%' : p.toFixed(1)+'%';
};
function element(tag, text, css) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (css) e.className = css;
  return e;
}
function translate() {
  document.documentElement.lang = en ? 'en' : 'zh-CN';
  document.title = 'Drawdown Lab · ' + t('多账户回撤模拟|Multi-account drawdown');
  $('lang').textContent = en ? '中文' : 'English';
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t));
  $('notes').replaceChildren(...[
    '固定底线 = 初始余额 − 回撤额度。日终追踪 = 历史最高收盘余额（含初始余额）− 回撤额度。追踪至保本的底线最高为初始余额。|Static floor = start minus drawdown. Trailing floor = highest close including start minus drawdown. Capped mode limits the floor to the initial balance.',
    '每日将净盈亏乘以账户倍数，四舍五入至美分。收盘余额小于等于底线，或单日净亏达到已启用的日限额，即视为触限。|Size scales each net daily outcome, rounded to cents with half cents away from zero. Closing at or below the floor or losing at least the enabled daily limit stops that account.',
    '随机模拟假设每天独立，只有固定盈利和固定亏损两种结果。所有账户共用同一路径。频率仅反映所设模型，无法预测真实风险。|Simulation uses independent, binary days with fixed win and loss amounts. Accounts share each path. Frequencies describe this model only and cannot predict actual risk.',
    '范围：1–8 个账户，1–252 个交易日，1–10,000 条路径。历史回放按输入顺序逐行计算，不随机重排。|Use 1–8 accounts, 1–252 days and 1–10,000 paths. CSV replay preserves row order without resampling.'
  ].map(s => element('p', t(s))));
  setMode(kind);
}
function inputs(where,obj) {
  where.replaceChildren();
  for (const [key,value] of Object.entries(obj)) {
    const label = element('label'), caption = element('span', t(labels[key]));
    caption.dataset.t = labels[key];
    const field = element(key === 'mode' ? 'select' : 'input');
    field.name = key;
    if (key === 'mode') {
      for (const m of Drawdown.modes) {
        const o = element('option', t(labels[m]));
        o.value = m;
        o.dataset.t = labels[m];
        field.append(o);
      }
    } else if (key === 'name') field.maxLength = 32;
    else {
      field.type = 'number';
      [field.min,field.max] = limits[key];
      field.step = ['days','draws','seed'].includes(key) ? 1 : .01;
    }
    field.value = value;
    label.append(caption,field);
    if (key === 'name' || key === 'mode') label.className = 'wide';
    where.append(label);
  }
}
function read(where) {
  return Object.fromEntries(Array.from(where.querySelectorAll('input,select'), f =>
    [f.name,f.type === 'number' ? f.valueAsNumber : f.value]));
}
function updateAccounts() {
  const all = $('accounts').children;
  $('add').disabled = all.length >= 8;
  for (const box of all) {
    const a = read(box);
    box.querySelector('summary').replaceChildren(element('small', t(labels[a.mode])),document.createTextNode(a.name.slice(0,14)));
    box.querySelector('button').hidden = all.length === 1;
  }
}
function add(a,open) {
  const box = element('details'), fields = element('div',undefined,'fields');
  box.open = open;
  inputs(fields,a);
  const remove = element('button',t('移除账户|Remove account'),'remove link');
  remove.dataset.t = '移除账户|Remove account';
  remove.onclick = () => {box.remove(); dirty();};
  box.append(element('summary'),fields,remove);
  $('accounts').append(box);
  updateAccounts();
}
function dirty() {
  updateAccounts();
  $('stale').hidden = false;
  $('error').hidden = true;
  $('export').disabled = $('trace').disabled = true;
}
function setMode(mode) {
  kind = mode;
  $('history').hidden = kind !== 'csv';
  $('settings').hidden = kind === 'csv';
  for (const id of ['mc','csv']) {
    $(id).classList.toggle('on', id === mode);
    $(id).setAttribute('aria-pressed', String(id === mode));
  }
  $('run').textContent = t(kind === 'mc' ? '运行模拟 →|Run simulation →' : '开始回放 →|Replay data →');
}
function reset() {
  inputs($('settings'),{days:30,draws:5000,rate:52,seed:42,win:300,loss:250});
  $('accounts').replaceChildren();
  ['static','eod','locked'].forEach((mode,i) => add({
    name:'Account '+String.fromCharCode(65+i), start:50000,limit:1800,daily:750,size:1,mode
  },i === 0));
  $('pnl').value = sample;
  kind = 'mc';
  translate();
  run();
}
function error(key) {
  const row = key.startsWith('row ');
  const name = row ? t('第 |Line ')+key.slice(4)+t(' 行|') : labels[key] ? t(labels[key]) : key;
  const help = row ? t('请每行填写一个数字，最多两位小数。|Enter one number per row with at most two decimals.') :
    key === 'rows' ? t('请输入 1–10,000 行，文件不超过 500 KB。|Use 1–10,000 rows and at most 500 KB.') :
    key === 'limit' || key === 'daily' ? t('请检查数值，不能超过初始余额。|Check the amount. It cannot exceed the starting balance.') :
    limits[key] ? limits[key].join(' – ') : '';
  $('error').textContent = t('请检查 |Check ')+name+' · '+help;
  $('error').hidden = false;
}
function run() {
  dirty();
  try {
    const configs = Array.from($('accounts').children,read);
    const model = kind === 'mc' ? {kind,...read($('settings'))} : {kind,values:Drawdown.parseCSV($('pnl').value)};
    const result = Drawdown.analyze(configs,model);
    current = {configs,model,result};
  } catch (err) {error(err.message);return;}
  selected = 0;
  pathId = 1;
  $('stale').hidden = $('error').hidden = true;
  $('export').disabled = $('trace').disabled = false;
  render();
}
function render() {
  const {result:r,model} = current;
  const csv = model.kind === 'csv';
  $('meta').textContent = csv ? 'CSV · '+r.days+t(' 天| days') :
    number(r.draws)+t(' 条路径 × | paths × ')+r.days+t(' 天 · 种子 | days · seed ')+model.seed;
  $('kpis').replaceChildren();
  const cards = [[t('至少一户触限|Any breach'),r.any],[t('全部账户触限|All breached'),r.all],[t('全部账户存续|All survived'),r.counts[0]]];
  for (const [name,n] of cards) {
    const item = element('div',undefined,'kpi');
    item.append(element('small',name),element('strong',csv ? t(n ? '是|Yes':'否|No') : pct(n,r.draws)),
      element('small',csv ? t('历史回放|Replay') : number(n)+' / '+number(r.draws)+t(' 条| paths')));
    $('kpis').append(item);
  }
  $('bars').replaceChildren();
  r.counts.forEach((n,i) => {
    const line = element('div',undefined,'dist'), track = element('div'), bar = element('i');
    bar.style.width = (100*n/r.draws)+'%';
    track.append(bar);
    line.append(element('span',i+t(' 个账户| of ')+(en ? r.results.length : '')),track,element('b',csv ? t(n?'是|Yes':'—|—') : pct(n,r.draws)));
    $('bars').append(line);
  });
  $('metric').textContent = t(csv ? '触限日|Breach day' : '触限比例|Breach rate');
  $('rows').replaceChildren();
  r.results.forEach((stats,i) => {
    const row = element('tr'), cell = element('td'), btn = element('button',stats.name);
    btn.append(element('small',t(labels[current.configs[i].mode])+' · '+current.configs[i].size+'×'));
    btn.onclick = () => {selected = i;inspect();};
    cell.append(btn);
    const hit = csv ? (stats.hits ? 'D'+Drawdown.replay(current.configs[i],model.values).day : '—') : pct(stats.hits,r.draws);
    row.append(cell,element('td',hit),element('td',Drawdown.reasons.map(k => number(stats.reasons[k])).join(' / ')),element('td',money(stats.median)));
    $('rows').append(row);
  });
  inspect();
}
function inspect() {
  const {result:r,model} = current;
  Array.from($('rows').children).forEach((row,i) => {
    row.classList.toggle('chosen',i===selected);
    row.querySelector('button').setAttribute('aria-pressed',String(i===selected));
  });
  $('scenario').replaceChildren();
  for (const item of r.examples) {
    const first = r.results[selected].firstHit === item.id;
    const option = element('option',model.kind === 'csv' ? t('历史路径|Recorded path') :
      '#'+item.id+(first ? t(' · 本户首次触限路径| · first breach here') : item.id===1 ? t(' · 首条样本| · first sample') : t(' · 其他账户触限| · other breach')));
    option.value = item.id;
    $('scenario').append(option);
  }
  $('scenario').value = pathId;
  const a = current.configs[selected];
  current.path = Drawdown.replay(a,r.examples.find(e=>e.id===pathId).values);
  const {day,reason,worst} = current.path;
  $('lineName').textContent = a.name+t(' 余额| balance');
  $('hit').textContent = reason ? 'D'+day+' · '+t(labels[reason==='daily' ? 'dailyHit' : reason]) : t('未触限|No breach');
  $('hit').className = 'tag'+(reason ? ' fail' : '');
  $('cursor').max = day;
  $('cursor').value = day;
  $('explain').textContent = t('本路径最大回撤 |Max drawdown on this path ')+money(worst)+t(' · 拖动查看每日余额| · Slide to inspect a day');
  chart();
}
function chart() {
  const {trace,day} = current.path;
  const w = Math.max(270,$('plot').clientWidth), h = w < 480 ? 202 : 240;
  const left = w < 480 ? 63 : 79, right = w-12;
  const index = +$('cursor').value;
  let low=Infinity, high=-Infinity;
  for (const x of trace) {low=Math.min(low,x.floor,x.equity);high=Math.max(high,x.equity);}
  const padding = Math.max(1,(high-low)*.1);
  low -= padding;high += padding;
  const X = i => left+(right-left)*i/day;
  const Y = v => h-30-(h-46)*(v-low)/(high-low);
  const points = key => trace.map(p=>X(p.day).toFixed(2)+','+Y(p[key]).toFixed(2)).join(' ');
  let svg = '<svg viewBox="0 0 '+w+' '+h+'" aria-hidden="true" font-size="11" fill="#63708d"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#416bf9" stop-opacity=".21"/><stop offset="1" stop-color="#416bf9" stop-opacity="0"/></linearGradient></defs>';
  for (let i=0;i<=4;i++) {
    const value = low+(high-low)*i/4,y = Y(value);
    const tick = Math.abs(value)>9999999 ? new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(value/100) : number(Math.round(value/(high-low<1000 ? 1 : 100))*(high-low<1000 ? .01 : 1));
    svg += '<path d="M'+left+' '+y+'H'+right+'" stroke="#e6ebf3"/><text x="'+(left-9)+'" y="'+(y+4)+'" text-anchor="end">'+tick+'</text>';
  }
  const ticks = Math.min(day,w<480?4:6);
  for(let i=0;i<=ticks;i++){
    const d = Math.round(day*i/ticks);
    svg+='<text x="'+X(d)+'" y="'+(h-7)+'" text-anchor="'+(i===ticks?'end':'middle')+'">D'+d+'</text>';
  }
  const p = trace[index];
  svg += '<polygon points="'+left+','+(h-30)+' '+points('equity')+' '+right+','+(h-30)+'" fill="url(#shade)"/>'+
    '<polyline points="'+points('floor')+'" fill="none" stroke="#cd7226" stroke-width="2" stroke-dasharray="6 4"/>'+
    '<polyline points="'+points('equity')+'" stroke="#214fdd" stroke-width="2.3" stroke-linejoin="round" fill="none"/>'+
    '<path stroke="#9aabc3" stroke-dasharray="3 3" d="M'+X(index)+' 12V'+(h-30)+'"/>'+
    '<circle cx="'+X(index)+'" cy="'+Y(p.equity)+'" r="4.8" fill="#214fdd" stroke="white" stroke-width="2"/></svg>';
  // SVG contains only numeric coordinates, never user-supplied text.
  $('plot').innerHTML = svg;
  $('chartdata').replaceChildren(element('b','D'+index+' / '+day),element('span',t('净盈亏 |P&L ')+money(p.pnl)),
    element('span',t('余额 |Balance ')+money(p.equity)),element('span',t('底线 |Floor ')+money(p.floor)));
  $('plot').onpointerdown = e => {
    const x = e.clientX - $('plot').getBoundingClientRect().left;
    $('cursor').value = Math.round((x-left)/(right-left)*day);
    chart();
  };
}
function save(name,text,type='text/csv') {
  const link = element('a');
  link.href = URL.createObjectURL(new Blob([text],{type}));
  link.download = name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
$('export').onclick = () => {
  const {configs,model,result} = current;
  save('drawdown-report.json', JSON.stringify({version:'0.1.0',currency:'USD',inputUnit:'dollars',medianUnit:'cents',configs,model,result},null,2),'application/json');
};
$('trace').onclick = () => save('account-'+(selected+1)+'-path-'+pathId+'.csv','day,pnl,equity,floor,breach\n'+
  current.path.trace.map(p=>[p.day,...[p.pnl,p.equity,p.floor].map(c=>(c/100).toFixed(2)),p.day===current.path.day?current.path.reason:''].join(',')).join('\n'));
$('sample').onclick = () => save('example.csv',sample);
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  $('file').value = '';
  dirty();
  if (file.size>500000) return error('rows');
  try { $('pnl').value = await file.text(); dirty(); } catch { error('rows'); }
};
$('add').onclick = () => {
  const used = Array.from($('accounts').children,b => read(b).name);
  const suffix = Array.from('ABCDEFGH').find(c => !used.includes('Account '+c));
  add({name:'Account '+suffix,start:50000,limit:1800,daily:750,size:1,mode:'eod'},true);
  dirty();
};
$('lang').onclick = () => {en = !en;translate();updateAccounts();if (current) render();};
$('run').onclick = () => {run();if ($('error').hidden && window.innerWidth<=760) $('meta').scrollIntoView({block:'start'});};
$('reset').onclick = reset;
$('cursor').oninput = chart;
$('scenario').onchange = () => {pathId = +$('scenario').value;inspect();};
for (const id of ['mc','csv']) $(id).onclick = () => {if(kind!==id){setMode(id);dirty();}};
for (const id of ['settings','accounts','pnl']) $(id).oninput = dirty;
window.addEventListener('resize',()=>{if(current) chart();});
reset();
