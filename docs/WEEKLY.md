# 주간 갱신 절차

매주 토요일 두 단계로 돈다. 사람이 할 일은 없다. 결과가 이상할 때만 이 문서를 본다.

| 언제 (한국시간) | 무엇 | 어디서 |
|---|---|---|
| 토 07:23 | 주가, SEC 수주잔고·매출, 8-K 수집 후 `main`에 반영 | GitHub Actions `weekly.yml`의 `refresh` |
| 토 10:17 | 산업 56개 조사, 핵심 기업 선정, 주간판 발행 | Claude 예약 작업 |
| 발행 직후 | 검사 통과 시 `main`에 반영, Pages 배포 | GitHub Actions `weekly.yml`의 `publish` |

앞 단계가 실패해도 뒤 단계는 돈다. 조사가 빠진 주에는 시세와 공시만 새로워지고, 최신 주간판이 10일을 넘기면 브리프에 늦었다는 띠가 뜬다.

## 조사 세션이 하는 일

1. 최신 `main`에서 시작한다. `git fetch origin main && git checkout -B <작업 브랜치> origin/main`
2. 기계 수집을 다시 돌린다. 둘은 서로 독립이라 동시에 실행한다.
   `python3 tools/market.py --only prices & python3 tools/market.py --only filings & wait`
3. 산업을 6묶음으로 나눠 동시에 조사한다. 규격은 [RESEARCH_SPEC.md](RESEARCH_SPEC.md), 기준선은 직전 주간판(`data/weekly/index.json`의 첫 항목)이다. 조사자에게 직전 headline, 지표, `next`를 넘기고 "그 뒤로 무엇이 달라졌나"만 묻는다.
   - 에너지·유틸리티: ENE, UTL
   - 소재: MAT
   - 산업재: IND
   - 기술: ITC, COM
   - 헬스케어·금융·부동산: HLT, FIN, RLE
   - 소비: STP, DIS
4. `data/filings.json`에서 수주잔고나 매출이 크게 뛴 기업과 이번 주 8-K를 훑어, 조사자가 놓친 후보가 있으면 추가로 확인한다.
5. 편집자가 `lead.json`을 쓴다(아래). 티어는 여기서만 바뀐다.
6. 발행하고 검사한다.
   ```bash
   python3 tools/publish_week.py --lead lead.json --inputs out_*.json
   python3 tools/publish_week.py --links data/weekly/<주차>.json
   python3 tools/publish_week.py --check
   ```
   죽은 링크(404·410)가 나오면 출처를 바꾸거나 그 사실을 뺀다. 검사를 느슨하게 고쳐 통과시키지 않는다.
7. `python3 -m http.server`로 열어 네 화면을 실제로 본다.
8. `data/`만 담아 커밋하고 작업 브랜치에 올린다. 제목은 반드시 `weekly: <주차> <한 줄>`로 시작한다. 이 제목과 `data/`만 바뀐 것을 확인해야 `publish`가 돈다.

## lead.json

```json
{
  "week": "2026-W52", "as_of": "2026-12-22", "since": "2026-12-15",
  "title": "이번 주 한 문장 (25자 안팎)",
  "dek": "숫자를 넣은 두 문장",
  "note": "선택. 평소와 다른 기간을 다뤘을 때만",
  "stories": [{"figure": "16.3GW", "label": "무엇의 숫자인가", "title": "", "text": "2~3문장", "chain": ["UTL-01", "IND-03"]}],
  "tiers": {"MAT-01": {"to": "WARM", "reason": "한 문장", "evidence": ["서로 다른 신호 1", "서로 다른 신호 2"]}},
  "drop_signals": ["빼고 싶은 티커"]
}
```

- `stories`는 정확히 3개다. 셋 중 하나는 나빠진 곳을 다룬다.
- 티어 변경에는 성격이 다른 근거 2개가 필요하다. HEAT는 8개를 넘지 않는다. 자세한 기준은 [01](../01_ATLAS_TAXONOMY_SCORING.md)에 있다.
- 주가는 티어와 핵심 기업 순위에 쓰지 않는다.

## 데이터 파일

| 파일 | 내용 | 쓰는 쪽 |
|---|---|---|
| `data/ATLAS_PACK.json` | 지도의 원본. 산업, 기업, 관계, 딥다이브. 상한 2.5MB | `publish_week.py` |
| `data/weekly/<주차>.json` | 그 주의 근거와 출처. 지난 판은 고치지 않는다 | `publish_week.py` |
| `data/market.json`, `data/filings.json` | 시세, 공시 숫자 | `market.py` |

PACK에는 결론만 남긴다. 조사 과정과 검토 기록을 PACK에 넣으면 화면이 느려지고 읽을 수 없게 된다. 2026년 10월에 0.8MB가 39.8MB로 불어난 이유가 이것이다.

## 딥다이브를 새로 넣을 때

`data/deepdive/<TICKER>_DATA_PACK_<YYMMDD>.json`을 추가하고, 해당 기업 노드의 `deep_dive_ref`와 `verification: "DEEP_DIVED"`를 채운다. 규칙은 [01 §7A·§7B](../01_ATLAS_TAXONOMY_SCORING.md)를 따른다. 다음 조사 세션에 "이 딥다이브를 통합해줘"라고 하면 된다.
