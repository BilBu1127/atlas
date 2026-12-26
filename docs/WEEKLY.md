# 주간 갱신 절차

매주 토요일 두 단계로 돈다. 사람이 할 일은 없다. 결과가 이상할 때만 이 문서를 본다.

| 언제 (한국시간) | 무엇 | 어디서 |
|---|---|---|
| 토 07:23 | 주가, SEC 수주잔고·매출, 8-K 수집 후 `main`에 반영 | GitHub Actions `weekly.yml`의 `refresh` |
| 토 10:17 | 그 주에 끝난 기업 리서치를 지도에 올리고, 산업 56개 조사, 핵심 기업 선정, 주간판 발행 | Claude 예약 작업 |
| 발행 직후 | 검사 통과 시 `main`에 반영, Pages 배포 | GitHub Actions `weekly.yml`의 `publish` |

앞 단계가 실패해도 뒤 단계는 돈다. 조사가 빠진 주에는 시세와 공시만 새로워지고, 최신 주간판이 10일을 넘기면 브리프에 늦었다는 띠가 뜬다.

## 조사 세션이 하는 일

1. 최신 `main`에서 시작한다. `git fetch origin main && git checkout --no-track -B <작업 브랜치> origin/main`
2. 기계 수집을 다시 돌린다. 둘은 서로 독립이라 동시에 실행한다.
   `python3 tools/market.py --only prices & python3 tools/market.py --only filings & wait`
3. **끝난 기업 리서치를 먼저 올린다.** 빠뜨리면 안 되는 단계다. ATLAS의 절반은 여기서 온다. 방법은 [BOTTOM_UP.md](BOTTOM_UP.md).
   - Drive `Y26_EQUITY_RESEARCH`에서 제목에 `TELEGRAM`이 들어간 파일을 최신순으로 찾고 `python3 tools/intake.py --have`와 비교한다. 장부 `00_LEDGER/rows/`의 새 행과 같은 날짜의 `*_ATLAS.txt`(산업 사실 3줄)도 함께 읽는다.
   - 새것이 있으면 `data/research/`에 옮겨 적고 `python3 tools/intake.py`를 돌린다. 여러 건이면 나눠서 동시에 한다.
   - `checks`의 날짜가 지난 기업은 실제 숫자가 어느 쪽으로 나왔는지 확인해, 크게 움직였으면 4단계의 `signals`에 넣는다.
   - 새것이 없으면 없다고 보고에 쓴다. Drive를 열지 못했으면 그것도 쓴다.
4. 산업을 6묶음으로 나눠 동시에 조사한다. 규격은 [RESEARCH_SPEC.md](RESEARCH_SPEC.md), 기준선은 직전 주간판(`data/weekly/index.json`의 첫 항목)이다. 조사자에게 직전 headline, 지표, `next`, 그리고 산업 카드의 `bottom_up`(기업 리서치에서 올라온 사실)을 넘기고 "그 뒤로 무엇이 달라졌나"만 묻는다. `bottom_up`과 뉴스가 어긋나면 그 어긋남이 이번 주의 소식이다.
   - 에너지·유틸리티: ENE, UTL
   - 소재: MAT
   - 산업재: IND
   - 기술: ITC, COM
   - 헬스케어·금융·부동산: HLT, FIN, RLE
   - 소비: STP, DIS
5. `data/filings.json`에서 수주잔고나 매출이 크게 뛴 기업과 이번 주 8-K를 훑어, 조사자가 놓친 후보가 있으면 추가로 확인한다.
6. 편집자가 `lead.json`을 쓴다(아래). 조사자가 낸 `edges` 제안을 골라 `lead.json`의 `edges`에 옮긴다. 티어는 여기서만 바뀐다. `bottom_up` 사실은 티어 근거 2개 중 하나로 쓸 수 있다.
7. 발행하고 검사한다.
   ```bash
   python3 tools/publish_week.py --lead lead.json --inputs out_*.json
   python3 tools/publish_week.py --links data/weekly/<주차>.json
   python3 tools/publish_week.py --check
   ```
   죽은 링크(404·410)가 나오면 출처를 바꾸거나 그 사실을 뺀다. 검사를 느슨하게 고쳐 통과시키지 않는다.
8. `python3 -m http.server`로 열어 네 화면을 실제로 본다.
9. `data/`만 담아 커밋하고 `git push origin HEAD:<작업 브랜치>`로 올린다. 브랜치 이름을 빼면 푸시가 거부된다. 제목은 반드시 `weekly: <주차> <한 줄>`로 시작한다. 이 제목과 `data/`만 바뀐 것을 확인해야 `publish`가 돈다.
10. 발행 뒤 다음 리서치 후보를 뽑아 보고에 2~3곳 붙인다. 사이트에는 싣지 않는다.
   - `python3 tools/intake.py --next`가 산업의 변화, 최근 리서치의 빈자리, 회사의 수주·매출로 순위를 낸다. 주가는 쓰지 않는다.
   - Drive에 그 종목의 폴더나 파일이 있으면 이미 진행 중이니 뺀다. 같은 섹터로 몰리지 않게 고른다.
   - 후보마다 왜 지금인지, 리서치가 답해야 할 질문 하나를 쓴다. 매수 추천으로 읽히지 않게 쓴다.

## 같은 주에 다시 발행할 때

주차는 ISO 기준이다. 이미 나간 주차면 새 이름을 붙이지 않고 그 판을 갱신해 마감한다. 조사자는 기준선을 그대로 두고 달라진 것만 고치며, `since`는 먼저 나간 판의 값을 쓴다. 먼저 기록된 온도 변경은 `publish_week.py`가 이어 붙인다.

## lead.json

```json
{
  "week": "2026-W52", "as_of": "2026-12-22", "since": "2026-12-15",
  "title": "이번 주 한 문장 (25자 안팎)",
  "dek": "숫자를 넣은 두 문장",
  "note": "선택. 평소와 다른 기간을 다뤘을 때만",
  "stories": [{"figure": "16.3GW", "label": "무엇의 숫자인가", "title": "", "text": "2~3문장", "chain": ["UTL-01", "IND-03"]}],
  "tiers": {"MAT-01": {"to": "WARM", "reason": "한 문장", "evidence": ["서로 다른 신호 1", "서로 다른 신호 2"]}},
  "edges": [{"action": "CONFIRM", "type": "SUPPLIES_TO", "from": "UTL-01", "to": "RLE-02", "evidence": [{"text": "", "date": "", "url": "", "source": ""}]}],
  "drop_signals": ["빼고 싶은 티커"]
}
```

- `stories`는 정확히 3개다. 셋 중 하나는 나빠진 곳을 다룬다.
- 티어 변경에는 성격이 다른 근거 2개가 필요하다. HEAT는 8개를 넘지 않는다. 자세한 기준은 [01](../01_ATLAS_TAXONOMY_SCORING.md)에 있다.
- 주가는 티어와 핵심 기업 순위에 쓰지 않는다.

## 관계망을 고치는 법

`lead.json`의 `edges`에 [RESEARCH_SPEC.md](RESEARCH_SPEC.md)의 형식으로 쓴다. 규칙은 `publish_week.py`가 검사한다.

- 근거 링크는 이번 판의 사실이나 산업 카드의 `bottom_up`에 있는 것만 쓴다.
- 새 연결(ADD)과 세기 변경(UP, DOWN)에는 서로 다른 출처 2개, 확인(CONFIRM)에는 1개가 필요하다. 세기는 한 번에 한 단계만 움직인다.
- 새 연결은 한 판에 3개까지, 한 산업의 연결은 10개까지다. 모든 것을 이으면 아무것도 보이지 않는다.
- 바뀔 근거가 없으면 비워 둔다. 대신 이번 주 사실로 확인되는 기존 연결에는 CONFIRM으로 근거를 붙인다.

## 핵심 기업이 정해지는 법

사건의 크기, 공시로 확인된 수주·매출, 소식의 나이로 점수를 낸다. 소식은 날마다 점수를 잃고 45일이 지나면 빠진다. 14곳 중 4곳, 경고 5곳 중 2곳은 지난 판에 없던 신호에 우선 준다. 조사자는 옛 신호의 `date`를 새 날짜로 바꾸지 않는다.

## 지난 판과 달라진 것

`publish_week.py`가 직전에 발행된 판(git의 HEAD)과 비교해 `diff`를 만들고 브리프 맨 위에 보여 준다. 다른 시점과 비교하려면 `--base <커밋>`을 쓴다. 바뀐 게 없으면 없다고 나온다. 달라 보이게 하려고 문장을 고쳐 쓰지 않는다.

## 데이터 파일

| 파일 | 내용 | 쓰는 쪽 |
|---|---|---|
| `data/ATLAS_PACK.json` | 지도의 원본. 산업, 기업, 관계, 딥다이브. 상한 2.5MB | `publish_week.py` |
| `data/weekly/<주차>.json` | 그 주의 근거와 출처. 지난 판은 고치지 않는다 | `publish_week.py` |
| `data/research/<티커>_<날짜>.json` | 끝난 기업 리서치를 옮긴 원본. 지우지 않는다 | `intake.py` |
| `data/market.json`, `data/filings.json` | 시세, 공시 숫자 | `market.py` |

PACK에는 결론만 남긴다. 조사 과정과 검토 기록을 PACK에 넣으면 화면이 느려지고 읽을 수 없게 된다. 2026년 10월에 0.8MB가 39.8MB로 불어난 이유가 이것이다.

## 주중에 리서치 하나만 먼저 올릴 때

토요일을 기다리지 않아도 된다. 조사 세션에 "CRL ATLAS에 올려줘"라고 하면 [BOTTOM_UP.md](BOTTOM_UP.md)대로 옮기고, 커밋 제목을 `research: <티커> <한 줄>`로 붙여 올린다. 그다음은 주간판과 같은 검사를 거쳐 `main`에 반영된다.
