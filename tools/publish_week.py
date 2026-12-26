#!/usr/bin/env python3
"""ATLAS 주간판 발행기 — 리서치 JSON을 검사·병합해 data/weekly/<주차>.json과 PACK에 반영한다.

  python3 tools/publish_week.py --lead lead.json --inputs out_*.json      # 발행
  python3 tools/publish_week.py --check                                   # 저장소 상태 검사(게시 전 관문)
  python3 tools/publish_week.py --links data/weekly/2026-W52.json         # 출처 링크 생존 확인
입력 규격은 docs/RESEARCH_SPEC.md, 운영 절차는 docs/WEEKLY.md.
"""
import argparse, collections, concurrent.futures as cf, datetime as dt, json, pathlib, re, subprocess, sys, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
PACK, WEEKLY = ROOT / "data/ATLAS_PACK.json", ROOT / "data/weekly"
TIERS = ["FROZEN", "COLD", "NEUTRAL", "WARM", "HEAT"]
BAL, CYC = {"SHORTAGE", "BALANCED", "GLUT"}, {"RECOVERY", "EXPANSION", "PEAK", "DOWNTURN", "TROUGH"}
KINDS = {"BACKLOG", "BOTTLENECK", "GROWTH", "TECH", "CAPACITY", "PRICING", "GUIDANCE", "RISK"}
BANNED = re.compile(r"HOLD|SCOPED|원 ?DD|제한 확인|검증 범위|미확증|REVIEWED|투자 ?의견|목표 ?주가|매수 추천|매도 추천")
HEAT_CAP = 8            # 56개의 15%
MAX_AGE = 45            # 핵심 기업 소식의 수명(일)
EDGE_TYPES, STRENGTH = {"SUPPLIES_TO", "CUSTOMER_OF", "SUBSTITUTES", "CAPACITY_COMPETES", "DEMAND_COMOVES", "INVERSE"}, ["L", "M", "H"]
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


def rank(signals, fil, today, base=None, week=None):
    """핵심 기업 순위: 변화 강도 + 공시로 확인된 수주·매출 + 최신성. 주가는 넣지 않는다.
    소식은 날이 갈수록 점수를 잃고 45일이 지나면 빠진다. 새 신호에는 자리를 남겨 둔다."""
    best, prev = {}, {s["ticker"]: s for s in (base or {}).get("radar", []) + (base or {}).get("risks", [])}
    for s in signals:
        f = (fil.get("fundamentals") or {}).get(s["ticker"], {})
        age = max(0, (dt.date.fromisoformat(today) - dt.date.fromisoformat((s["date"] + "-01")[:10])).days)
        if age > MAX_AGE:
            continue
        s["score"] = round(int(s.get("strength", 3)) * 12 + (12 if (f.get("rpo", {}).get("yoy") or 0) >= 30 else 0)
                           + (8 if (f.get("rev", {}).get("yoy") or 0) >= 40 else 0) + max(0, 40 - 1.5 * age))
        o = prev.get(s["ticker"])
        s["new"] = o is None
        s["weeks"] = o.get("weeks", 1) + (base["week"] != week) if o else 1
        if s["ticker"] not in best or s["score"] > best[s["ticker"]]["score"]:
            best[s["ticker"]] = s
    o = sorted(best.values(), key=lambda s: (-s["score"], s["ticker"]))

    def pick(L, n, keep):
        top, rest = L[:n], [s for s in L[n:] if s["new"] and int(s.get("strength", 3)) >= 3]
        while base and rest and sum(s["new"] for s in top) < keep and any(not s["new"] for s in top):
            top.remove(next(s for s in reversed(top) if not s["new"])); top.append(rest.pop(0))
        return sorted(top, key=lambda s: (-s["score"], s["ticker"]))
    return pick([s for s in o if s["kind"] != "RISK"], 14, 4), pick([s for s in o if s["kind"] == "RISK"], 5, 2)


def edge_errors(pack, ed, changes):
    """관계 변경 규칙: 근거 링크는 이번 판의 사실이나 기업 리서치에 있어야 하고, 새 연결과 세기 변경에는 서로 다른 출처 2개가 필요하다."""
    e, ids = [], {i["id"] for i in pack["industries"]}
    known = {f["url"] for i in ed["industries"] for f in i["facts"] + i.get("indicators", [])} | {f["url"] for i in pack["industries"] for f in i.get("bottom_up", []) if f.get("url")}
    cur = {(x["from"], x["to"], x["type"]): x for x in pack["edges"]}
    deg = collections.Counter(k for x in pack["edges"] if x["from"] in ids and x["to"] in ids for k in (x["from"], x["to"]))
    for c in changes:
        k, w = (c.get("from"), c.get("to"), c.get("type")), f"관계 {c.get('from')}→{c.get('to')}"
        urls = {v.get("url") for v in c.get("evidence", [])}
        if c.get("action") not in ("ADD", "UP", "DOWN", "CONFIRM"):
            e.append(f"{w}: action"); continue
        if not {k[0], k[1]} <= ids or k[0] == k[1] or k[2] not in EDGE_TYPES:
            e.append(f"{w}: 산업 또는 유형")
        if urls - known:
            e.append(f"{w}: 이번 판과 리서치에 없는 근거 {sorted(map(str, urls - known))[0]}")
        if len(urls) < (1 if c["action"] == "CONFIRM" else 2):
            e.append(f"{w}: 근거 부족")
        done = (cur.get(k, {}).get("changed") or {}).get("week") == ed["week"]
        if c["action"] == "ADD":
            if k in cur and not done:
                e.append(f"{w}: 이미 있는 연결")
            if not c.get("mechanism") or not c.get("lag") or c.get("strength") not in STRENGTH:
                e.append(f"{w}: mechanism/lag/strength")
            if not done and max(deg[k[0]], deg[k[1]]) >= 10:
                e.append(f"{w}: 한 산업의 연결이 너무 많음")
        elif k not in cur:
            e.append(f"{w}: 없는 연결")
        elif not done and c["action"] == ("UP" if cur[k]["strength"] == "H" else "DOWN" if cur[k]["strength"] == "L" else None):
            e.append(f"{w}: 더 바꿀 세기가 없음")
    if sum(c.get("action") == "ADD" for c in changes) > 3:
        e.append("새 연결은 한 판에 3개까지")
    return e


def apply_edges(pack, ed, changes):
    cur = {(x["from"], x["to"], x["type"]): x for x in pack["edges"]}
    for c in changes:
        k = (c["from"], c["to"], c["type"])
        x = cur.get(k)
        if x is None:
            x = cur[k] = {q: c[q] for q in ("type", "from", "to", "strength", "mechanism", "lag")} | {"direction": c.get("direction", "+")}
            pack["edges"].append(x)
        done = (x.get("changed") or {}).get("week") == ed["week"]
        if c["action"] in ("UP", "DOWN") and not done:
            old = x["strength"]
            x["strength"] = STRENGTH[STRENGTH.index(old) + (1 if c["action"] == "UP" else -1)]
        if c["action"] != "CONFIRM" and not done:
            x["changed"] = {"week": ed["week"], "action": c["action"]} | ({"from": old} if c["action"] != "ADD" else {})
        new = [{q: v[q] for q in ("text", "date", "url", "source")} for v in c["evidence"]]
        seen = {v["url"] for v in new}
        x["evidence"] = sorted(new + [v for v in x.get("evidence", []) if v["url"] not in seen], key=lambda v: v["date"], reverse=True)[:3]
        x["confirmed"] = x["evidence"][0]["date"]


def at(ref, path):
    """직전에 발행된 상태를 git에서 읽는다. 같은 판을 여러 번 고쳐 돌려도 비교 기준이 흔들리지 않는다."""
    r = subprocess.run(["git", "show", f"{ref}:{path}"], cwd=ROOT, capture_output=True)
    return json.loads(r.stdout) if r.returncode == 0 else None


def diff(old, oldp, ed, pack):
    """지난 판과 달라진 것. 화면 맨 위에 그대로 나온다."""
    a, b = {i["id"]: i for i in old["industries"]}, {i["id"]: i for i in ed["industries"]}
    n = 0
    for k, i in b.items():
        was = {(f["url"], f["text"]) for f in a.get(k, {}).get("facts", [])}
        for f in i["facts"]:
            f.pop("new", None)
            if (f["url"], f["text"]) not in was:
                f["new"] = True; n += 1
    t0 = {i["id"]: i["tier"] for i in oldp["industries"]}
    dd = {c["ticker"]: (c.get("deep_dive_ref") or {}).get("as_of") for c in oldp["company_nodes"]}
    e0 = {(x["from"], x["to"], x["type"]): x for x in oldp["edges"]}
    edges = []
    for x in pack["edges"]:
        o = e0.get((x["from"], x["to"], x["type"]))
        act = "ADD" if o is None else "UP" if STRENGTH.index(x["strength"]) > STRENGTH.index(o["strength"]) else "DOWN" if x["strength"] != o["strength"] else "CONFIRM" if x.get("evidence") != o.get("evidence") else None
        if act:
            edges.append({"from": x["from"], "to": x["to"], "type": x["type"], "action": act})
    tk = lambda e, k: [s["ticker"] for s in e[k]]
    return {"week": old["week"], "as_of": old["as_of"], "facts": n, "inds": [k for k, i in b.items() if any(f.get("new") for f in i["facts"])],
            "pulse": [{"id": k, "from": a[k]["pulse"], "to": i["pulse"]} for k, i in b.items() if k in a and a[k]["pulse"] != i["pulse"]],
            "tier": [{"id": i["id"], "from": t0[i["id"]], "to": i["tier"]} for i in pack["industries"] if t0.get(i["id"], i["tier"]) != i["tier"]],
            "in": [t for t in tk(ed, "radar") + tk(ed, "risks") if t not in tk(old, "radar") + tk(old, "risks")],
            "out": [{"ticker": s["ticker"], "name": s["name"]} for s in old["radar"] + old["risks"] if s["ticker"] not in tk(ed, "radar") + tk(ed, "risks")],
            "research": [c["ticker"] for c in pack["company_nodes"] if (c.get("deep_dive_ref") or {}).get("as_of") and c["deep_dive_ref"]["as_of"] != dd.get(c["ticker"])],
            "edges": edges}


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
    a.add_argument("--base", default="HEAD", help="지난 판을 읽을 git 위치")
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
    idx = at(a.base, "data/weekly/index.json")
    old, oldp = (at(a.base, f"data/weekly/{idx['editions'][0]['week']}.json"), at(a.base, "data/ATLAS_PACK.json")) if idx else (None, None)
    radar, risks = rank(sig, fil, lead["as_of"], old, lead["week"])
    ed = {"week": lead["week"], "as_of": lead["as_of"], "since": lead["since"], "published_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
          "lead": {k: lead[k] for k in ("title", "dek", "note", "stories") if lead.get(k)}, "macro": [m for p in parts for m in p.get("macro", [])],
          "industries": sorted((i for p in parts for i in p["industries"]), key=lambda i: order.get(i["id"], 99)), "radar": radar, "risks": risks}
    err = lint(ed, pack) + edge_errors(pack, ed, lead.get("edges", []))
    if err:
        print("발행 중단:\n" + "\n".join(err), file=sys.stderr); sys.exit(1)
    apply_edges(pack, ed, lead.get("edges", []))
    ed["moves"] = apply(pack, ed, lead.get("tiers", {}))
    if old:
        ed["diff"] = diff(old, oldp, ed, pack)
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
