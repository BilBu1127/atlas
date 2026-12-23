import { S, $, $$, load, esc, tier, pulse, q, chg, price } from './core.js';
import { openInd, openCo, closeDrawer } from './drawer.js';
import * as brief from './brief.js';
import * as console_ from './console.js';
import * as network from './network.js';
import * as flow from './flow.js';

const V = { brief, console: console_, network, flow }, view = $('#view');
let cur, leave;

async function route() {
  const [, v = 'brief', arg] = location.hash.split('/'), key = V[v] ? v : 'brief';
  const a = arg ? decodeURIComponent(arg) : null;
  if (cur === key && V[key].update) { V[key].update(a); return; }
  leave?.(); closeDrawer(true); cur = key; document.body.dataset.view = key;
  $$('#bar nav a').forEach(n => n.getAttribute('href') === `#/${key}` ? n.setAttribute('aria-current', 'page') : n.removeAttribute('aria-current'));
  document.title = { brief: 'ATLAS 주간 브리프', console: 'ATLAS 콘솔', network: 'ATLAS 관계망', flow: 'ATLAS 흐름' }[key];
  view.replaceChildren(); scrollTo(0, 0); leave = V[key].mount(view, a);
}

// 어디서든 data-ind / data-co 를 누르면 상세가 열린다
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ind],[data-co]'); if (!b || e.target.closest('a')) return;
  if (b.dataset.co) openCo(b.dataset.co); else openInd(b.dataset.ind);
});

// 검색
const dlg = $('#palette'), inp = $('#q'), hits = $('#hits'); let at = 0;
const ask = () => { if (!dlg.open) { dlg.showModal(); inp.value = ''; find(); } };
function find() {
  const t = inp.value.trim().toLowerCase(), m = (...a) => a.some(x => String(x || '').toLowerCase().includes(t));
  const sc = (...a) => Math.min(...a.map(x => { const s = String(x || '').toLowerCase(); return s === t ? 0 : s.startsWith(t) ? 1 : s.includes(t) ? 2 : 9; }));
  const I = S.pack.industries.filter(i => t ? m(i.name, i.id, i.short) : i.now?.pulse === 'UP' && i.tier === 'HEAT').slice(0, t ? 6 : 5);
  const C = S.pack.company_nodes.filter(c => t && m(c.ticker, c.name)).sort((a, b) => sc(a.ticker, a.name) - sc(b.ticker, b.name)).slice(0, 9);
  hits.innerHTML = I.map(i => `<button type="button" role="option" data-ind="${i.id}">${pulse(i.now?.pulse)}<b>${esc(i.name)}</b>${tier(i.tier)}</button>`).join('')
    + C.map(c => `<button type="button" role="option" data-co="${esc(c.ticker)}"><span class="tk">${esc(c.ticker)}</span><b>${esc(c.name)}</b><span class="num">${price(q(c.ticker))}</span>${chg(q(c.ticker)?.w1)}</button>`).join('') || '<p>찾는 이름이 지도에 없습니다. 티커나 한글 산업명으로 다시 찾아보세요.</p>';
  at = 0; mark();
}
const mark = () => $$('button', hits).forEach((b, i) => b.setAttribute('aria-selected', i === at));
inp.oninput = find;
inp.onkeydown = e => { const b = $$('button', hits); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length; mark(); b[at]?.scrollIntoView({ block: 'nearest' }); } if (e.key === 'Enter') { e.preventDefault(); b[at]?.click(); } };
hits.addEventListener('click', e => { if (e.target.closest('button')) dlg.close(); });
dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
$('#find').onclick = ask;
addEventListener('keydown', e => { if ((e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); ask(); } if (e.key === 'Escape' && !dlg.open) closeDrawer(); });

// 밝기
const root = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)');
$('#theme').onclick = () => { const n = (root.dataset.theme || (dark.matches ? 'dark' : 'light')) === 'dark' ? 'light' : 'dark'; root.dataset.theme = n; try { localStorage.setItem('atlas-theme', n); } catch {} dispatchEvent(new Event('atlas-theme')); };
dark.addEventListener('change', () => dispatchEvent(new Event('atlas-theme')));

// 홈 화면 앱은 며칠씩 켜져 있다. 오래된 채로 다시 열면 새 데이터를 받는다
const born = Date.now();
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - born > 6 * 36e5) location.reload(); });

try { await load(); addEventListener('hashchange', route); await route(); }
catch (e) { console.error(e); view.innerHTML = '<div class="boot"><p>지도 데이터를 읽지 못했습니다. 연결을 확인하고 다시 열어 주세요.</p><button type="button" onclick="location.reload()">다시 열기</button></div>'; }
