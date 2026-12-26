// 데이터 적재 · 공용 표기
export const TIER = { HEAT: '과열', WARM: '온기', NEUTRAL: '중립', COLD: '냉각', FROZEN: '동결' };
export const BAL = { SHORTAGE: '공급부족', BALANCED: '균형', GLUT: '공급과잉' };
export const CYC = { TROUGH: '바닥권', RECOVERY: '회복 초입', EXPANSION: '확장', PEAK: '피크권', DOWNTURN: '하강' };
export const PULSE = { UP: '개선', FLAT: '유지', DOWN: '악화' };
export const KIND = { BACKLOG: '주문잔고', BOTTLENECK: '병목', GROWTH: '고성장', TECH: '기술 우위', CAPACITY: '대형 계약', PRICING: '가격 인상', GUIDANCE: '전망 변화', RISK: '경고' };
export const NEW = '<em class="new">새로</em>';
export const EDGE = { ADD: '새 연결', UP: '더 강해짐', DOWN: '약해짐' };
/** 이번 판에서 바뀐 연결이면 그 이름표 */
export const edgeTag = e => e.changed?.week === S.pack.meta.week ? EDGE[e.changed.action] : '';
export const REL = { SUPPLIES_TO: ['공급', '원료·부품을 대준다'], CUSTOMER_OF: ['고객', '물건을 사간다'], SUBSTITUTES: ['대체', '수요를 뺏는다'], CAPACITY_COMPETES: ['생산능력 경쟁', '같은 자원을 두고 다툰다'], THEME_DRIVES: ['수요 견인', '수요를 만든다'], INVERSE: ['역방향', '반대로 움직인다'], DEMAND_COMOVES: ['수요 동행', '같은 수요를 따라 움직인다'] };
export const TIERS = ['HEAT', 'WARM', 'NEUTRAL', 'COLD', 'FROZEN'];
export const STAGES = ['상류', '중류', '하류', '최종 수요'];
export const CHAINS = [
  { id: 'POWER', name: '전력·데이터센터', cells: [['IND-03', 'UTL-02', 'UTL-03', 'ENE-05'], ['UTL-01', 'IND-05', 'UTL-04'], ['RLE-02', 'COM-01'], []] },
  { id: 'SEMI', name: '반도체·디지털', cells: [['ITC-04', 'ITC-03'], ['ITC-02', 'ITC-05', 'ITC-01'], ['ITC-06'], ['ITC-07', 'COM-03']] },
  { id: 'ENERGY', name: '에너지·운송', cells: [['ENE-01'], ['ENE-02', 'ENE-04', 'ENE-03'], ['IND-07', 'IND-08', 'IND-06'], ['DIS-03']] },
  { id: 'MAT', name: '원자재·산업재', cells: [['MAT-02', 'MAT-01', 'MAT-03', 'MAT-06'], ['IND-04', 'MAT-04', 'MAT-05'], ['IND-01', 'IND-02', 'IND-09'], ['DIS-01', 'RLE-03']] },
  { id: 'CONS', name: '소비재·유통', cells: [['STP-01', 'STP-02', 'STP-03'], ['STP-04', 'DIS-04'], ['DIS-02', 'DIS-05'], ['COM-02', 'COM-04']] },
  { id: 'HLT', name: '헬스케어', cells: [['HLT-04'], ['HLT-02', 'HLT-01'], ['HLT-03'], ['HLT-05']] },
  { id: 'FIN', name: '금융·부동산', cells: [['FIN-01'], ['FIN-02', 'FIN-03'], ['ITC-08'], ['RLE-01']] },
];
const SHORT = { 'ENE-01': '석유·가스 상류', 'ENE-02': '미드스트림', 'ENE-03': '정유·석화', 'ENE-04': 'LNG', 'MAT-02': '광업·전략광물', 'MAT-03': '화학', 'MAT-06': '리튬·배터리소재', 'IND-04': '기계·자동화', 'IND-05': '건설·엔지니어링', 'IND-06': '육상물류', 'IND-08': '항공운송', 'IND-09': '산업유통', 'UTL-01': '전력 유틸리티', 'UTL-02': '원자력', 'UTL-03': '신재생', 'ITC-01': '반도체 설계', 'ITC-02': '반도체 제조', 'ITC-04': '반도체 소재', 'ITC-05': '메모리', 'ITC-06': 'IT 하드웨어', 'ITC-08': '결제·핀테크', 'COM-01': '통신', 'COM-02': '미디어', 'COM-03': '인터넷 플랫폼', 'HLT-04': '진단·생명과학', 'HLT-05': '헬스케어 서비스', 'FIN-02': '자산운용·증권', 'RLE-01': '상업·주거 리츠', 'RLE-02': '데이터센터', 'RLE-03': '주택건설', 'DIS-01': '자동차', 'DIS-02': '럭셔리·브랜드', 'DIS-03': '여행·호텔', 'DIS-04': '이커머스·소매', 'DIS-05': '가전·주택개조' };

export const S = {};   // pack, market, filings, edition, editions, ind, co, theme
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const url = u => /^https?:\/\//.test(u || '') ? esc(u) : '';
export const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const dirOf = v => v == null ? 'na' : v > 0 ? 'up' : v < 0 ? 'down' : 'flat';
export const pct = (v, d = 1) => v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('en', { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : d, minimumFractionDigits: Math.abs(v) >= 100 ? 0 : d })}%`;
export const chg = (v, u) => `<span class="chg ${dirOf(v)}">${u === 'bp' ? (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}bp`) : pct(v)}</span>`;
export const CUR = { USD: '$', KRW: '₩', JPY: '¥', TWD: 'NT$', HKD: 'HK$', EUR: '€', CNY: '¥', DKK: 'kr ', ILS: '₪', CAD: 'C$' };
export const price = q => q ? `${CUR[q.cur] ?? ''}${q.p.toLocaleString('en', { maximumFractionDigits: q.p > 2000 ? 0 : 2, minimumFractionDigits: q.p > 2000 ? 0 : 2 })}` : '–';
export const money = v => v == null ? '–' : v >= 1e9 ? `$${(v / 1e9).toLocaleString('en', { maximumFractionDigits: v >= 1e11 ? 0 : 1 })}B` : `$${Math.round(v / 1e6).toLocaleString('en')}M`;
export const day = (s, y) => { const [a, b, c] = String(s || '').slice(0, 10).split('-'); return !b ? esc(s) : `${y ? a + '년 ' : ''}${+b}월${c ? ` ${+c}일` : ''}`; };
export const pulse = p => `<i class="pulse" data-p="${p || 'FLAT'}" role="img" aria-label="${PULSE[p] || '유지'}">${{ UP: '▲', DOWN: '▼' }[p] || '–'}</i>`;
export const tier = t => `<span class="tier" data-tier="${t}">${TIER[t]}</span>`;
export const indLink = (id, cls = 'chip') => { const i = S.ind[id]; return i ? `<button type="button" class="${cls}" data-ind="${id}" data-tier="${i.tier}">${esc(i.short)}</button>` : ''; };
export const src = (u, name, d) => url(u) ? `<a class="src" href="${url(u)}" target="_blank" rel="noopener">${esc(name || host(u))}${d ? ` · ${day(d)}` : ''}</a>` : !u && name ? `<span class="src">${esc(name)}${d ? ` · ${day(d)}` : ''}</span>` : '';
export const q = t => S.market?.quotes?.[t];
export const fund = t => S.filings?.fundamentals?.[t];
export const name = t => S.co[t]?.name || t;

/** 1년 주봉 스파크라인. s는 0–99 정규화 값 */
export function spark(s, w = 96, h = 28, cls = '') {
  if (!s || s.length < 3) return '';
  const X = i => (i / (s.length - 1) * (w - 6) + 2).toFixed(1), Y = v => (h - 4 - v / 99 * (h - 8)).toFixed(1), d = s.map((v, i) => `${i ? 'L' : 'M'}${X(i)} ${Y(v)}`).join('');
  return `<svg class="spark ${cls}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="최근 1년 주가 흐름"><path class="a" d="${d}L${X(s.length - 1)} ${h}L2 ${h}Z"/><path class="l" d="${d}"/><circle cx="${X(s.length - 1)}" cy="${Y(s.at(-1))}" r="2.6"/></svg>`;
}

/** 옛 딥다이브 당시 밴드와 현재가를 기계적으로 대조한다. 새 판단이 아니다. */
export function band(c) {
  const d = c.deep_dive_ref, st = d?.atlas_stance, p = q(c.ticker), L = (st?.ladder || []).filter(l => l.lo != null || l.hi != null);
  if (!L.length || !p || (st.price_asof && !st.ref_price)) return null;
  const jump = st.ref_price ? p.p / st.ref_price : 1;
  if (jump > 4 || jump < .25) return null;                       // 액면분할·통화 불일치 의심
  const cuts = L.flatMap(l => [l.lo, l.hi]).filter(v => v > 0).sort((a, b) => a - b); if (cuts.length < 2) return null;
  const hit = L.find(l => (l.lo == null || p.p >= l.lo) && (l.hi == null || p.p < l.hi));
  const zone = hit?.tier || (p.p < cuts[0] ? 'AGGRESSIVE' : p.p > cuts.at(-1) ? 'AVOID' : null);
  const old = (Date.now() - new Date(d.as_of)) / 864e5 > 365;
  return { zone, L, lo: Math.min(cuts[0], p.p) * .94, hi: Math.max(cuts.at(-1), p.p) * 1.06, p: p.p, old, move: st.ref_price ? (jump - 1) * 100 : null };
}
/** 기업 리서치의 여섯 질문. good/bad는 색이 아니라 기호로 구분한다 */
export const SIX = { moat: '해자', industry: '전방 산업', demand: '수요 연결', wallet: '돈 유입', margin: '마진 위치', pricing: '가격 전가' };
const GOOD = ['원문 확인', '숫자로 확인', '성장', '회복', '매출 확인', '주문 확인', '상승', '상위', '전가됨'], BAD = ['없음', '둔화', '끊김', '하락', '하위', '안 됨'];
export const sixDir = s => GOOD.includes(s) ? 'up' : BAD.includes(s) ? 'down' : 'flat';
export const sixTag = (six, k) => `<span class="six ${sixDir(six[k]?.state)}"><small>${SIX[k]}</small>${esc(six[k]?.state || '미확인')}</span>`;
/** 완료된 기업 리서치, 최신순 */
export const studies = () => S.pack.company_nodes.filter(c => c.deep_dive_ref?.six).sort((a, b) => a.deep_dive_ref.as_of < b.deep_dive_ref.as_of ? 1 : -1);
export const ZONE = { AGGRESSIVE: '적극 관심', ATTRACTIVE: '관심', WATCH: '관찰', AVOID: '회피·축소', UNKNOWN: '밴드 없음' };

const get = async (p, must) => { try { const r = await fetch(p, { cache: 'no-cache' }); if (!r.ok) throw Error(r.status); return await r.json(); } catch (e) { if (must) throw e; return null; } };
export async function load() {
  const [pack, market, filings, idx] = await Promise.all([get('data/ATLAS_PACK.json', 1), get('data/market.json'), get('data/filings.json'), get('data/weekly/index.json')]);
  Object.assign(S, { pack, market, filings, editions: idx?.editions || [] });
  pack.industries.forEach(i => i.short = SHORT[i.id] || i.name);
  S.ind = Object.fromEntries(pack.industries.map(i => [i.id, i])); S.co = Object.fromEntries(pack.company_nodes.map(c => [c.ticker, c])); S.theme = Object.fromEntries(pack.themes.map(t => [t.id, t]));
  await edition(S.editions[0]?.week);
}
export async function edition(week) { S.edition = week ? await get(`data/weekly/${week}.json`) : null; S.week = Object.fromEntries((S.edition?.industries || []).map(i => [i.id, i])); return S.edition; }
export const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
export const palette = () => ({ land: css('--land'), deep: css('--deep'), hot: css('--hot'), warm: css('--warm'), cold: css('--cold'), ink: css('--ink'), bg: css('--bg'), night: +css('--night') });
export const tierColor = t => css({ HEAT: '--hot', WARM: '--warm', COLD: '--cold' }[t] || '--neu');
