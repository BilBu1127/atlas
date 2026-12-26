import { S, $, $$, esc, url, tier, pulse, chg, pct, price, money, day, q, fund, spark, indLink, src, palette, edition, KIND, PULSE, TIER, BAL, CYC, CHAINS, SIX, sixTag, studies, NEW, EDGE, TIERS, dirOf } from './core.js';
import { Terrain, layout } from './terrain.js';

const KO = ['', '1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];
const tk = t => esc(t.replace(/\.(KS|KQ|TW|SZ|T|TO|HK|PA|CO)$/, ''));

const big = s => { const f = fund(s.ticker), x = q(s.ticker); return `<article class="star">
  <div class="top"><span class="kind" data-k="${s.kind}">${KIND[s.kind]}</span><span class="tk">${tk(s.ticker)}</span>${stay(s)}${x ? `<span class="px">${price(x)} ${chg(x.w1)}</span>` : ''}</div>
  <h3><button type="button" data-co="${esc(s.ticker)}">${esc(s.name)}</button></h3><p class="hl">${esc(s.headline)}</p>
  <div class="metric"><b>${esc(s.metric?.value)}</b><span>${esc(s.metric?.label)}<small>${esc(s.metric?.prev)}</small></span></div>
  <p>${esc(s.detail)}</p><p class="so">${esc(s.why_now)}</p><p class="counter"><b>틀렸다면</b> ${esc(s.counter)}</p>
  <footer>${indLink(s.industry)}${src(s.url, s.source, s.date)}</footer>${x ? spark(x.s, 360, 54, 'wide') : ''}</article>`; };
const stay = s => s.new ? NEW : s.weeks > 1 ? `<em class="stay">${s.weeks}주째</em>` : '';
const row = s => { const x = q(s.ticker); return `<details class="pick" data-k="${s.kind}"><summary><span class="kind" data-k="${s.kind}">${KIND[s.kind]}</span><span class="who"><b>${esc(s.name)}</b><small>${tk(s.ticker)} ${stay(s)}</small></span><span class="hl">${esc(s.headline)}</span><span class="val"><b>${esc(s.metric?.value)}</b><small>${esc(s.metric?.label)}</small></span>${spark(x?.s, 72, 24) || '<i></i>'}${chg(x?.w1)}</summary>
  <div class="open"><p>${esc(s.detail)}</p><p class="so">${esc(s.why_now)}</p><p class="counter"><b>틀렸다면</b> ${esc(s.counter)}</p><footer>${indLink(s.industry)}<button type="button" class="chip" data-co="${esc(s.ticker)}">회사 상세</button>${src(s.url, s.source, s.date)}</footer></div></details>`; };

function backlog(key) {
  const L = Object.entries(S.filings?.fundamentals || {}).filter(([t, f]) => f[key] && S.co[t] && !S.co[t].inactive && f[key].v > (key === 'rpo' ? 3e8 : 2e8)).sort((a, b) => b[1][key].yoy - a[1][key].yoy).slice(0, 12), m = Math.min(500, L[0]?.[1][key].yoy || 1);
  return L.map(([t, f]) => `<button type="button" class="bar" data-co="${esc(t)}" title="${esc(S.co[t].name)} ${day(f[key].end, 1)} 기준 ${money(f[key].v)}, 전분기 대비 ${pct(f[key].qoq)}"><span class="lab"><b>${tk(t)}</b> ${esc(S.co[t].name)}</span><span class="track"><i class="${f[key].yoy > m ? 'cut' : ''}" style="width:${Math.min(100, Math.max(1.5, f[key].yoy / m * 100)).toFixed(1)}%"></i><em>${pct(f[key].yoy, 0)}</em></span><small>${money(f[key].v)}</small></button>`).join('');
}

function sectors(filter) {
  const by = {}; S.pack.industries.forEach(i => (by[i.sector] ??= []).push(i));
  const ord = { HEAT: 0, WARM: 1, NEUTRAL: 2, COLD: 3, FROZEN: 4 };
  return Object.entries(by).map(([s, L]) => { L = L.filter(i => filter === 'ALL' || S.week[i.id]?.pulse === filter || (filter === 'NEW' && S.week[i.id]?.facts?.some(f => f.new)) || (filter === 'MOVE' && S.edition.moves.some(m => m.id === i.id && m.field === 'tier'))).sort((a, b) => ord[a.tier] - ord[b.tier]);
    return L.length ? `<section class="sector"><h3>${esc(s)}</h3>${L.map(i => { const w = S.week[i.id] || {}, m = S.market?.industries?.[i.id]; return `<button type="button" class="irow" data-ind="${i.id}" data-tier="${i.tier}">${pulse(w.pulse)}<span class="t"><b>${esc(i.short)}</b>${tier(i.tier)}${S.edition.diff && !w.facts?.some(f => f.new) ? '<em class="stay">그대로</em>' : ''}</span><span class="h">${esc(w.headline)}</span>${chg(m?.w1)}</button>`; }).join('')}</section>` : ''; }).join('') || '<p class="mute">해당하는 산업이 없습니다.</p>';
}

/** 아래에서 위로: 완료된 기업 리서치가 산업 카드에 올린 사실 */
function rise(e) {
  const L = studies(); if (!L.length) return '';
  const I = S.pack.industries.filter(i => i.bottom_up?.length).map(i => ({ i, who: [...new Set(i.bottom_up.map(f => f.by || f.study))] })).sort((a, b) => b.who.length - a.who.length || (a.i.bottom_up[0].as_of < b.i.bottom_up[0].as_of ? 1 : -1));
  const today = new Date().toISOString().slice(0, 10), prev = S.editions[1]?.as_of, fresh = prev ? L.filter(c => c.deep_dive_ref.as_of > prev).length : 0, one = new Set();
  const due = L.flatMap(c => c.deep_dive_ref.checks.map(k => ({ ...k, c }))).filter(k => k.date >= today).sort((a, b) => a.date < b.date ? -1 : 1).filter(k => !one.has(k.c.ticker) && one.add(k.c.ticker)).slice(0, 8);
  const who = f => f.by && S.co[f.by] ? `<button type="button" class="by" data-co="${esc(f.by)}">${esc(S.co[f.by].name)}</button>` : `<span class="by">${esc(f.study)}</span>`;
  const pickF = i => { const seen = new Set(); return i.bottom_up.filter(f => !seen.has(f.by || f.study) && seen.add(f.by || f.study)).slice(0, 2); };
  const top = innerWidth > 900 ? 6 : 3;
  const co = c => { const d = c.deep_dive_ref; return `<button type="button" class="study" data-co="${esc(c.ticker)}"><time>${day(d.as_of)}</time><span class="who"><b>${esc(c.name)}</b><small>${tk(c.ticker)}${d.edition === 'LIMITED' ? ', 근거 제한' : ''}</small></span><span class="th">${esc(d.thesis_oneline)}</span><span class="sixes">${['moat', 'demand', 'pricing'].map(k => sixTag(d.six, k)).join('')}</span></button>`; };
  return `<section class="band rise"><div class="head"><h2>기업 리서치가 올린 산업의 사실</h2><p>끝난 기업 리서치 ${L.length}건과 산업 연구에서, 한 회사 밖에도 통하는 사실만 산업 ${I.length}개로 올렸습니다.${fresh ? ` 지난 주간판 뒤에 끝난 리서치는 ${fresh}건입니다.` : ''}</p></div>
    <div class="ups f3">${I.slice(0, 6).map(({ i, who: w }) => `<article><h3><button type="button" data-ind="${i.id}">${esc(i.short)}</button>${tier(i.tier)}</h3><ul>${pickF(i).map(f => `<li>${who(f)}<p>${esc(f.text)}</p>${src(f.url, f.source, f.date)}</li>`).join('')}</ul>${i.bottom_up.length > 2 ? `<button type="button" class="more" data-ind="${i.id}">사실 ${i.bottom_up.length}건, 출처 ${w.length}곳 모두 보기</button>` : ''}</article>`).join('')}</div>${fold('.ups', 3, Math.min(6, I.length), '개 산업')}
    <h3 class="sub">최근 끝난 기업 리서치</h3><div class="list">${L.slice(0, top).map(co).join('')}</div>${L.length > top ? `<details class="rest"><summary class="ghost">나머지 ${L.length - top}건</summary><div class="list">${L.slice(top).map(co).join('')}</div></details>` : ''}
    ${due.length ? `<h3 class="sub">리서치가 정해 둔 다음 확인</h3><p class="mute">분기 말로 적힌 날은 그 기간의 실적이 나올 때 확인합니다.</p><ul class="dues f3">${due.map(k => `<li><time>${day(k.date, 1)}</time><button type="button" class="by" data-co="${esc(k.c.ticker)}">${esc(k.c.name)}</button><p>${esc(k.metric)}</p><small>${[k.up && `좋아지면 ${esc(k.up)}`, k.down && `나빠지면 ${esc(k.down)}`].filter(Boolean).join('<br>')}</small></li>`).join('')}</ul>${fold('.dues', 3, due.length, '건')}` : ''}</section>`;
}

const JUMP = [['diff', '변화'], ['stories', '세 가지'], ['picks', '기업'], ['rise', '리서치'], ['orders', '주문'], ['moves', '온도'], ['inds', '산업'], ['cal', '일정']];
/** 휴대폰에서만 앞의 몇 개로 줄인다. 필터를 쓰면 펼친다 */
const fold = (sel, n, total, unit) => total > n ? `<button type="button" class="ghost foldbtn" data-fold="${sel}">${total - n}${unit} 더 보기</button>` : '';

/** 지난 판과 달라진 것. 바뀐 게 없으면 없다고 쓴다 */
function changes(e) {
  const d = e.diff; if (!d) return '';
  const co = t => S.co[t] ? `<button type="button" class="by" data-co="${esc(t)}">${esc(S.co[t].name)}</button>` : `<span>${esc(t)}</span>`, ind = i => `<button type="button" class="by" data-ind="${i}">${esc(S.ind[i]?.short)}</button>`;
  const E = d.edges.filter(x => x.action !== 'CONFIRM'), ok = d.edges.length - E.length;
  const box = (h, n, L, none, foot = '', cls = '') => `<div class="${cls}"><h3>${h} <b>${n || ''}</b></h3>${L.length ? `<ul>${L.map(x => `<li>${x}</li>`).join('')}</ul>` : `<p class="mute">${none}</p>`}${foot ? `<p class="mute">${foot}</p>` : ''}</div>`;
  return `<section class="band diff"><div class="head"><h2>지난 판과 달라진 것</h2><p>${day(d.as_of)} 판과 비교했습니다. ${d.facts ? `새 사실 ${d.facts}건이 산업 ${d.inds.length}개에 들어왔습니다.` : '새로 들어온 사실이 없습니다.'}</p></div><div class="dg">
    ${box('산업 온도', d.tier.length, d.tier.map(m => `${ind(m.id)} ${TIER[m.from]} → ${TIER[m.to]}`), '바뀐 산업이 없습니다')}
    ${box('이번 주 상태', d.pulse.length, d.pulse.map(m => `${ind(m.id)} ${PULSE[m.from]} → ${pulse(m.to)}${PULSE[m.to]}`), '바뀐 산업이 없습니다')}
    ${box('새로 든 기업', d.in.length, d.in.map(co), '새로 든 기업이 없습니다', d.out.length ? `빠진 기업: ${d.out.map(x => esc(x.name)).join(', ')}` : '', 'co')}
    ${box('산업 사이 연결', E.length, E.map(x => `${ind(x.from)} → ${ind(x.to)} <em class="new">${EDGE[x.action]}</em>`), '바뀐 연결이 없습니다', ok ? `기존 연결 ${ok}개에 새 근거가 붙었습니다` : '')}
    ${box('올라온 기업 리서치', d.research.length, d.research.map(co), '새로 끝난 리서치가 없습니다', '', 'co')}</div></section>`;
}

export function mount(view) {
  const e = S.edition; if (!e) { view.innerHTML = '<div class="boot"><p>아직 발행된 주간판이 없습니다.</p></div>'; return; }
  const n = { UP: 0, FLAT: 0, DOWN: 0 }; e.industries.forEach(i => n[i.pulse]++);
  const latest = e.week === S.editions[0].week, [y, w] = e.week.split('-W');
  const nxt = e.industries.flatMap(i => (i.next || []).map(x => ({ ...x, id: i.id }))).filter(x => x.date.length === 10 && x.date > e.as_of).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 14);
  const mv = e.moves.filter(m => m.field === 'tier'), T = ['FROZEN', 'COLD', 'NEUTRAL', 'WARM', 'HEAT'], up = m => T.indexOf(m.to) > T.indexOf(m.from);
  const late = (Date.now() - new Date(e.as_of)) / 864e5 > 10 && latest;
  view.innerHTML = `
  <section class="hero" id="hero"><canvas aria-hidden="true"></canvas><div class="peaks"></div>
    <div class="say"><p class="when"><label>${S.editions.length > 1 ? `<select id="ed" aria-label="주간판 선택">${S.editions.map(x => `<option value="${x.week}" ${x.week === e.week ? 'selected' : ''}>${x.week.replace('-W', '년 ')}주차</option>`).join('')}</select>` : `${y}년 ${w}주차`}</label><span>${day(e.as_of)} 미국장 기준${e.lead.note ? `. ${esc(e.lead.note)}` : ""}</span></p>
      <h1>${esc(e.lead.title)}</h1><p class="dek">${esc(e.lead.dek)}</p>
      <div class="split" role="img" aria-label="개선 ${n.UP}, 유지 ${n.FLAT}, 악화 ${n.DOWN}"><i data-p="UP" style="flex:${n.UP}"></i><i data-p="FLAT" style="flex:${n.FLAT}"></i><i data-p="DOWN" style="flex:${n.DOWN}"></i></div>
      <p class="count"><span>${pulse('UP')} 개선 <b>${n.UP}</b></span><span>${pulse('FLAT')} 유지 <b>${n.FLAT}</b></span><span>${pulse('DOWN')} 악화 <b>${n.DOWN}</b></span></p></div>
    <p class="key">봉우리가 높고 붉을수록 공급이 달리는 산업</p></section>
  <nav class="jump" aria-label="브리프 목차">${JUMP.map(([k, l]) => `<button type="button" data-jump="${k}">${l}</button>`).join('')}</nav>
  ${late ? `<p class="late">최신 주간판이 ${day(e.as_of)} 기준입니다. 이번 주 자동 갱신이 늦어지고 있습니다.</p>` : ''}
  ${changes(e)}
  <section class="tape scroll" aria-label="시장 지표">${(S.market?.macro || []).map(m => `<div><span>${esc(m.name)}</span><b>${m.unit === '$' ? '$' : m.unit === '₩' ? '₩' : ''}${m.p.toLocaleString('en', { maximumFractionDigits: m.p > 1000 ? 0 : 2 })}${m.unit === '%' ? '%' : ''}</b>${chg(m.w1, m.chg)}${spark(m.s, 72, 24)}</div>`).join('')}</section>
  <section class="band stories"><h2>이번 주 판을 바꾼 세 가지</h2><div class="three">${e.lead.stories.map(s => `<article><p class="fig">${esc(s.figure)}</p><p class="cap">${esc(s.label)}</p><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p><div class="chain">${s.chain.map(i => indLink(i)).join('<i aria-hidden="true"></i>')}</div></article>`).join('')}</div>
    ${e.macro?.length ? `<div class="macro">${e.macro.map(m => `<div><p><span>${esc(m.label)}</span><b>${esc(m.value)}</b><small>${esc(m.prev)}</small></p><p>${esc(m.text)} ${src(m.url, '', m.date)}</p></div>`).join('')}</div>` : ''}</section>
  <section class="band picks"><div class="head"><h2>이번 주 꼭 볼 기업</h2><p>주문, 병목, 기술, 가격에서 실제로 숫자가 움직인 곳만 골랐습니다. 오래된 소식은 45일이 지나면 빠지고, 주가는 순위에 넣지 않습니다.</p></div>
    <div class="stars">${e.radar.slice(0, 3).map(big).join('')}</div>
    <div class="filters" role="group" aria-label="유형">${['ALL', ...new Set(e.radar.slice(3).map(s => s.kind))].map((k, i) => `<button type="button" data-f="${k}" aria-pressed="${!i}">${k === 'ALL' ? '전체' : KIND[k]}</button>`).join('')}</div>
    <div class="list f5" id="plist">${e.radar.slice(3).map(row).join('')}</div>${fold('#plist', 5, e.radar.length - 3, '곳')}
    <h3 class="sub">논리가 흔들린 곳</h3><div class="list">${e.risks.map(row).join('')}</div></section>
  ${latest ? rise(e) : ''}
  ${S.filings ? `<section class="band orders"><div class="head"><h2>주문이 밀려오는 곳</h2><p>SEC 공시에서 매주 자동으로 뽑은 최근 분기 전년 대비 증가율입니다. 끊긴 막대는 500%를 넘은 곳으로, 합병이나 낮은 기저가 섞여 있습니다.</p><div class="filters" role="group" aria-label="지표"><button type="button" data-b="rpo" aria-pressed="true">확정 수주잔고</button><button type="button" data-b="rev" aria-pressed="false">분기 매출</button></div></div><div class="bars f6" id="bars">${backlog('rpo')}</div>${fold('#bars', 6, 12, '곳')}</section>` : ''}
  <section class="band moves"><h2>온도가 바뀐 산업 ${mv.length}</h2><div class="mv f5">${mv.sort((a, b) => up(b) - up(a)).map(m => `<article data-ind="${m.id}" data-up="${up(m)}" tabindex="0" role="button"><h3>${esc(S.ind[m.id].short)}</h3><p class="shift">${tier(m.from)}<i aria-hidden="true">→</i>${tier(m.to)}</p><p>${esc(m.reason)}</p><ul>${m.evidence.slice(0, 3).map(v => `<li>${esc(v)}</li>`).join('')}</ul></article>`).join('')}</div>${fold('.mv', 5, mv.length, '개')}</section>
  <section class="band inds"><div class="head"><h2>산업별 주간 동향</h2><p>오른쪽 숫자는 소속 기업 주가의 1주 중앙값입니다. 줄을 누르면 근거와 기업이 열립니다.</p><div class="filters" role="group" aria-label="변화 방향">${[['ALL', '전체 56'], ['UP', `개선 ${n.UP}`], ['DOWN', `악화 ${n.DOWN}`], ['FLAT', `유지 ${n.FLAT}`], ...(e.diff?.inds.length ? [['NEW', `새 소식 ${e.diff.inds.length}`]] : []), ['MOVE', `온도 변경 ${mv.length}`]].map(([k, l], i) => `<button type="button" data-s="${k}" aria-pressed="${!i}">${l}</button>`).join('')}</div></div><div class="sectors f2" id="secs">${sectors('ALL')}</div>${fold('#secs', 2, new Set(S.pack.industries.map(i => i.sector)).size, '개 섹터')}</section>
  ${nxt.length ? `<section class="band cal"><h2>다가오는 확인 지점</h2><ol>${nxt.map(x => { const [, m, d] = x.date.split('-'); return `<li><time datetime="${x.date}"><b>${+d}</b>${KO[+m]}</time><div>${indLink(x.id)}<p>${esc(x.what)}</p></div></li>`; }).join('')}</ol></section>` : ''}
  <footer class="foot"><p>온도는 조사 우선순위이며 매매 신호가 아닙니다. 주간판 ${day(e.as_of, 1)}, 시세 ${day(S.market?.as_of, 1)} (Yahoo Finance), 재무 SEC EDGAR.</p></footer>`;

  const flip = (attr, fn) => $$(`[data-${attr}]`, view).filter(b => b.closest('.filters')).forEach(b => b.onclick = () => { $$(`[data-${attr}]`, b.parentNode).forEach(x => x.setAttribute('aria-pressed', x === b)); fn(b.dataset[attr]); });
  const open = sel => { $(sel, view)?.classList.remove('f2', 'f3', 'f5', 'f6'); const b = $(`[data-fold="${sel}"]`, view); if (b) b.hidden = true; };
  $$('[data-fold]', view).forEach(b => b.onclick = () => open(b.dataset.fold));
  const jb = $$('[data-jump]', view), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  jb.forEach(b => { const t = $(`section.${b.dataset.jump}`, view); b.hidden = !t; b.onclick = () => t.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); });
  const io = new IntersectionObserver(L => L.forEach(x => { const b = jb.find(b => x.target.classList.contains(b.dataset.jump)); if (!b) return; x.isIntersecting ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); if (x.isIntersecting) b.parentNode.scrollTo({ left: b.offsetLeft - 90 }); }), { rootMargin: '-25% 0px -74%' });
  $$('section.band', view).forEach(x => io.observe(x));
  flip('f', k => { open('#plist'); $$('#plist .pick').forEach(d => d.hidden = k !== 'ALL' && d.dataset.k !== k); });
  flip('b', k => $('#bars').innerHTML = backlog(k)); flip('s', k => { open('#secs'); $('#secs').innerHTML = sectors(k); });
  $$('.mv article', view).forEach(a => a.onkeydown = ev => { if (ev.key === 'Enter') a.click(); });
  const ed = $('#ed', view); if (ed) ed.onchange = async () => { await edition(ed.value); view.replaceChildren(); stop(); again = mount(view); };
  let again;
  const hero = $('#hero', view), wide = () => innerWidth > 900;
  const T3 = new Terrain($('canvas', hero), $('.peaks', hero), { drift: true, surface: hero, cam: wide() ? { dist: 3.35, pitch: .62, yaw: -.3 } : { dist: 2.9, pitch: .78 }, fit: wide() ? 1.35 : .95,
    offset: () => wide() ? [.36, -.03] : [0, -.1], pick: id => id && document.querySelector(`.peak[data-id="${id}"]`) && import('./drawer.js').then(m => m.openInd(id)),
    avoid: () => { const a = hero.getBoundingClientRect(), b = $('.say', hero).getBoundingClientRect(); return [[b.left - a.left - 10, b.top - a.top - 10, b.right - a.left - 20, b.bottom - a.top + 10], [0, 0, 9999, 66]]; } });
  if (T3.failed) hero.classList.add('nogl'); else { T3.data(S.pack.industries, layout(S.pack.industries, S.pack.edges, CHAINS)); T3.colors(palette()); }
  const th = () => T3.colors(palette()); addEventListener('atlas-theme', th);
  const stop = () => { io.disconnect(); removeEventListener('atlas-theme', th); T3.destroy(); };
  return () => again ? again() : stop();
}
