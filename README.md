# ATLAS

56개 산업의 수급과 사이클을 매주 다시 재는 투자 리서치 지도.

- **브리프** — 이번 주 판을 바꾼 세 가지, 꼭 볼 기업, 산업별 한 줄 동향
- **콘솔** — 산업·기업·기업 리서치를 조건으로 걸러 보기
- **관계망** — 산업 사이의 공급·수요 관계를 지형 위에서 따라가기
- **흐름** — 밸류체인 7개에서 어느 구간이 막혔는지 보기

두 방향으로 움직인다. 위에서는 주간 조사가 산업의 온도를 정하고, 아래에서는 끝난 기업 리서치가 산업 카드에 사실을 올린다.

온도(과열·온기·중립·냉각)는 조사 우선순위이며 매매 신호가 아니다.

## 구조

```
index.html          화면 하나. 주소 뒤 #/brief, #/console, #/network, #/flow 로 나뉜다
app/                화면 코드. 빌드 과정과 외부 라이브러리가 없다
data/               ATLAS_PACK.json(원본), weekly/(주간판), research/(기업 리서치), market·filings(자동 수집), deepdive/(옛 자료)
tools/              market.py(수집), publish_week.py(발행·검사), intake.py(기업 리서치 반영)
docs/               WEEKLY.md(주간 절차), BOTTOM_UP.md(기업 리서치를 산업으로 올리기), RESEARCH_SPEC.md(조사 규격)
00~03, SOP, USAGE   판단 기준과 운영 원칙
archive/            더 쓰지 않는 파일
```

## 갱신

매주 토요일에 자동으로 돈다. 절차와 문제 해결은 [docs/WEEKLY.md](docs/WEEKLY.md)에 있다.

## 로컬에서 보기

```bash
python3 -m http.server 8000
```

`http://localhost:8000`을 연다. 파일을 더블클릭하면 데이터를 읽지 못한다.
