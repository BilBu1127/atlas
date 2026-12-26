import { S, $, $$, esc, tier, pulse, chg, pct, price, money, q, fund, spark, band, BAL, CYC, TIER, TIERS, PULSE, ZONE, SIX, sixTag, tierColor, dirOf } from './core.js';
import { bandBar } from './drawer.js';

const st = { mode: 'ind', sector: '', tier: '', bal: '', pulse: '', stage: '', text: '', sort: 'tier', dir: 1, preset: '' };
const TI = Object.fromEntries(TIERS.map((t, i) => [t, i])), PI = { UP: 0, FLAT: 1, DOWN: 2 }, BI = { SHORTAGE: 0, BALANCED: 1, GLUT: 2 }, STG = ['TROUGH', 'RECOVERY', 'EXPANSION', 'PEAK', 'DOWNTURN'], ZI = { AGGRESSIVE: 0, ATTRACTIVE: 1, WATCH: 2, AVOID: 3 };
const PRE = {
  ind: [['new', '이번 판에 새 사실', i => S.week[i.id]?.facts?.some(f => f.new)], ['tight', '공급부족이면서 개선', i => i.balance === 'SHORTAGE' && i.now?.pulse === 'UP'], ['turn', '식은 산업의 반등', i => TI[i.tier] >= 2 && i.now?.pulse === 'UP'], ['peak', '정점을 지나는 중', i => i.cycle_stage === 'PEAK' || (TI[i.tier] <= 1 && i.now?.pulse === 'DOWN')], ['price', '업황은 좋은데 주가는 하락', i => i.now?.pulse === 'UP' && S.market?.industries[i.id]?.m1 < 0]],
  co: [['order', '수주잔고 30% 넘게 증가', c => fund(c.ticker)?.rpo?.yoy > 30], ['grow', '매출 50% 넘게 증가', c => fund(c.ticker)?.rev?.yoy > 50], ['high', '1년 고점 5% 이내', c => q(c.ticker)?.hi > -5], ['dip', '고성장인데 고점 대비 30% 하락', c => fund(c.ticker)?.rev?.yoy > 25 && q(c.ticker)?.hi < -30], ['news', '이번 주 8-K 공시', c => S.filings?.events?.[c.ticker]]],
  dd: [['new', '최근 90일 리서치', c => (Date.now() - new Date(c.deep_dive_ref.as_of)) / 864e5 < 90], ['moat', '해자가 확인된 곳', c => ['원문 확인', '숫자로 확인'].includes(c.deep_dive_ref.six?.moat.state)], ['wallet', '전방의 돈을 더 가져오는 곳', c => c.deep_dive_ref.six?.wallet.state === '상승'], ['due', '확인 날짜가 지난 곳', c => c.deep_dive_ref.checks?.some(k => k.date < new Date().toISOString().slice(0, 10))], ['zone', '관심 구간 안', c => ['AGGRESSIVE', 'ATTRACTIVE'].includes(band(c)?.zone)], ['hot', '과열·온기 산업만', c => c.industries.some(i => TI[S.ind[i]?.tier] <= 1)], ['fall', '리서치 뒤 20% 넘게 하락', c => band(c)?.move < -20]],
};
const best = c => Math.min(...c.industries.map(i => TI[S.ind[i]?.tier] ?? 9));
const COL = {
  ind: [['name', '산업', i => i.short], ['tier', '온도', i => TI[i.tier]], ['pulse', '이번 주', i => PI[i.now?.pulse]], ['bal', '수급', i => BI[i.balance]], ['stage', '사이클', i => STG.indexOf(i.cycle_stage)], ['w1', '1주', i => S.market?.industries[i.id]?.w1], ['m1', '1달', i => S.market?.industries[i.id]?.m1], ['n', '기업', i => i.companies.length]],
  co: [['name', '기업', c => c.name], ['tier', '산업', best], ['p', '종가', c => q(c.ticker)?.p], ['w1', '1주', c => q(c.ticker)?.w1], ['m1', '1달', c => q(c.ticker)?.m1], ['hi', '고점 대비', c => q(c.ticker)?.hi], ['rev', '매출 YoY', c => fund(c.ticker)?.rev?.yoy], ['rpo', '수주잔고 YoY', c => fund(c.ticker)?.rpo?.yoy]],
  dd: [['name', '기업', c => c.name], ['tier', '산업', best], ['zone', '판정', c => ZI[band(c)?.zone]], ['move', '리서치 이후', c => band(c)?.move], ['date', '작성', c => c.deep_dive_ref.as_of]],
};
const inds = c => c.industries.map(i => S.ind[i]).filter(Boolean).map(i => `<i class="dot" data-tier="${i.tier}"></i>${esc(i.short)}`).slice(0, 2).join(', ');
const nm = c => `<td class="nm"><b>${esc(c.name)}</b><small>${esc(c.ticker)}</small></td>`;
const ROW = {
  ind: i => { const m = S.market?.industries[i.id] || {}; return `<tr data-ind="${i.id}" tabindex="0"><td class="nm"><b>${esc(i.short)}</b><small>${esc(i.sector)}</small></td><td>${tier(i.tier)}</td><td class="wk">${pulse(i.now?.pulse)}<span>${esc(i.now?.headline)}</span></td><td><span class="bal" data-b="${i.balance}">${BAL[i.balance]}</span></td><td>${CYC[i.cycle_stage] || ''}</td><td class="r">${chg(m.w1)}</td><td class="r">${chg(m.m1)}</td><td class="r">${i.companies.length}</td></tr>`; },
  co: c => { const x = q(c.ticker) || {}, f = fund(c.ticker) || {}; return `<tr data-co="${esc(c.ticker)}" tabindex="0">${nm(c)}<td class="in">${inds(c)}</td><td class="r px">${c.inactive ? '상장 종료' : price(x.p ? x : null)}${spark(x.s, 64, 22)}</td><td class="r">${chg(x.w1)}</td><td class="r">${chg(x.m1)}</td><td class="r">${chg(x.hi)}</td><td class="r">${chg(f.rev?.yoy)}</td><td class="r">${chg(f.rpo?.yoy)}${f.rpo ? `<small>${money(f.rpo.v)}</small>` : ''}</td></tr>`; },
  dd: c => { const b = band(c), d = c.deep_dive_ref; return `<tr data-co="${esc(c.ticker)}" tabindex="0">${nm(c)}<td class="in">${inds(c)}</td><td class="bd">${d.six ? `<span class="sixes">${['moat', 'wallet', 'margin', 'pricing'].map(k => sixTag(d.six, k)).join('')}</span>` : b ? `${bandBar(b)}<small>${ZONE[b.zone] || '밴드 사이'}${b.old ? ', 1년 경과' : ''}</small>` : `<small>${esc(String(d.stance_zone || '밴드 없음').slice(0, 60))}</small>`}</td><td class="r">${chg(b?.move)}</td><td class="r">${esc(d.as_of)}</td></tr>`; },
};

function rows() {
  const t = st.text.toLowerCase(), okI = i => i && (!st.sector || i.sector === st.sector) && (!st.tier || i.tier === st.tier) && (!st.bal || i.balance === st.bal) && (!st.pulse || i.now?.pulse === st.pulse) && (!st.stage || i.cycle_stage === st.stage);
  const p = PRE[st.mode].find(x => x[0] === st.preset)?.[2], any = st.sector || st.tier || st.bal || st.pulse || st.stage;
  let L = st.mode === 'ind' ? S.pack.industries.filter(i => okI(i) && (!t || (i.name + i.short + i.id + i.companies.map(c => c.ticker + c.name)).toLowerCase().includes(t)))
    : S.pack.company_nodes.filter(c => (st.mode !== 'dd' || c.deep_dive_ref) && (!any || c.industries.some(i => okI(S.ind[i]))) && (!t || (c.ticker + c.name).toLowerCase().includes(t)));
  if (p) L = L.filter(p);
  const k = COL[st.mode].find(c => c[0] === st.sort)?.[2] || COL[st.mode][1][2];
  return L.map(x => [k(x), x]).sort(([a], [b]) => a == null ? 1 : b == null ? -1 : (typeof a === 'string' ? a.localeCompare(b, 'ko') : a - b) * st.dir).map(x => x[1]);
}

/** 사이클 곡선 위에 56개 산업을 올린다 */
function wave(host) {
  const w = host.clientWidth, narrow = w < 720, h = narrow ? 250 : 300, x0 = narrow ? 24 : 70, x1 = w - x0, Y = t => h * .55 - Math.sin((t - .5) * Math.PI * 1.25 - .55) * h * .21;
  const X = t => x0 + (x1 - x0) * t, at = { TROUGH: .06, RECOVERY: .28, EXPANSION: .53, PEAK: .76, DOWNTURN: .95 };
  const F = t => { const a = [[0, .82], [.06, .84], [.28, .63], [.53, .38], [.76, .24], [.95, .62], [1, .7]]; let i = 0; while (i < a.length - 2 && t > a[i + 1][0]) i++; const [p, q] = [a[i], a[i + 1]], u = Math.max(0, Math.min(1, (t - p[0]) / (q[0] - p[0]))), s = u * u * (3 - 2 * u); return h * (p[1] + (q[1] - p[1]) * s); };
  let d = ''; for (let i = 0; i <= 100; i++) d += `${i ? 'L' : 'M'}${X(i / 100).toFixed(1)} ${F(i / 100).toFixed(1)}`;
  let dots = '', labs = '';
  for (const s of STG) {
    const L = S.pack.industries.filter(i => i.cycle_stage === s).sort((a, b) => TI[a.tier] - TI[b.tier]), per = narrow ? (s === 'EXPANSION' ? 6 : 3) : s === 'EXPANSION' ? 10 : 5, gap = narrow ? 13 : 19, r = narrow ? 5 : 7;
    L.forEach((i, n) => { const c = n % per, rw = Math.floor(n / per), cnt = Math.min(per, L.length - rw * per), px = X(at[s]) + (c - (cnt - 1) / 2) * gap, py = F(at[s]) - 16 - rw * gap; dots += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r}" data-ind="${i.id}" data-tier="${i.tier}" class="${st.stage && st.stage !== s ? 'dim' : ''}" tabindex="0" role="button"><title>${esc(i.name)} · ${TIER[i.tier]}</title></circle>`; });
    labs += `<g class="stg ${st.stage === s ? 'on' : ''}" data-stage="${s}" role="button" tabindex="0"><rect x="${X(at[s]) - 44}" y="${h - 36}" width="88" height="34" rx="6"/><text x="${X(at[s])}" y="${h - 14}">${CYC[s]} ${L.length}</text></g>`;
  }
  host.innerHTML = `<svg viewBox="0 0 ${w} ${h}" height="${h}" width="${w}" aria-label="산업별 사이클 위치"><path class="ar" d="${d}L${X(1)} ${h - 42}L${X(0)} ${h - 42}Z"/><path class="ln" d="${d}"/>${dots}${labs}</svg>`;
  $$('.stg', host).forEach(g => g.onclick = () => { st.stage = st.stage === g.dataset.stage ? '' : g.dataset.stage; draw(); });
}

let root;
function draw() {
  const L = rows(), n = L.length;
  $$('[data-mode]', root).forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === st.mode));
  $('#pre', root).innerHTML = PRE[st.mode].map(([k, l]) => `<button type="button" data-pre="${k}" aria-pressed="${st.preset === k}">${l}</button>`).join('');
  $$('[data-pre]', root).forEach(b => b.onclick = () => { st.preset = st.preset === b.dataset.pre ? '' : b.dataset.pre; draw(); });
  $('#cnt', root).textContent = `${n}개`;
  $('#tb', root).innerHTML = `<table class="m-${st.mode}"><thead><tr>${COL[st.mode].map(([k, l], i) => `<th aria-sort="${st.sort === k ? (st.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-sort="${k}">${l}</button></th>`).join('')}</tr></thead><tbody>${L.slice(0, lim).map(ROW[st.mode]).join('')}</tbody></table>${n > lim ? `<button type="button" class="ghost" id="morerows">${n - lim}개 더 보기</button>` : ''}${n ? '' : '<p class="mute">조건에 맞는 항목이 없습니다. 필터를 하나 풀어 보세요.</p>'}`;
  $$('[data-sort]', root).forEach(b => b.onclick = () => { const k = b.dataset.sort; st.dir = st.sort === k ? -st.dir : ['w1', 'm1', 'hi', 'rev', 'rpo', 'p', 'n', 'date'].includes(k) ? -1 : 1; st.sort = k; draw(); });
  const mb = $('#morerows', root); if (mb) mb.onclick = () => { lim += 200; draw(); };
  wave($('#wave', root));
}
let lim = 60;
export function mount(view) {
  root = view; const opt = (o, all) => `<option value="">${all}</option>` + o.map(([v, l]) => `<option value="${esc(v)}" ${Object.values(st).includes(v) ? 'selected' : ''}>${esc(l)}</option>`).join('');
  view.innerHTML = `<section class="band con"><div class="head"><h1>콘솔</h1><p>산업 ${S.pack.industries.length}개와 기업 ${S.pack.company_nodes.length}개를 조건으로 걸러 봅니다.</p></div>
    <div class="wavebox"><h2>지금 사이클 어디쯤인가</h2><div id="wave"></div></div>
    <div class="ctl"><div class="seg" role="group" aria-label="보기">${[['ind', '산업'], ['co', '기업'], ['dd', '기업 리서치']].map(([k, l]) => `<button type="button" data-mode="${k}">${l}</button>`).join('')}</div>
      <input id="ctext" type="search" placeholder="이름·티커로 거르기" value="${esc(st.text)}" aria-label="이름이나 티커로 거르기"><button type="button" class="ghost" id="fold" aria-expanded="false">필터</button>
      <select id="f-sector" aria-label="섹터">${opt([...new Set(S.pack.industries.map(i => i.sector))].map(s => [s, s]), '모든 섹터')}</select><select id="f-tier" aria-label="온도">${opt(TIERS.slice(0, 4).map(t => [t, TIER[t]]), '모든 온도')}</select><select id="f-bal" aria-label="수급">${opt(Object.entries(BAL), '모든 수급')}</select><select id="f-pulse" aria-label="이번 주 변화">${opt(Object.entries(PULSE), '모든 변화')}</select><b id="cnt"></b></div>
    <div class="filters" id="pre" role="group" aria-label="빠른 조건"></div><div class="scroll" id="tb"></div></section>`;
  $$('[data-mode]', view).forEach(b => b.onclick = () => { Object.assign(st, { mode: b.dataset.mode, preset: '', ...(b.dataset.mode === 'dd' ? { sort: 'date', dir: -1 } : { sort: 'tier', dir: 1 }) }); lim = 60; draw(); });
  $('#ctext', view).oninput = e => { st.text = e.target.value; draw(); };
  for (const k of ['sector', 'tier', 'bal', 'pulse']) $(`#f-${k}`, view).onchange = e => { st[k] = e.target.value; draw(); };
  const fb = $('#fold', view), ctl = $('.ctl', view), cnt = () => { const n = ['sector', 'tier', 'bal', 'pulse'].filter(k => st[k]).length; fb.textContent = n ? `필터 ${n}` : '필터'; }; cnt();
  fb.onclick = () => fb.setAttribute('aria-expanded', ctl.classList.toggle('open')); ctl.addEventListener('change', cnt);
  const key = e => { if (e.key === 'Enter' && e.target.matches('tr,circle,.stg')) e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }; view.addEventListener('keydown', key);
  draw(); let w = innerWidth; const rs = () => { if (innerWidth !== w) { w = innerWidth; wave($('#wave', view)); } }; addEventListener('resize', rs);
  return () => { removeEventListener('resize', rs); view.removeEventListener('keydown', key); };
}
