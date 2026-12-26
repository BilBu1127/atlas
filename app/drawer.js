// 산업·기업 상세 패널 — 모든 화면이 같은 패널을 쓴다
import { S, $, $$, esc, url, tier, pulse, chg, pct, price, money, day, q, fund, name, spark, band, indLink, src, BAL, CYC, REL, KIND, ZONE, PULSE, TIER, SIX, sixDir, NEW, edgeTag, dirOf } from './core.js';
const el = $('#drawer'); let back = null, trail = [];

export function closeDrawer(now) { if (!el.classList.contains('on')) return; el.classList.remove('on'); el.inert = true; el.setAttribute('aria-hidden', 'true'); trail = []; document.body.classList.remove('has-drawer'); if (!now) { back?.focus?.({ preventScroll: true }); const n = history.state?.trail?.length; if (n) history.go(-n); } dispatchEvent(new Event('atlas-closed')); }
const reopen = k => k[0] === 'i' ? openInd(k.slice(1)) : openCo(k.slice(1));
addEventListener('popstate', e => { const t = e.state?.trail; if (!t?.length) return closeDrawer(true); trail = [...t]; reopen(trail.at(-1)); });
function show(html, key) {
  if (!el.classList.contains('on')) back = document.activeElement;
  if (trail.at(-1) !== key) { trail.push(key); history.pushState({ trail: [...trail] }, ''); }
  el.innerHTML = `<div class="dtop">${trail.length > 1 ? '<button type="button" class="ghost" id="dback">이전</button>' : '<span></span>'}<button type="button" class="ghost" id="dclose">닫기</button></div>${html}`;
  el.inert = false; el.removeAttribute('aria-hidden'); el.classList.add('on'); document.body.classList.add('has-drawer'); el.scrollTop = 0;
  $('#dclose', el).onclick = () => closeDrawer(); const b = $('#dback', el);
  if (b) b.onclick = () => history.back();
}
const sec = (h, b, open = true) => b ? `<section><h3>${h}</h3>${b}</section>` : '';
const more = (h, b) => b ? `<details><summary>${h}</summary>${b}</details>` : '';
const para = t => t ? `<p>${esc(t)}</p>` : '';

export function coRow(t, extra = '') {
  const c = S.co[t], x = q(t); if (!c) return '';
  return `<button type="button" class="corow" data-co="${esc(t)}"><span class="tk">${esc(t.replace(/\.(KS|KQ|TW|SZ|T|TO|HK|PA|CO)$/, ''))}</span><span class="nm">${esc(c.name)}${c.deep_dive_ref ? '<em title="딥다이브 완료">검증</em>' : ''}${extra ? `<small>${esc(extra)}</small>` : ''}</span>${c.inactive ? '<span class="gone">상장 종료</span>' : `${spark(x?.s, 64, 22)}${chg(x?.w1)}`}</button>`;
}

const by = f => f.by && S.co[f.by] ? `<button type="button" class="by" data-co="${esc(f.by)}">${esc(S.co[f.by].name)}</button>` : `<span class="by">${esc(f.study || f.by)}</span>`;
const riseLi = f => `<li>${by(f)} ${esc(f.text)} ${src(f.url, f.source, f.date)}</li>`;
/** 여섯 질문 형식(2026년 11월 이후)의 기업 리서치 */
const study = d => `<section><h3>기업 리서치 <small>${esc(d.as_of)}${d.edition === 'LIMITED' ? ', 근거가 제한된 판' : ''}</small></h3><p class="thesis">${esc(d.thesis_oneline)}</p>${d.changed ? `<p class="so">지난 판과 달라진 점: ${esc(d.changed)}</p>` : ''}
  <dl class="six6">${Object.entries(SIX).map(([k, l]) => `<div><dt>${l}</dt><dd><b class="${sixDir(d.six[k].state)}">${esc(d.six[k].state)}</b>${d.six[k].why ? `<p>${esc(d.six[k].why)}</p>` : ''}</dd></div>`).join('')}</dl>
  ${d.crossroads ? `<p><b>갈림길</b> ${esc(d.crossroads)}</p>` : ''}</section>
  ${sec('판단을 바꿀 조건', d.checks.length ? `<ul class="checks">${d.checks.map(c => `<li><time>${day(c.date, 1)}</time><b>${esc(c.name)}</b><p>${esc(c.metric)}</p><p>${[c.up && `좋아지면 ${esc(c.up)}`, c.down && `나빠지면 ${esc(c.down)}`].filter(Boolean).join('<br>')}</p></li>`).join('')}</ul>` : '')}`;

export function openInd(id) {
  const i = S.ind[id]; if (!i) return; const w = S.week[id] || {};
  const E = S.pack.edges.filter(e => e.from === id || e.to === id);
  const edge = e => { const out = e.from === id, o = out ? e.to : e.from, n = S.ind[o] || S.theme[o] || S.co[o]; if (!n) return ''; return `<li><span class="rel">${out ? '→' : '←'} ${REL[e.type]?.[0] || '연결'}</span>${S.ind[o] ? indLink(o) : `<b>${esc(n.name)}</b>`}${edgeTag(e) ? ` <em class="new">${edgeTag(e)}</em>` : ''}<p>${esc(e.mechanism)}${e.lag ? ` <small>시차 ${esc(e.lag)}</small>` : ''}</p>${e.evidence?.length ? `<p class="ev">${e.evidence.map(v => `${esc(v.text)} ${src(v.url, v.source, v.date)}`).join('<br>')}</p>` : ''}</li>`; };
  const role = { REGIME_LEADER: '국면 주도', ANCHOR: '대장', HIGH_BETA: '고탄력' }, ord = { REGIME_LEADER: 0, ANCHOR: 1, HIGH_BETA: 2 };
  const cos = [...i.companies].filter(c => S.co[c.ticker]).sort((a, b) => (ord[a.role] ?? 5) - (ord[b.role] ?? 5) || !!S.co[a.ticker].inactive - !!S.co[b.ticker].inactive);
  show(`<header><p class="crumb">${esc(i.sector)}</p><h2>${esc(i.name)}</h2>
    <div class="state">${tier(i.tier)}<span>${BAL[i.balance]}</span><span>${CYC[i.cycle_stage] || ''}</span><span>${pulse(w.pulse)} ${PULSE[w.pulse] || '유지'}</span></div></header>
    ${w.headline ? `<section class="lead"><h3>${esc(w.headline)}</h3><p>${esc(w.summary)}</p><p class="so">${esc(w.so_what)}</p></section>` : ''}
    ${sec('움직인 숫자', (w.indicators || []).map(x => `<div class="ind-row"><span>${esc(x.name)}</span><b>${esc(x.value)}</b><small>${esc(x.prev)}</small>${src(x.url, '', x.as_of)}</div>`).join(''))}
    ${sec('근거', w.facts?.length ? `<ul class="facts">${w.facts.map(f => `<li>${f.new ? NEW + ' ' : ''}${esc(f.text)} ${src(f.url, f.source, f.date)}</li>`).join('')}</ul>` : '')}
    ${sec(`기업 리서치에서 올라온 사실 ${i.bottom_up?.length || ''}`, i.bottom_up?.length ? `<ul class="facts">${i.bottom_up.map(riseLi).join('')}</ul>` : '')}
    ${sec('다음 확인', w.next?.length ? `<ul class="next">${w.next.map(n => `<li><time>${day(n.date)}</time>${esc(n.what)}</li>`).join('')}</ul>` : '')}
    ${sec(`밸류체인 기업 ${cos.length}`, `<div class="corows">${cos.map(c => coRow(c.ticker, [role[c.role], c.chain_position].filter(Boolean).join(' · '))).join('')}</div>`)}
    ${sec(`연결된 힘 ${E.length}`, `<ul class="edges">${E.map(edge).join('')}</ul>`)}
    <section><h3>산업의 뼈대</h3><p class="mute">${esc(i.definition)}</p>
    ${more('수요는 무엇이 만드나', para(i.demand.drivers) + para(i.demand.secular_vs_cyclical))}
    ${more('공급은 따라올 수 있나', para(i.supply.structure) + para(i.supply.lead_time && `리드타임: ${i.supply.lead_time}`) + para(i.supply.barriers && `진입장벽: ${i.supply.barriers}`))}
    ${more('왜 이 온도인가', para(i.tier_rationale))}
    ${more('온도 이력', `<ul class="hist">${[...i.tier_history].reverse().map(h => `<li>${tier(h.tier)}<time>${esc(h.as_of)}</time><p>${esc(h.reason)}</p></li>`).join('')}</ul>`)}
    ${more('지켜볼 방아쇠', `<ul class="facts">${i.triggers_watchlist.map(t => `<li>${esc(typeof t === 'string' ? t : t.name || t.trigger || JSON.stringify(t))}</li>`).join('')}</ul>`)}
    ${more('기존 선행지표', i.leading_indicators.slice((w.indicators || []).length).map(x => `<div class="ind-row"><span>${esc(x.name)}</span><small>${esc(x.last_reading)}</small><small>${esc(x.as_of)}</small></div>`).join(''))}</section>`, 'i' + id);
}

export function bandBar(b, cur = '$') {
  const X = v => ((v - b.lo) / (b.hi - b.lo) * 100).toFixed(1), n = v => cur + v.toLocaleString('en', { maximumFractionDigits: 0 });
  return `<div class="band${b.old ? ' old' : ''}" role="img" aria-label="현재가 ${n(b.p)}, ${ZONE[b.zone] || '밴드 사이'}">${b.L.map(l => { const a = l.lo ?? b.lo, z = l.hi ?? b.hi; return `<i data-z="${l.tier}" style="left:${X(Math.max(a, b.lo))}%;width:${Math.max(0, X(Math.min(z, b.hi)) - X(Math.max(a, b.lo)))}%" title="${ZONE[l.tier]} ${l.lo ? n(l.lo) : ''}~${l.hi ? n(l.hi) : ''}"></i>`; }).join('')}<b style="left:${X(b.p)}%"></b></div>`;
}

export function openCo(t) {
  const c = S.co[t]; if (!c) return; const x = q(t), f = fund(t), d = c.deep_dive_ref, b = band(c), ev = S.filings?.events?.[t];
  const s = [...(S.edition?.radar || []), ...(S.edition?.risks || [])].find(r => r.ticker === t), row = (k, o) => o ? `<div class="ind-row"><span>${k}</span><b>${money(o.v)}</b><small>전년 대비 ${pct(o.yoy)}${o.qoq != null ? `, 전분기 대비 ${pct(o.qoq)}` : ''}</small><small>${day(o.end, 1)} 기준</small></div>` : '';
  const tv = k => esc(typeof k === 'string' ? k : k.kpi || k.name || k.metric ? [k.kpi || k.name || k.metric, k.threshold || k.tripwire || k.trigger || k.red].filter(Boolean).join(' · ') : Object.values(k).filter(v => typeof v === 'string').join(' · '));
  show(`<header><p class="crumb">${esc(t)}</p><h2>${esc(c.name)}</h2>${c.role_ko ? `<p class="mute">${esc(c.role_ko)}</p>` : ''}
    <div class="chips">${c.industries.map(i => indLink(i)).join('')}</div></header>
    ${c.inactive ? `<section class="lead"><h3>상장이 종료된 회사</h3><p>${esc(c.inactive)}</p></section>` : ''}
    ${x ? `<section class="quote"><div><b class="big">${price(x)}</b><small>${day(x.d)} 종가</small></div>${spark(x.s, 420, 110, 'wide')}<dl>${[['1주', x.w1], ['1달', x.m1], ['3달', x.m3], ['올해', x.ytd], ['1년 고점 대비', x.hi]].map(([k, v]) => `<div><dt>${k}</dt><dd>${chg(v)}</dd></div>`).join('')}</dl></section>` : ''}
    ${s ? `<section class="lead"><p class="kind" data-k="${s.kind}">${KIND[s.kind]}</p><h3>${esc(s.headline)}</h3><p>${esc(s.detail)}</p><p class="so">${esc(s.why_now)}</p><p class="counter"><b>이 논리가 틀렸다면</b> ${esc(s.counter)}</p>${src(s.url, s.source, s.date)}</section>` : c.note ? `<section class="lead"><p>${esc(c.note.text)}</p>${src(c.note.url, '', c.note.as_of)}</section>` : ''}
    ${d?.six ? study(d) : ''}
    ${f ? sec('공시로 본 숫자', row('확정 수주잔고', f.rpo) + row('분기 매출', f.rev) + (url(f.src) ? `<a class="src" href="${url(f.src)}" target="_blank" rel="noopener">SEC 10-Q 원문 목록</a>` : '')) : ''}
    ${ev ? sec('최근 8-K', `<ul class="next">${ev.map(e => `<li><time>${day(e.d)}</time><a class="src" href="${url(e.url)}" target="_blank" rel="noopener">${esc(e.items.join(', '))}</a></li>`).join('')}</ul>`) : ''}
    ${d && !d.six ? `<section><h3>딥다이브 <small>${esc(d.as_of)}</small></h3><p>${esc(d.thesis_oneline)}</p>
      ${b ? `${bandBar(b, x.cur === 'USD' ? '$' : '')}<p class="mute">현재가는 당시 밴드로 <b>${ZONE[b.zone] || '밴드 사이'}</b> 구간${b.move != null ? `, 딥다이브 시점보다 ${pct(b.move)}` : ''}${b.old ? '. 1년이 지난 밴드라 다시 계산해야 합니다' : ''}</p>` : ''}
      <p class="mute">당시 판단: ${esc(typeof d.stance_zone === 'string' ? d.stance_zone : JSON.stringify(d.stance_zone))}</p>
      ${more('해자', para(d.moat_verdict))}${more('경영진과 자본배분', para(d.mgmt_verdict))}${more('깨지면 다시 봐야 할 KPI', d.kpi_tripwires?.length ? `<ul class="facts">${d.kpi_tripwires.map(k => `<li>${tv(k)}</li>`).join('')}</ul>` : '')}</section>` : ''}
    ${c.dd_history?.length ? `<section>${more('지난 판의 결론', c.dd_history.map(h => `<p>${esc(h.as_of)} ${esc(h.thesis)}</p>`).reverse().join(''))}</section>` : ''}`, 'c' + t);
}
