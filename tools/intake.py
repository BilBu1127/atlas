#!/usr/bin/env python3
"""완료된 기업 리서치(data/research/*.json)를 PACK의 기업 노드와 산업 카드로 올린다. 규칙은 docs/BOTTOM_UP.md.

  python3 tools/intake.py           # 검사 후 반영. 여러 번 돌려도 결과가 같다
  python3 tools/intake.py --check   # 검사만 (파일을 지정하면 그 파일만)
  python3 tools/intake.py --have    # 이미 가져온 종목과 날짜
  python3 tools/intake.py --next    # 다음에 리서치할 만한 기업 (주가는 쓰지 않는다)
"""
import argparse, collections, datetime as dt, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PACK, DIR = ROOT / "data/ATLAS_PACK.json", ROOT / "data/research"
SIX = {"moat": {"원문 확인", "숫자로 확인", "일부 확인", "회사 주장뿐", "없음", "미확인"}, "industry": {"성장", "정점 부근", "둔화", "회복", "미확인"},
       "demand": {"매출 확인", "주문 확인", "기대 단계", "끊김", "미확인"}, "wallet": {"상승", "유지", "하락", "미확인"},
       "margin": {"상위", "중간", "하위", "미확인"}, "pricing": {"전가됨", "일부", "안 됨", "미확인"}}
KIND, GRADE = {"수요", "공급", "병목", "가격", "경쟁", "기술", "정책"}, {"공시", "회사", "2차"}
PRICEY = re.compile(r"기준 ?가치|목표 ?주?가(?!격)|적정 ?주?가|내재 ?가치|주당 ?가치|매수 ?추천|매도 ?추천|투자 ?의견|DCF")
PRIVATE = re.compile(r"(drive|docs)\.google\.com|notion\.(so|com)|_WIP|libfile|REVISION_LOG|REVIEW_PACK|CLAUDE_REVIEW|DATA_PACK|[\w.]+@[\w.]+\.\w+")
PER_INDUSTRY = 12


def day(s):
    try:
        return dt.date.fromisoformat(s or "")
    except ValueError:
        return None


def lint(r, name, ids):
    e = []
    def bad(m): e.append(f"{name}: {m}")
    blob, tg = json.dumps(r, ensure_ascii=False), r.get("from") == "TELEGRAM"
    for rx, m in ((PRICEY, "가격 판단"), (PRIVATE, "비공개 정보")):
        if x := rx.search(blob):
            bad(f"{m} '{blob[max(0, x.start() - 25):x.end() + 15]}'")
    if not day(r.get("as_of")): bad("as_of")
    elif day(r["as_of"]) > dt.date.today() + dt.timedelta(days=1): bad("as_of가 미래")
    if r.get("edition") not in ("FINAL", "LIMITED"): bad("edition")
    if not r.get("industries") or set(r["industries"]) - ids: bad(f"industries {r.get('industries')}")
    if bool(r.get("ticker")) == bool(r.get("study")): bad("ticker와 study 중 하나만 있어야 함")
    if r.get("ticker"):
        for k in ("name", "business", "thesis"):
            if not r.get(k): bad(f"{k} 비어 있음")
        for k, v in SIX.items():
            s = (r.get("six") or {}).get(k) or {}
            if s.get("state") not in v: bad(f"six.{k}.state {s.get('state')!r}")
            elif s["state"] != "미확인" and not s.get("why"): bad(f"six.{k}.why 비어 있음")
        if "price_needs" in r: bad("price_needs는 옮기지 않는다")
        if not (0 if tg else 1) <= len(r.get("checks") or []) <= 3: bad("checks는 1~3개")
        for c in r.get("checks") or []:
            if not c.get("name") or not c.get("metric") or not day(c.get("date")) or not (c.get("up") or c.get("down")): bad(f"check {c.get('name')}")
    if len(r.get("facts") or []) > (10 if r.get("study") else 4): bad("facts가 너무 많음")
    for f in r.get("facts") or []:
        w = f"fact '{(f.get('text') or '')[:30]}'"
        if f.get("industry") not in ids: bad(f"{w} industry {f.get('industry')}")
        if f.get("kind") not in KIND or f.get("grade") not in GRADE: bad(f"{w} kind/grade")
        if not day(f.get("date")) or f["date"] > (r.get("as_of") or ""): bad(f"{w} date {f.get('date')}")
        if not (re.match(r"https?://[^\s/]+\.[^\s]+$", f.get("url") or "") or (tg and not f.get("url"))) or not f.get("source") or not f.get("text"): bad(f"{w} 출처")
    return e


def read(files):
    return [(p.name, json.loads(p.read_text(encoding="utf-8"))) for p in files]


def apply(pack, recs):
    nodes = {n["ticker"]: n for n in pack["company_nodes"]}
    inds = {i["id"]: i for i in pack["industries"]}
    latest = {}
    for _, r in recs:
        k = r.get("ticker") or r["study"]
        if k not in latest or r["as_of"] > latest[k]["as_of"]:
            latest[k] = r
    log = []
    for r in latest.values():
        t = r.get("ticker")
        if not t:
            continue
        n = nodes.get(t)
        if not n:
            n = nodes[t] = {"ticker": t, "name": r["name"], "industries": r["industries"]}
            pack["company_nodes"].append(n)
            log.append(f"새 기업 {t}")
        old = n.get("deep_dive_ref")
        if old and old["as_of"] > r["as_of"]:
            continue
        if old and old["as_of"] < r["as_of"]:
            n["dd_history"] = [h for h in n.get("dd_history", []) if h["as_of"] != old["as_of"]] + [{"as_of": old["as_of"], "thesis": old["thesis_oneline"]}]
            log.append(f"갱신 {t} {old['as_of']} → {r['as_of']}")
        n["verification"], n["role_ko"] = "DEEP_DIVED", r["business"]
        n["industries"] = r["industries"] + [i for i in n["industries"] if i not in r["industries"]]
        for i in n["industries"]:
            if not any(c["ticker"] == t for c in inds[i]["companies"]):
                inds[i]["companies"].append({"ticker": t, "name": r["name"]})
        n["deep_dive_ref"] = {"as_of": r["as_of"], "edition": r["edition"], "thesis_oneline": r["thesis"], "six": r["six"], "crossroads": r.get("crossroads"),
                              "changed": r.get("changed"), "checks": r.get("checks") or [],
                              "atlas_stance": {"contract": "v1", "contract_source": "ATLAS_DERIVED", "label": "UNKNOWN", "label_basis": "NONE", "ladder": [],
                                               "derived_note": "리서치 표준 v3.3부터 가격 밴드를 내지 않는다"}}
    for i in pack["industries"]:
        f = [{k: x.get(k) for k in ("kind", "text", "date", "source", "url", "grade")} | {"by": r.get("ticker"), "study": r.get("study"), "as_of": r["as_of"]}
             for r in latest.values() for x in r.get("facts") or [] if x["industry"] == i["id"]]
        f.sort(key=lambda x: (x["as_of"], x["date"], x["text"]), reverse=True)
        turn = collections.Counter()               # 상한에 걸려도 출처가 고루 남게 한 회사씩 돌아가며 고른다
        for x in f:
            k = x["by"] or x["study"]
            x["_n"], turn[k] = turn[k], turn[k] + 1
        f.sort(key=lambda x: x["_n"])
        for x in f:
            del x["_n"]
        i.pop("bottom_up", None)
        if f:
            i["bottom_up"] = f[:PER_INDUSTRY]
    pack["meta"]["counts"] |= {"company_nodes": len(pack["company_nodes"]), "deep_dived": sum("deep_dive_ref" in n for n in pack["company_nodes"])}
    pack["meta"]["research_as_of"] = max(r["as_of"] for r in latest.values())
    return log


def suggest(pack, today, n=8):
    """산업에 변화가 있는데 최근 리서치가 빈 곳에서, 숫자가 움직인 회사를 산업당 하나씩 고른다."""
    def load(p):
        p = ROOT / "data" / p
        return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    ed = load(f"weekly/{pack['meta']['week']}.json")
    fund = load("filings.json").get("fundamentals", {})
    moved = {m["id"]: m for m in ed.get("moves", []) if m["field"] == "tier"}
    sig = {s["ticker"]: s for s in ed.get("radar", []) + ed.get("risks", [])}
    nodes = {c["ticker"]: c for c in pack["company_nodes"]}
    def age(c):
        d = c.get("deep_dive_ref")
        return (today - dt.date.fromisoformat(d["as_of"])).days if d else None
    out = []
    for i in pack["industries"]:
        cos = [nodes[c["ticker"]] for c in i["companies"] if not nodes[c["ticker"]].get("inactive")]
        fresh = sum(age(c) is not None and age(c) <= 90 for c in cos)
        why = [w for w, ok in ((f"온도 {moved[i['id']]['from']}→{moved[i['id']]['to']}" if i["id"] in moved else "", i["id"] in moved),
                               ("공급부족", i["balance"] == "SHORTAGE"), ({"UP": "이번 주 개선", "DOWN": "이번 주 악화"}.get(i["now"]["pulse"]), i["now"]["pulse"] != "FLAT")) if ok]
        base = 3 * (i["id"] in moved) + (i["balance"] == "SHORTAGE") + (i["now"]["pulse"] != "FLAT") + (3 if not fresh else 1 if fresh == 1 else 0)
        best = None
        for c in cos:
            if age(c) is not None and age(c) <= 180 or c["industries"][0] != i["id"]:
                continue
            f, s = fund.get(c["ticker"], {}), sig.get(c["ticker"])
            r = [x for x, ok in ((s and "핵심 기업: " + s["headline"], s), (f"수주잔고 {f.get('rpo', {}).get('yoy')}%", (f.get("rpo", {}).get("yoy") or 0) >= 30),
                                 (f"매출 {f.get('rev', {}).get('yoy')}%", (f.get("rev", {}).get("yoy") or 0) >= 30)) if ok]
            if r and (best is None or (3 if s else 0) + len(r) > best[0]):
                best = ((3 if s else 0) + len(r), c, r)
        if best and why:
            last = age(best[1])
            out.append((base + best[0], best[1]["ticker"], best[1]["name"], i["id"], i["name"], ", ".join(why), f"90일 내 리서치 {fresh}건", "; ".join(best[2]), "처음" if last is None else f"마지막 {last}일 전"))
    return sorted(out, key=lambda x: (-x[0], x[1]))[:n]


def main():
    a = argparse.ArgumentParser()
    a.add_argument("files", nargs="*"); a.add_argument("--check", action="store_true"); a.add_argument("--have", action="store_true"); a.add_argument("--next", action="store_true")
    a = a.parse_args()
    pack = json.loads(PACK.read_text(encoding="utf-8"))
    if a.have:
        have = {n["ticker"]: n["deep_dive_ref"]["as_of"] for n in pack["company_nodes"] if "deep_dive_ref" in n}
        have |= {r["study"]: r["as_of"] for _, r in read(sorted(DIR.glob("*.json"))) if r.get("study")}
        print("\n".join(f"{d} {t}" for t, d in sorted(have.items(), key=lambda x: x[1], reverse=True)))
        return
    if a.next:
        for r in suggest(pack, dt.date.today()):
            print(" | ".join(map(str, r)))
        return
    recs = read([pathlib.Path(f) for f in a.files] or sorted(DIR.glob("*.json")))
    err = [m for n, r in recs for m in lint(r, n, {i["id"] for i in pack["industries"]})]
    if err:
        print("\n".join(err)); sys.exit(1)
    if a.check:
        print(f"통과 · 리서치 {len(recs)}건"); return
    log = apply(pack, recs)
    PACK.write_text(json.dumps(pack, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    n = collections.Counter(bool(i.get("bottom_up")) for i in pack["industries"])[True]
    print("\n".join(log) + f"\n반영 · 리서치 {len(recs)}건 · 사실이 올라간 산업 {n}개")


if __name__ == "__main__":
    main()
