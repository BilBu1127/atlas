import { S, $, $$, esc, tier, pulse, chg, q, CHAINS, STAGES, REL, tierColor, css, indLink } from './core.js';
let at = 'POWER';
const where = {}; CHAINS.forEach(c => c.cells.forEach((l, n) => l.forEach(i => where[i] = [c, n])));

export function mount(view, arg) {
  if (arg && where[arg]) at = where[arg][0].id; else if (CHAINS.some(c => c.id === arg)) at = arg;
  view.innerHTML = `<section class="band flow"><div class="head"><h1>흐름</h1><p>돈과 물건이 상류에서 최종 수요까지 어떻게 흘러가는지, 이번 주 어느 구간이 막혔는지 봅니다.</p></div>
    <div class="rivers scroll" role="tablist" aria-label="밸류체인">${CHAINS.map(c => { const L = c.cells.flat(), u = L.filter(i => S.week[i]?.pulse === 'UP').length, d = L.filter(i => S.week[i]?.pulse === 'DOWN').length; return `<button type="button" role="tab" data-ch="${c.id}"><b>${c.name}</b><span class="beads">${c.cells.map(x => `<i>${x.map(i => `<em data-tier="${S.ind[i].tier}"></em>`).join('')}</i>`).join('')}</span><small>개선 ${u}, 악화 ${d}</small></button>`; }).join('')}</div>
    <div class="course" id="course"></div><div class="ports" id="ports"></div></section>`;
  const co = $('#course', view), ports = $('#ports', view); let hot = null, ro;
  function draw() {
    const c = CHAINS.find(x => x.id === at), ids = new Set(c.cells.flat()); $$('[data-ch]', view).forEach(b => b.setAttribute('aria-selected', b.dataset.ch === at));
    const th = S.pack.themes.filter(t => t.linked_industries.some(i => ids.has(i)));
    co.innerHTML = `<svg aria-hidden="true"></svg><div class="cols" style="--n:${c.cells.filter(L => L.length).length}">${c.cells.map((L, n) => !L.length ? '' : `<div class="col"><p>${STAGES[n]}</p>${L.map(id => { const i = S.ind[id], w = S.week[id] || {}, m = S.market?.industries[id]; const cs = i.companies.filter(x => q(x.ticker)).sort((a, b) => (Math.abs(q(b.ticker).w1) || 0) - (Math.abs(q(a.ticker).w1) || 0)).slice(0, 3);
      return `<article class="node" data-ind="${id}" data-tier="${i.tier}" tabindex="0" role="button"><h3>${pulse(w.pulse)}${esc(i.short)}${tier(i.tier)}</h3><p>${esc(w.headline)}</p><div class="mini">${cs.map(x => `<button type="button" data-co="${esc(x.ticker)}">${esc(x.ticker.replace(/\.\w+$/, ''))} ${chg(q(x.ticker).w1)}</button>`).join('')}</div></article>`; }).join('') || '<p class="mute none">이 흐름의 최종 수요는 다른 체인으로 이어집니다.</p>'}</div>`).join('')}</div>`;
    const X = S.pack.edges.filter(e => S.ind[e.from] && S.ind[e.to]), inn = X.filter(e => !ids.has(e.from) && ids.has(e.to)), out = X.filter(e => ids.has(e.from) && !ids.has(e.to));
    const li = (e, o, h) => `<li>${indLink(e.from)}<i aria-hidden="true">→</i>${indLink(e.to)}<p>${esc(e.mechanism)}</p></li>`;
    ports.innerHTML = `<section><h2>밖에서 밀어주는 힘</h2>${th.length ? `<div class="chips">${th.map(t => `<span class="chip still">${esc(t.name)}</span>`).join('')}</div>` : ''}<ul>${inn.map(e => li(e)).join('') || '<li><p>다른 체인에서 들어오는 연결이 없습니다.</p></li>'}</ul></section><section><h2>다른 체인으로 번지는 곳</h2><ul>${out.map(e => li(e)).join('') || '<li><p>다른 체인으로 나가는 연결이 없습니다.</p></li>'}</ul></section>`;
    $$('.node', co).forEach(n => { n.onpointerenter = () => { hot = n.dataset.ind; lines(); }; n.onpointerleave = () => { hot = null; lines(); }; n.onkeydown = e => { if (e.key === 'Enter' && e.target === n) n.click(); }; });
    lines();
  }
  function lines() {
    const svg = $('svg', co), B = co.getBoundingClientRect(); if (innerWidth <= 900) { svg.innerHTML = ''; return; }
    svg.setAttribute('viewBox', `0 0 ${B.width} ${B.height}`);
    const box = Object.fromEntries($$('.node', co).map(n => { const r = n.getBoundingClientRect(); return [n.dataset.ind, { l: r.left - B.left, r: r.right - B.left, y: r.top - B.top + r.height / 2, h: r.height }]; }));
    const L = S.pack.edges.filter(e => box[e.from] && box[e.to]), used = {}, slot = (id, s) => { const k = id + s; used[k] = (used[k] ?? -1) + 1; const n = L.filter(e => (s === 'r' ? e.from : e.to) === id).length; return n < 2 ? 0 : (used[k] - (n - 1) / 2) * Math.min(18, box[id].h * .7 / n); };
    const mark = hot && L.filter(e => e.from === hot || e.to === hot), g = [];
    svg.innerHTML = '<defs></defs>' + L.map((e, n) => {
      const a = box[e.from], b = box[e.to], w = { H: 15, M: 9, L: 5 }[e.strength] || 8, on = !mark || mark.includes(e); let d, y1 = a.y + slot(e.from, 'r'), y2 = b.y + slot(e.to, 'l');
      if (a.r <= b.l) { const m = (b.l - a.r) * .5; d = `M${a.r} ${y1}C${a.r + m} ${y1} ${b.l - m} ${y2} ${b.l} ${y2}`; }
      else if (a.l >= b.r) { const m = (a.l - b.r) * .5; d = `M${a.l} ${y1}C${a.l - m} ${y1} ${b.r + m} ${y2} ${b.r} ${y2}`; }
      else { const k = 34; d = `M${a.r} ${y1}C${a.r + k} ${y1} ${b.r + k} ${y2} ${b.r} ${y2}`; }
      const c1 = tierColor(S.ind[e.from].tier), c2 = tierColor(S.ind[e.to].tier), x1 = a.r <= b.l ? a.r : a.l >= b.r ? a.l : a.r, x2 = a.r <= b.l ? b.l : a.l >= b.r ? b.r : b.r + 1;
      g.push(`<linearGradient id="g${n}" gradientUnits="userSpaceOnUse" x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}"><stop stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`);
      return `<g class="${on ? '' : 'dim'}"><path d="${d}" stroke="url(#g${n})" stroke-width="${w}" class="bed"/><path d="${d}" stroke="url(#g${n})" class="run" style="animation-duration:${(5.4 - w * .18).toFixed(1)}s"/></g>`;
    }).join(''); $('defs', svg).innerHTML = g.join('');
  }
  $$('[data-ch]', view).forEach(b => b.onclick = () => { at = b.dataset.ch; history.replaceState(0, '', `#/flow/${at}`); draw(); });
  draw(); ro = new ResizeObserver(lines); ro.observe(co); addEventListener('atlas-theme', lines); document.fonts?.ready.then(lines);
  return () => { ro.disconnect(); removeEventListener('atlas-theme', lines); };
}
