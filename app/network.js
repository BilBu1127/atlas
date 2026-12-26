import { S, $, $$, esc, tier, pulse, chg, q, palette, css, tierColor, CHAINS, REL, TIER, BAL, EDGE, edgeTag, day } from './core.js';
import { Terrain, layout } from './terrain.js';
import { openInd, coRow, closeDrawer } from './drawer.js';

export function mount(view, arg) {
  view.innerHTML = `<section class="net" id="net"><canvas aria-hidden="true"></canvas><div class="peaks"></div>
    <div class="npanel" id="np"></div>
    <div class="zoom"><button type="button" id="zi" aria-label="확대">+</button><button type="button" id="zo" aria-label="축소">−</button><button type="button" id="zh">전체</button></div></section>`;
  const net = $('#net', view), np = $('#np', view), I = S.pack.industries, pos = layout(I, S.pack.edges, CHAINS);
  let sel = null, theme = null, hop = false, play = 0;
  const wide = () => innerWidth > 900;
  const T = new Terrain($('canvas', net), $('.peaks', net), { interactive: true, surface: net, fit: wide() ? 1.45 : .8, cam: { dist: wide() ? 3.35 : 3.5, pitch: .86, yaw: -.12 }, offset: () => wide() ? [.24, -.03] : [0, .24], pick: id => pick(id), hover: id => { if (!sel && !theme) arcs(id ? near(id) : null); },
    avoid: () => { const a = net.getBoundingClientRect(); return [...[np, $('.zoom', net)].map(e => { const b = e.getBoundingClientRect(); return [b.left - a.left, b.top - a.top, b.right - a.left, b.bottom - a.top]; }), [0, 0, 9999, 62]]; } });
  if (T.failed) { net.classList.add('nogl'); }
  const ie = S.pack.edges.filter(e => S.ind[e.from] && S.ind[e.to]);
  const near = id => ie.filter(e => e.from === id || e.to === id);
  const col = e => e.type === 'INVERSE' || e.type === 'SUBSTITUTES' || e.type === 'CAPACITY_COMPETES' ? css('--cold') : tierColor(S.ind[e.from]?.tier || 'HEAT');
  const W = { H: 3.2, M: 2.2, L: 1.4 };
  function arcs(E, far = []) { T.setArcs(E ? [...E.map(e => ({ from: e.from, to: e.to, color: col(e), w: W[e.strength] || 2, a: .95 })), ...far.map(e => ({ from: e.from, to: e.to, color: css('--mute'), w: 1.2, a: .5 }))] : ie.filter(e => e.strength === 'H' || edgeTag(e)).map(e => ({ from: e.from, to: e.to, color: col(e), w: edgeTag(e) ? 3 : 1.3, a: edgeTag(e) ? 1 : .42 }))); }

  function pick(id) {
    clearInterval(play); play = 0;
    if (!id) { if (sel || theme) { sel = theme = null; T.select(null); T.near = null; T.home(); arcs(null); home(); history.replaceState(0, '', '#/network'); } return; }
    sel = id; theme = null; const E = near(id), N = new Set(E.flatMap(e => [e.from, e.to])); N.add(id);
    const F = hop ? ie.filter(e => (N.has(e.from) || N.has(e.to)) && !E.includes(e)) : [];
    F.forEach(e => { N.add(e.from); N.add(e.to); });
    arcs(E, F); T.select(id, N); T.fly(id, hop ? 2.9 : 2.35); one(id, E); history.replaceState(0, '', `#/network/${id}`);
  }
  function pickTheme(t) {
    sel = null; theme = t; const x = S.theme[t], L = x.linked_industries.filter(i => S.ind[i]), c = L.map(i => pos[i]), m = [c.reduce((a, p) => a + p[0], 0) / c.length, .5, c.reduce((a, p) => a + p[1], 0) / c.length];
    T.setArcs(L.map(i => ({ from: m, to: i, color: css('--warm'), w: 2.6, a: 1 }))); T.select(null, new Set(L)); T.sel = '\0'; T.home(); Object.assign(T.goal, { x: m[0] * .75, z: m[2] * .6 });
    np.innerHTML = `<button type="button" class="ghost" id="nb">전체 지도</button><h2>${esc(x.name)}</h2><p>${esc(x.demand_thesis)}</p><h3>이 힘이 닿는 산업 ${L.length}</h3><div class="corows">${L.map(i => irow(i)).join('')}</div>`; $('#nb', np).onclick = () => pick(null); bindRows();
  }
  const irow = (i, note = '') => `<button type="button" class="nrow" data-go="${i}">${pulse(S.week[i]?.pulse)}<span><b>${esc(S.ind[i].short)}</b>${note ? `<small>${esc(note)}</small>` : `<small>${esc(S.week[i]?.headline)}</small>`}</span>${tier(S.ind[i].tier)}</button>`;
  const bindRows = () => $$('[data-go]', np).forEach(b => b.onclick = () => pick(b.dataset.go));
  function home() {
    const turn = ie.filter(edgeTag);
    const deg = I.map(i => [near(i.id).length, i.id]).sort((a, b) => b[0] - a[0]).slice(0, 5);
    np.innerHTML = `<h1>관계망</h1><p>산업 ${I.length}개를 실제 공급·수요 관계 ${ie.length}개로 이었습니다. 봉우리를 누르면 힘이 어디서 와서 어디로 가는지 보입니다. 굵은 선은 이번 판에 바뀐 연결입니다.</p>
      <h3>이번 판에 바뀐 연결</h3>${turn.length ? `<div class="corows">${turn.map(e => `<button type="button" class="nrow" data-go="${e.to}"><i></i><span><b>${esc(S.ind[e.from].short)} → ${esc(S.ind[e.to].short)}</b><small>${esc(e.mechanism)}</small></span><em class="new">${edgeTag(e)}</em></button>`).join('')}</div>` : '<p>바뀐 연결이 없습니다.</p>'}
      <p>연결 ${ie.length}개 가운데 ${ie.filter(e => e.evidence?.length).length}개에 최근 근거가 붙어 있습니다. 나머지는 산업 구조로 이은 것입니다.</p>
      <h3>돈의 방향을 정하는 테마</h3><div class="chips">${S.pack.themes.map(t => `<button type="button" class="chip" data-th="${t.id}">${esc(t.name)}</button>`).join('')}</div>
      <h3>가장 많이 얽힌 산업</h3><div class="corows">${deg.map(([n, i]) => irow(i, `연결 ${n}개`)).join('')}</div>
      <p class="hint">${matchMedia('(pointer:coarse)').matches ? '한 손가락으로 끌면 회전, 두 손가락으로 벌리면 확대' : '끌면 회전, Shift를 누르고 끌면 이동, 휠은 확대'}</p>`;
    $$('[data-th]', np).forEach(b => b.onclick = () => pickTheme(b.dataset.th)); bindRows();
  }
  function one(id, E) {
    const i = S.ind[id], w = S.week[id] || {}, side = (h, L, k) => L.length ? `<h3>${h} ${L.length}</h3><div class="corows">${L.map(e => irow(e[k], `${edgeTag(e) ? edgeTag(e) + ', ' : ''}${REL[e.type]?.[0] || '연결'}: ${e.mechanism}${e.confirmed ? ` (${day(e.confirmed)} 근거)` : ''}`)).join('')}</div>` : '';
    np.innerHTML = `<button type="button" class="ghost" id="nb">전체 지도</button><h2>${esc(i.name)}</h2><p class="state">${tier(i.tier)}<span>${BAL[i.balance]}</span></p><p><b>${esc(w.headline)}</b></p><p>${esc(w.so_what)}</p>
      <div class="acts"><button type="button" class="solid" id="nd">근거와 기업 보기</button><button type="button" class="ghost" id="nh" aria-pressed="${hop}">2단계까지</button><button type="button" class="ghost" id="npplay">전파 재생</button></div>
      ${side('이 산업을 움직이는 힘', E.filter(e => e.to === id), 'from')}${side('이 산업이 움직이는 곳', E.filter(e => e.from === id), 'to')}
      <h3>주요 기업</h3><div class="corows">${i.companies.filter(c => S.co[c.ticker] && !S.co[c.ticker].inactive).slice(0, 8).map(c => coRow(c.ticker, c.chain_position)).join('')}</div>`;
    np.scrollTop = 0; $('#nb', np).onclick = () => pick(null); $('#nd', np).onclick = () => openInd(id); $('#nh', np).onclick = () => { hop = !hop; pick(id); }; bindRows();
    $('#npplay', np).onclick = () => {      // 충격이 한 단계씩 번지는 순서를 보여준다
      clearInterval(play); let ring = [id], seen = new Set([id]), all = [], n = 0; T.home(); T.setArcs([]); T.select(id, new Set(seen));
      const step = () => { const E = ie.filter(e => ring.includes(e.from) && !seen.has(e.to)); if (!E.length || n++ > 2) { clearInterval(play); play = 0; return; } all.push(...E); ring = [...new Set(E.map(e => e.to))]; ring.forEach(r => seen.add(r)); arcs(all); T.select(id, new Set(seen)); };
      step(); play = setInterval(step, 1700);
    };
  }
  if (!T.failed) { T.data(I, pos); T.colors(palette()); }
  arcs(null); home(); if (arg && S.ind[arg]) pick(arg);
  $('#zi', view).onclick = () => T.zoom(.8); $('#zo', view).onclick = () => T.zoom(1.25); $('#zh', view).onclick = () => { sel || theme ? pick(null) : T.home(); };
  const th = () => { T.colors(palette()); sel ? pick(sel) : theme ? pickTheme(theme) : arcs(null); }; addEventListener('atlas-theme', th);
  mount.pick = pick;
  return () => { clearInterval(play); removeEventListener('atlas-theme', th); T.destroy(); };
}
export const update = a => mount.pick?.(S.ind[a] ? a : null);
