# 퀴즈 데이터 추출 규칙 (`docs/data/study.json`)

매일 아침 예약 작업("영어 퀴즈 자료 갱신")과 사람이 수동으로 데이터를 고칠 때 모두 이 규칙을 따른다.

## 자료와 위치

| 자료 | 위치 | 언제 생기나 | lesson id |
|---|---|---|---|
| AI 복습 학습지 | Google Drive 폴더 `1WrAVDd9wrozGXp2sfjyxG6CUhifNaELs` ("AI 영어복습"), 파일명 `YYYY-MM-DD 영어 복습 학습지.html` (mp3는 무시) | 월·화·수·금 05:50, 목 05:20 (`D:\study\english-review` 예약 작업) | `review-YYYY-MM-DD` |
| Aartie 수업 자료 PDF | Google Drive 폴더 `1HztYUjwVJSz2VJB_I4AFdpas8rJeqYTA`, 파일명 `Brad, <Month> <day>th (n).pdf` | 수요일 수업 후 | `YYYY-MM-DD` (수업 날짜) |
| 수업 분석 노트 | `D:\study\english-review\data\analysis\YYYY-MM-DD_Aartie.md` (❌ 내 실수 → ✅ 고친 문장 표) | 목요일 아침 | 같은 수업의 `YYYY-MM-DD` |
| 반복 실수 TOP7 | `D:\study\english-review\data\TOP7.md` | 수시 | (tip에 "(TOP7 #n)"로 표시) |

모두 **읽기만** 한다. Drive·노션·`D:\study\english-review` 파일을 수정·이동·삭제하지 않는다.

수업 자료(PDF·분석 노트)는 데이터에 바로 넣어 두되, 앱은 지난주 수업까지만 출제한다(이번 주 수업은 다음 주 월요일부터).
퀴즈는 "전날 학습지"를 기준으로 낸다. 오늘 아침 생긴 학습지는 내일 퀴즈의 기준이 되므로, 갱신 작업이 아침에 미리 넣어 두면 된다.

## 파일 형식

```json
{
  "source": "Aartie 수업 PDF + 수업 분석 노트 + AI 복습 학습지",
  "syncedAt": "YYYY-MM-DD",
  "lessons": [
    {"id": "2026-12-02", "title": "Aartie 수업 12/2 (#16)", "kind": "class", "fileId": "<Drive 파일 ID>", "topics": ["..."]},
    {"id": "review-2026-12-08", "title": "AI 복습 학습지 12/8", "kind": "review", "fileId": "<Drive 파일 ID>", "topics": ["..."]}
  ],
  "items": [ ... ]
}
```

### 문항 3종류

- **`cloze` — 수업 표현 빈칸**: 수업 PDF의 Today's Expression, 기사 어휘, Useful Expression, More Words, 학습지의 "수업 표현" 드릴.
  `{"id","lesson","type":"cloze","topic":"in full swing — 한창인","sentence":"The season is {{in full swing}}.","accept":[],"ko":"…","tip":"…"}`
- **`pattern` — 문법 패턴 빈칸**: 수업 PDF의 Grammar 드릴(there has been 등), 학습지의 실수 패턴 드릴(전치사 등).
  빈칸은 문법 포인트만(`{{There have been}}`, `{{to}}`, 전치사가 없어야 하는 동사 `{{contact}}`).
- **`fix` — 내 실수 고치기(객관식)**: 수업 분석 노트의 ❌ 표, 학습지의 "실수 바로잡기" 표와 "고치세요" 퀴즈. 앱은 `wrong`(내 실수)을 보여 주고 `answer` + `distractors` 3개 중에서 바르게 고친 문장을 고르게 한다.
  `{"id","lesson","type":"fix","topic":"famous는 형용사","wrong":"Full Swing didn't famous in Korea.","answer":"Full Swing isn't famous in Korea.","accept":["Full Swing is not famous in Korea."],"distractors":["Full Swing doesn't famous in Korea.","Full Swing isn't famously in Korea.","Full Swing wasn't famous at Korea."],"ko":"…","tip":"famous는 형용사라 be동사로 부정 (TOP7 #n)"}`

### 작성 규칙

- `sentence`: 자연스러운 영어 한 문장, `{{ }}` 빈칸 정확히 1개. 빈칸에는 그 문장에 쓰인 형태 그대로(`{{winding down}}`). 수업 PDF의 답 없는 빈칸 문제는 답을 채워 넣되, 한국어 뜻과 문맥으로 답이 하나로 정해질 때만 넣는다.
- `wrong`: 학습자가 실제로 한 실수를 그대로 담은 한 문장(망설임·조각은 정리, 실수는 최대 2개). 표에 조각만 있으면("listen the podcast") 일상·업무 문장으로 완성한다. `answer`는 그 실수만 고친 최소 수정 문장. 선생님의 더 자연스러운 문장은 `accept`에.
- `accept`: 똑같이 맞는 다른 답(축약형, a/the, 동의어). 없으면 `[]`.
- `distractors`(fix 필수): 오답 보기 3개. `answer`와 뜻·단어·길이가 거의 같고 학습자가 할 법한 오류가 **딱 하나** 들어간 문장. 3개 중 2개 이상은 그 문항의 문법 포인트(`topic`)를 틀리게 만든다(예: listen to → listen at / listen for / I'm listen to). 맞는 문장이 되면 안 되고, `answer`·`accept`·`wrong`·서로와 같으면 안 된다.
- `level`(필수, 2026-12-21~): 수업에서 얼마나 중심이었나. 앱은 1을 주로 내고, 1이 모자랄 때만 2를 내며, 3은 내지 않는다(복습에서도 뺀다).
  - **1 메인**: 모든 `fix`(내 실수), 수업의 Today's Expression·표현 복습 대상, 문법 섹션 패턴, 수업 중 선생님이 가르치거나 교정한 표현(분석 노트 "수업 중 표현"), TOP7 실수 포인트를 드릴하는 `pattern`, 내 다이어리 교정 표현.
  - **2 보조**: 기사에서 나왔지만 예문 여러 개로 연습한 Useful Expression(wind down, a smooth road 등), 일반적으로 쓸모 있는 재활용 표현.
  - **3 참고용**: 기사 본문 괄호 속 단어(polarizing, glitches 등), More Words 목록(subsidiary, vendor 등), 지나가듯 나온 단어(bookworm 등).
- `ko`(문장 전체의 자연스러운 한국어), `tip`(짧은 한국어 설명), `topic`(짧은 이름)은 모두 필수.
- PDF 추출 때 한글 음절 사이에 들어간 공백("최 근 에")은 없애고, 영어 오타·추출 오류("a s (자회사)" → subsidiary)는 고친다. 자료에 없는 내용을 지어내지 않는다.
- id: 수업 PDF `cMMDD-nn`, 수업 분석 노트 `mMMDD-nn`, 학습지 `rMMDD-nn`. 한 번 정한 id는 바꾸지 않는다(복습 일정이 id에 묶여 있다).
- 같은 문장이 여러 학습지에 나오면 **가장 최근 학습지**에 둔다(전날 학습지 기준 출제이므로).
- 분량 기준: 수업 1회 12~20문항(pattern 4~10) + 실수 표 행마다 fix 1개, 학습지 1장 8~20문항(fix 우선).

## 보관 기간

앱은 최근 31일 자료만 새 문항으로 낸다. 데이터에는 최근 60일 자료만 남기고, 그보다 오래된 lesson과 그 문항은 지운다.

## 검사

데이터를 고친 뒤 반드시 `python scripts/check_data.py --check`를 통과시킨다(빈칸 개수, 필수 칸, id·문장 중복 검사). 배포 워크플로도 같은 검사를 돌린다.
