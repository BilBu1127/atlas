#!/usr/bin/env python3
"""ATLAS 주간판 발행기 — 리서치 JSON을 검사·병합해 data/weekly/<주차>.json과 PACK에 반영한다.

  python3 tools/publish_week.py --lead lead.json --inputs out_*.json      # 발행
  python3 tools/publish_week.py --check                                   # 저장소 상태 검사(게시 전 관문)
  python3 tools/publish_week.py --links data/weekly/2026-W52.json         # 출처 링크 생존 확인
입력 규격은 docs/RESEARCH_SPEC.md, 운영 절차는 docs/WEEKLY.md.
"""
import argparse, collections, concurrent.futures as cf, datetime as dt, json, pathlib, re, sys, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
PACK, WEEKLY = ROOT / "data/ATLAS_PACK.json", ROOT / "data/weekly"
TIERS = ["FROZEN", "COLD", "NEUTRAL", "WARM", "HEAT"]
BAL, CYC = {"SHORTAGE", "BALANCED", "GLUT"}, {"RECOVERY", "EXPANSION", "PEAK", "DOWNTURN", "TROUGH"}
KINDS = {"BACKLOG", "BOTTLENECK", "GROWTH", "TECH", "CAPACITY", "PRICING", "GUIDANCE", "RISK"}
BANNED = re.compile(r"HOLD|SCOPED|원 ?DD|제한 확인|검증 범위|미확증|REVIEWED|투자 ?의견|목표 ?주가|매수 추천|매도 추천")
HEAT_CAP = 8            # 56개의 15%
PACK_MAX = 2_500_000    # 39.8MB 사고 재발 방지


def load(p):
    return json.loads(pathlib.Path(p).read_text(encoding="utf-8"))


def save(p, d, **k):
    p.write_text(json.dumps(d, ensure_ascii=False, **k) + "\n", encoding="utf-8")


def strings(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if k not in ("url", "id", "ticker"):
                yield from strings(v)
    elif isinstance(o, list):
        for v in o:
            yield from strings(v)
    elif isinstance(o, str):
        yield o


def lint(ed, pack):
    """주간판 하나를 검사해 오류 목록을 돌려준다. 하나라도 있으면 게시하지 않는다."""
    e, today = [], ed["as_of"]
    ids = {i["id"] for i in pack["industries"]}
    got = collections.Counter(i.get("id") for i in ed["industries"])
    if set(got) != ids or max(got.values()) > 1:
        e.append(f"산업 불일치: 빠짐 {sorted(ids - set(got))} 중복/미상 {[k for k, v in got.items() if v > 1 or k not in ids]}")

    def src(o, w):
        if not re.match(r"https?://[^\s/]+\.[^\s]+$", o.get("url") or ""):
            e.append(f"{w}: 출처 URL 없음")

    def day(s, w, future=False):
        m = re.fullmatch(r"(\d{4})-(\d\d)(?:-(\d\d))?", s or "")
        try:
            dt.date(int(m[1]), int(m[2]), int(m[3] or 1))
        except (TypeError, ValueError):
            return e.append(f"{w}: 날짜 형식 {s!r}")
        if not future and s > str(dt.date.fromisoformat(today) + dt.timedelta(days=1)):
            e.append(f"{w}: 기준일보다 미래 {s}")
    for i in ed["industries"]:
        w = i.get("id", "?")
        for k in ("headline", "summary", "so_what"):
            if not i.get(k):
                e.append(f"{w}: {k} 비어 있음")
        if i.get("pulse") not in ("UP", "FLAT", "DOWN"):
            e.append(f"{w}: pulse")
        if i.get("balance") not in BAL or i.get("cycle_stage") not in CYC:
            e.append(f"{w}: balance/cycle_stage")
        if not i.get("facts"):
            e.append(f"{w}: 근거 사실 0건")
        for f in i.get("facts", []):
            src(f, w); day(f.get("date"), w)
        for f in i.get("indicators", []):
            src(f, w); day(f.get("as_of"), w)
        for f in i.get("next", []):
            day(f.get("date"), w, True)
    for s in ed["radar"] + ed["risks"]:
        w = f"신호 {s.get('ticker')}"
        src(s, w); day(s.get("date"), w)
        if s.get("kind") not in KINDS or not s.get("headline") or not s.get("counter"):
            e.append(f"{w}: kind/headline/counter")
    if len(ed["radar"]) < 6:
        e.append("핵심 기업 6곳 미만")
    if len(ed["lead"].get("stories", [])) != 3 or not ed["lead"].get("title"):
        e.append("lead: 제목과 이야기 3개가 필요")
    for t in strings(ed):
        if BANNED.search(t):
            e.append(f"금지 표현: {t[:70]}")
    return e


def lint_pack(pack):
    e = []
    heat = [i["id"] for i in pack["industries"] if i["tier"] == "HEAT"]
    if len(heat) > HEAT_CAP:
        e.append(f"HEAT {len(heat)}개 > 상한 {HEAT_CAP}: {heat}")
    if PACK.stat().st_size > PACK_MAX:
        e.append(f"PACK {PACK.stat().st_size:,}B — 상한 {PACK_MAX:,}B 초과")
    ids = {i["id"] for i in pack["industries"]} | {t["id"] for t in pack["themes"]} | {c["ticker"] for c in pack["company_nodes"]}
    e += [f"끊긴 관계 {x['from']}→{x['to']}" for x in pack["edges"] if x["from"] not in ids or x["to"] not in ids]
    tk = {c["ticker"] for c in pack["company_nodes"]}
    e += [f"{i['id']}: 노드 없는 회사 {c['ticker']}" for i in pack["industries"] for c in i["companies"] if c["ticker"] not in tk]
    return e


def rank(signals, fil, today):
    """핵심 기업 순위: 변화 강도 + 공시로 확인된 수주·매출 + 최신성. 주가는 넣지 않는다."""
    best = {}
    for s in signals:
        f = (fil.get("fundamentals") or {}).get(s["ticker"], {})
        age = (dt.date.fromisoformat(today) - dt.date.fromisoformat((s["date"] + "-01")[:10])).days
        s["score"] = (int(s.get("strength", 3)) * 20 + (12 if f.get("rpo", {}).get("yoy", 0) >= 30 else 0)
                      + (8 if f.get("rev", {}).get("yoy", 0) >= 40 else 0) + (12 if age <= 7 else 6 if age <= 21 else 0))
        if s["ticker"] not in best or s["score"] > best[s["ticker"]]["score"]:
            best[s["ticker"]] = s
    o = sorted(best.values(), key=lambda s: (-s["score"], s["ticker"]))
    return [s for s in o if s["kind"] != "RISK"][:14], [s for s in o if s["kind"] == "RISK"][:5]


def apply(pack, ed, tiers):
    """주간판의 결론만 PACK에 남긴다. 원문·근거는 주간판 파일에 있다."""
    wk, day = ed["week"], ed["as_of"]
    by = {i["id"]: i for i in ed["industries"]}
    moves = []
    for i in pack["industries"]:
        n = by[i["id"]]
        i["now"] = {"week": wk, "as_of": day, **{k: n[k] for k in ("pulse", "headline", "summary", "so_what")}}
        i["pulse_history"] = [p for p in i.get("pulse_history", []) if p["week"] != wk][-25:] + [{"week": wk, "pulse": n["pulse"]}]
        for k in ("balance", "cycle_stage"):
            if i[k] != n[k]:
                moves.append({"id": i["id"], "field": k, "from": i[k], "to": n[k]}); i[k] = n[k]
        new = [{"name": x["name"], "last_reading": x["value"], "prev": x.get("prev"), "dir": x.get("dir"), "as_of": x["as_of"], "url": x["url"]} for x in n.get("indicators", [])]
        names = {x["name"] for x in new}
        i["leading_indicators"] = new + [x for x in i["leading_indicators"] if x["name"] not in names][:12 - len(new)]
        t = tiers.get(i["id"])
        if t and t["to"] != i["tier"]:
            if len(t.get("evidence", [])) < 2:
                raise SystemExit(f"{i['id']}: 티어 변경에는 서로 다른 근거 2개가 필요")
            moves.append({"id": i["id"], "field": "tier", "from": i["tier"], "to": t["to"], "reason": t["reason"], "evidence": t["evidence"]})
            i["tier_history"].append({"as_of": day, "tier": t["to"], "reason": t["reason"]})
            i["tier"], i["last_change"] = t["to"], day
            i["tier_rationale"] = t["reason"] + " 근거: " + " / ".join(t["evidence"])
    nodes = {c["ticker"]: c for c in pack["company_nodes"]}
    for s in ed["radar"] + ed["risks"]:
        ind = next((i for i in pack["industries"] if i["id"] == s.get("industry")), None)
        if s["ticker"] not in nodes and ind:
            nodes[s["ticker"]] = {"ticker": s["ticker"], "name": s["name"], "industries": [ind["id"]], "verification": "SHALLOW"}
            pack["company_nodes"].append(nodes[s["ticker"]])
            ind["companies"].append({"ticker": s["ticker"], "name": s["name"]})
        if s["ticker"] in nodes:
            nodes[s["ticker"]]["note"] = {"text": s["detail"], "as_of": s["date"], "url": s["url"]}
    c = collections.Counter(i["tier"] for i in pack["industries"])
    pack["meta"] |= {"as_of": day, "week": wk, "counts": {"industries": len(pack["industries"]), "themes": len(pack["themes"]), "edges": len(pack["edges"]),
                     "company_nodes": len(pack["company_nodes"]), "deep_dived": sum("deep_dive_ref" in n for n in pack["company_nodes"]), **{t.lower(): c[t] for t in TIERS}}}
    return moves


def keep_moves(old, new):
    """같은 주차를 다시 발행하면 먼저 기록된 이동을 이어 붙인다. 제자리로 돌아온 것은 뺀다."""
    new = {(m["id"], m["field"]): m for m in new}
    out = []
    for m in old:
        n = new.pop((m["id"], m["field"]), None)
        m = {**m, **n, "from": m["from"]} if n else m
        if m["from"] != m["to"]:
            out.append(m)
    return out + list(new.values())


def links(path):
    ed = load(path)
    urls = {o["url"] for i in ed["industries"] for o in i["facts"] + i.get("indicators", [])} | {s["url"] for s in ed["radar"] + ed["risks"]}

    def hit(u):
        r = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0 (compatible; atlas-research/1.0)"})
        try:
            with urllib.request.urlopen(r, timeout=12) as f:
                return u, f.status
        except urllib.error.HTTPError as x:
            return u, x.code
        except Exception as x:
            return u, type(x).__name__
    with cf.ThreadPoolExecutor(24) as ex:
        res = dict(ex.map(hit, urls))
    print(collections.Counter(res.values()))
    gone = [u for u, c in res.items() if c in (404, 410)]
    print("없는 페이지:", *gone, sep="\n  ")
    return gone


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--inputs", nargs="+"); a.add_argument("--lead"); a.add_argument("--check", action="store_true"); a.add_argument("--links")
    a = a.parse_args()
    if a.links:
        sys.exit(1 if links(a.links) else 0)
    pack = load(PACK)
    if a.check:
        idx = load(WEEKLY / "index.json")
        cur = load(WEEKLY / f"{idx['editions'][0]['week']}.json")
        err = lint(cur, pack) + lint_pack(pack)
        if pack["meta"].get("week") != cur["week"]:
            err.append(f"PACK 주차 {pack['meta'].get('week')} ≠ 최신 주간판 {cur['week']}")
        print("\n".join(err) or f"통과 · {cur['week']} · 산업 {len(cur['industries'])} · 핵심 기업 {len(cur['radar'])}")
        sys.exit(1 if err else 0)
    lead = load(a.lead)
    parts = [load(p) for p in a.inputs]
    fil = load(ROOT / "data/filings.json") if (ROOT / "data/filings.json").exists() else {}
    order = {i["id"]: n for n, i in enumerate(pack["industries"])}
    drop = set(lead.get("drop_signals", []))
    sig = [s for p in parts for s in p.get("signals", []) if s["ticker"] not in drop]
    radar, risks = rank(sig, fil, lead["as_of"])
    ed = {"week": lead["week"], "as_of": lead["as_of"], "since": lead["since"], "published_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
          "lead": {k: lead[k] for k in ("title", "dek", "note", "stories") if lead.get(k)}, "macro": [m for p in parts for m in p.get("macro", [])],
          "industries": sorted((i for p in parts for i in p["industries"]), key=lambda i: order.get(i["id"], 99)), "radar": radar, "risks": risks}
    err = lint(ed, pack)
    if err:
        print("발행 중단:\n" + "\n".join(err), file=sys.stderr); sys.exit(1)
    ed["moves"] = apply(pack, ed, lead.get("tiers", {}))
    WEEKLY.mkdir(exist_ok=True)
    if (WEEKLY / f"{ed['week']}.json").exists():
        ed["moves"] = keep_moves(load(WEEKLY / f"{ed['week']}.json").get("moves", []), ed["moves"])
    save(PACK, pack, indent=1); save(WEEKLY / f"{ed['week']}.json", ed, indent=1)
    p = WEEKLY / "index.json"
    old = load(p)["editions"] if p.exists() else []
    save(p, {"editions": sorted([{"week": ed["week"], "as_of": ed["as_of"], "since": ed["since"], "title": ed["lead"]["title"]}] + [x for x in old if x["week"] != ed["week"]], key=lambda x: x["week"], reverse=True)}, indent=1)
    err = lint_pack(pack)
    print("\n".join(err) or f"발행 {ed['week']} · 변경 {len(ed['moves'])}건")
    sys.exit(1 if err else 0)


if __name__ == "__main__":
    main()
