#!/usr/bin/env python3
"""ATLAS 기계 수집 레이어 — 주가(Yahoo)·수주잔고·매출·8-K(SEC). 표준 라이브러리만 사용.

  python3 tools/market.py            # data/market.json, data/filings.json 갱신
주가는 표시 전용이다. 산업 티어 판단에 입력하지 않는다.
"""
import argparse, concurrent.futures as cf, datetime as dt, gzip, json, pathlib, re, statistics as st, sys, threading, time, urllib.error, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
UA = "Mozilla/5.0 (compatible; atlas-research/1.0)"
# PACK 티커 → Yahoo 심볼 (표기만 다른 경우)
YAHOO = {"5706": "5706.T", "FI": "FISV", "ECP": "ECP.TA", "MAERSK.CO": "MAERSK-B.CO", "SMNEY": "ENR.DE"}
MACRO = [("^GSPC", "S&P 500", "pt"), ("^IXIC", "나스닥", "pt"), ("^SOX", "필라델피아 반도체", "pt"),
         ("^TNX", "미 10년물", "%"), ("CL=F", "WTI 원유", "$"), ("HG=F", "구리", "$/lb"),
         ("GC=F", "금", "$"), ("KRW=X", "원/달러", "₩"), ("^VIX", "VIX", "pt")]
ITEMS = {"1.01": "주요 계약 체결", "1.02": "주요 계약 종료", "1.03": "파산·회생", "2.01": "인수·매각 완료", "2.02": "실적 발표",
         "2.03": "대규모 채무 발생", "2.05": "구조조정", "2.06": "자산 손상", "3.01": "상장 요건 통지", "3.02": "신주 발행",
         "4.02": "재무제표 신뢰 불가", "5.02": "경영진 변동"}


def get(url, tries=3):
    for n in range(tries):
        try:
            r = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "gzip"})
            with urllib.request.urlopen(r, timeout=20) as f:
                b = f.read()
                return json.loads(gzip.decompress(b) if f.headers.get("Content-Encoding") == "gzip" else b)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            err = e
        except Exception as e:  # 네트워크 일시 오류
            err = e
        time.sleep(1.5 * (n + 1))
    print(f"  ! {url[:90]} {err}", file=sys.stderr)
    return None


def quote(sym):
    d = get(f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}?range=1y&interval=1d")
    try:
        r = d["chart"]["result"][0]
        off = r["meta"].get("gmtoffset", 0)
        cl = r["indicators"]["quote"][0]["close"]
        if cl[-1] is None and abs(r["meta"]["regularMarketTime"] - r["timestamp"][-1]) < 43200:
            cl[-1] = r["meta"]["regularMarketPrice"]          # 마감 직후 몇 시간은 종가 칸이 비어 온다
        px = [(dt.datetime.fromtimestamp(t + off, dt.timezone.utc).date(), c) for t, c in zip(r["timestamp"], cl) if c]
        px = list(dict(px).items())
        # 장중이면 마지막 봉은 아직 종가가 아니다 → 정규장 종료 전이면 버린다
        end = r["meta"]["currentTradingPeriod"]["regular"]["end"]
        if time.time() < end and px[-1][0] == dt.datetime.fromtimestamp(end + off, dt.timezone.utc).date():
            px.pop()
        if len(px) < 6:
            return None
        day, p = px[-1]

        def chg(days):
            t = day - dt.timedelta(days=days)
            b = [c for x, c in px if x <= t]
            return round((p / b[-1] - 1) * 100, 1) if b else None
        ytd = [c for x, c in px if x.year < day.year]
        step = max(1, len(px) // 52)
        sp = [c for _, c in px[::-step]][::-1]
        lo, hi = min(sp), max(sp)
        return {"p": round(p, 4 if p < 10 else 2), "cur": r["meta"].get("currency"), "d": str(day),
                "w1": chg(7), "m1": chg(30), "m3": chg(91), "ytd": round((p / ytd[-1] - 1) * 100, 1) if ytd else None,
                "hi": round((p / max(c for _, c in px) - 1) * 100, 1),
                "s": [round((c - lo) / ((hi - lo) or 1) * 99) for c in sp]}
    except (TypeError, KeyError, IndexError):
        return None


def prices(pack):
    tks = [c["ticker"] for c in pack["company_nodes"] if not c.get("inactive")]
    syms = {t: YAHOO.get(t, t) for t in tks}
    with cf.ThreadPoolExecutor(8) as ex:
        got = dict(zip(tks, ex.map(lambda t: quote(syms[t]), tks)))
        mac = list(ex.map(lambda m: quote(m[0]), MACRO))
    today = st.mode(dt.date.fromisoformat(q["d"]) for q in got.values() if q)   # 미국장 기준일(아시아 종목은 하루 앞설 수 있다)
    # 열흘 넘게 거래가 없으면 상장폐지·합병으로 보고 현재가에서 뺀다
    dead = sorted(t for t, q in got.items() if not q or (today - dt.date.fromisoformat(q["d"])).days > 10)
    q = {t: v for t, v in got.items() if t not in dead}
    ind = {}
    for i in pack["industries"]:
        m = [q[c["ticker"]] for c in i["companies"] if c["ticker"] in q]
        ind[i["id"]] = {k: round(st.median(v), 1) if (v := [x[k] for x in m if x[k] is not None]) else None for k in ("w1", "m1", "m3")} | {"n": len(m)}
    return {"as_of": str(today), "generated_at": now(), "source": "Yahoo Finance 일별 종가", "quotes": q, "missing": dead, "industries": ind,
            "macro": [{"sym": s, "name": n, "unit": u, **v} | ({"w1": bp(v, "w1"), "m1": bp(v, "m1"), "chg": "bp"} if u == "%" else {}) for (s, n, u), v in zip(MACRO, mac) if v]}


def bp(q, k):
    """금리는 % 변화율이 아니라 bp 차이로 표시한다."""
    return None if q[k] is None else round((q["p"] - q["p"] / (1 + q[k] / 100)) * 100)


def now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def quarters(n):
    d = dt.date.today()
    y, k = d.year, (d.month - 1) // 3 + 1
    out = []
    for _ in range(n):
        k -= 1
        if k == 0:
            y, k = y - 1, 4
        out.append((y, k))
    return out


_lock, _last = threading.Lock(), [0.0]


def sec(url):
    """SEC 요청 한도(초당 10회) 아래로 간격을 둔다."""
    with _lock:
        w = _last[0] + 0.13 - time.time()
        if w > 0:
            time.sleep(w)
        _last[0] = time.time()
    return get(url)


STOP = set("inc corp corporation co company companies plc ltd limited the holdings holding group nv sa ag lp llc trust international class a common new de md".split())


def norm(n):
    return [w for w in re.sub(r"[^a-z0-9 ]", " ", re.sub(r"[.'’]", "", n.lower())).split() if w not in STOP]


def cik_map(pack, known):
    """티커 → CIK. 회사명으로 후보를 찾고 SEC submissions의 tickers 필드가 정확히 일치할 때만 채택한다."""
    todo = [c for c in pack["company_nodes"] if c["ticker"] not in known]
    if not todo:
        return known
    ents = {}
    for y, k in quarters(3):
        for tag in ("Assets", "StockholdersEquity"):
            d = sec(f"https://data.sec.gov/api/xbrl/frames/us-gaap/{tag}/USD/CY{y}Q{k}I.json")
            ents.update({r["cik"]: norm(r["entityName"]) for r in (d or {"data": []})["data"]})

    def find(c):
        w = norm(c["name"])
        if not w:
            return c["ticker"], None
        sc = sorted(((len(set(w) & set(e)) / len(set(w) | set(e)) + (w[0] == e[0]) * .3, k) for k, e in ents.items() if e and set(w) & set(e)), reverse=True)[:4]
        sym = YAHOO.get(c["ticker"], c["ticker"])
        for _, k in sc:
            d = sec(f"https://data.sec.gov/submissions/CIK{k:010d}.json")
            if d and sym in d.get("tickers", []):
                return c["ticker"], k
        return c["ticker"], None
    with cf.ThreadPoolExecutor(6) as ex:
        return known | dict(ex.map(find, todo))


def filings(pack, days=8):
    path = ROOT / "data/cik.json"
    known = json.loads(path.read_text()) if path.exists() else {}
    known = cik_map(pack, known)
    path.write_text(json.dumps(known, indent=0, sort_keys=True))
    cik = {c["ticker"]: known[c["ticker"]] for c in pack["company_nodes"] if known.get(c["ticker"])}
    qs = quarters(6)
    base = "https://data.sec.gov/api/xbrl/frames/us-gaap/"

    def frame(tag, y, k, inst):
        d = sec(f"{base}{tag}/USD/CY{y}Q{k}{'I' if inst else ''}.json")
        return {r["cik"]: (r["val"], r["end"]) for r in d["data"]} if d else {}
    tags = ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues"]
    jobs = {("rpo", y, k): ("RevenueRemainingPerformanceObligation", y, k, True) for y, k in qs}
    jobs |= {(t, y, k): (t, y, k, False) for t in tags for y, k in qs}
    since = str(dt.date.today() - dt.timedelta(days=days))

    def recent(t):
        d = sec(f"https://data.sec.gov/submissions/CIK{cik[t]:010d}.json")
        if not d:
            return t, []
        r = d["filings"]["recent"]
        out = []
        for i, f in enumerate(r["form"]):
            if r["filingDate"][i] < since:
                break
            its = [ITEMS[x] for x in r["items"][i].split(",") if x in ITEMS]
            if f == "8-K" and its:
                acc = r["accessionNumber"][i].replace("-", "")
                out.append({"d": r["filingDate"][i], "items": its, "url": f"https://www.sec.gov/Archives/edgar/data/{cik[t]}/{acc}/{r['primaryDocument'][i]}"})
        return t, out
    with cf.ThreadPoolExecutor(6) as ex:
        fr = dict(zip(jobs, ex.map(lambda a: frame(*a), jobs.values())))
        ev = {t: e for t, e in ex.map(recent, cik) if e}
    fund = {}
    for t, c in cik.items():
        o = {}

        def yoy(src, key):
            for i, (y, k) in enumerate(qs[:2]):           # 최신 분기, 없으면 직전 분기까지만
                cur, prv = src(y, k), src(y - 1, k)
                if cur and prv and prv[0] > 0 and cur[0] / prv[0] < 15:   # 15배 초과는 공시 기준 변경으로 본다
                    o[key] = {"v": cur[0], "yoy": round((cur[0] / prv[0] - 1) * 100, 1), "end": cur[1]}
                    y0, k0 = (y, k - 1) if k > 1 else (y - 1, 4)
                    p = src(y0, k0)
                    if p and p[0] > 0:
                        o[key]["qoq"] = round((cur[0] / p[0] - 1) * 100, 1)
                    return
        yoy(lambda y, k: fr.get(("rpo", y, k), {}).get(c), "rpo")
        for tag in tags:
            if "rev" not in o:
                yoy(lambda y, k: fr.get((tag, y, k), {}).get(c), "rev")
        if o:
            o["src"] = f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={c:010d}&type=10-Q"
            fund[t] = o
    return {"generated_at": now(), "since": since, "source": "SEC EDGAR XBRL·8-K", "fundamentals": fund, "events": ev}


def write(name, d):
    (ROOT / "data" / name).write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    a = argparse.ArgumentParser(); a.add_argument("--only", choices=["prices", "filings"]); a = a.parse_args()
    pack = json.loads((ROOT / "data/ATLAS_PACK.json").read_text(encoding="utf-8"))
    ok = True
    if a.only != "filings":
        m = prices(pack)
        if len(m["quotes"]) < 0.8 * len(pack["company_nodes"]):   # 대량 실패면 직전 파일을 지킨다
            print(f"시세 수집 실패가 많아 덮어쓰지 않음: {len(m['quotes'])}건", file=sys.stderr); ok = False
        else:
            write("market.json", m); print(f"market.json {m['as_of']} · {len(m['quotes'])}종 · 없음 {m['missing']}")
    if a.only != "prices":
        f = filings(pack)
        if not f or len(f["fundamentals"]) < 50:
            print("SEC 수집 실패 — 직전 파일 유지", file=sys.stderr); ok = False
        else:
            write("filings.json", f)
            print(f"filings.json · 재무 {len(f['fundamentals'])} · 수주잔고 {sum('rpo' in x for x in f['fundamentals'].values())} · 8-K {len(f['events'])}")
    sys.exit(0 if ok else 1)
