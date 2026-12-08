# Daily English Quiz Web Application

요즘 듣는 **Aartie 영어 수업**과 매일 아침 생성되는 **AI 복습 학습지**로 매일 오전 8시에 10문항(수업 표현 빈칸 3 + 문법 패턴 3 + 내 실수 고치기 4) 퀴즈를 내는 반응형 웹앱. 기준 자료는 "전날 학습지"이고, 틀린 문항은 간격 반복(3일 → 7일)으로 다시 낸다.

- 배포: https://crimsontiger84.github.io/daily-english-quiz/ (`main`에 푸시하면 자동 배포)
- 저장소: https://github.com/Crimsontiger84/daily-english-quiz

## 역할

- **Claude Code (PM·개발 리드):** 자료에서 문항 추출, 퀴즈 엔진·UI 구현, Git·배포 관리.
- **Antigravity (UX 디자이너·기획):** `docs/specs/ui_ux_spec.md`에 UX·디자인 명세 작성. 스펙의 **변경:** 줄을 채워 커밋하면 Claude Code가 구현에 반영한다.

## 구조

```
index.html                    진입점
src/main.js                   화면 전환(홈·퀴즈·결과·복습 노트·기록 저장 설정)
src/engine/                   quiz.js(세트 생성) · grade.js(채점) · store.js(localStorage·간격 반복) · logsync.js(구글 시트 전송)
src/components/               QuizCard · ProgressBar · ResultModal · ReviewNote
src/styles.css                디자인 토큰 + 전체 스타일
docs/data/study.json          문항 데이터(수업 PDF + 수업 분석 노트 + 학습지)
docs/specs/                   quiz_flow.md(구현 기준) · data_rules.md(문항 추출 규칙) · ui_ux_spec.md(Antigravity)
scripts/check_data.py         데이터 규격 검사
private/quiz-log.gs           구글 시트 Apps Script 원본(연동 키 포함, git 제외)
.github/workflows/deploy.yml  GitHub Pages 배포
```

## 자료 위치 (모두 읽기 전용)

- AI 복습 학습지: Drive 폴더 `1WrAVDd9wrozGXp2sfjyxG6CUhifNaELs` ("AI 영어복습"). `D:\study\english-review`의 예약 작업이 월·화·수·금 05:50, 목 05:20에 만든다.
- Aartie 수업 PDF: Drive 폴더 `1HztYUjwVJSz2VJB_I4AFdpas8rJeqYTA`.
- 수업 분석 노트(내 실수 표)·TOP7: `D:\study\english-review\data\analysis\`, `data\TOP7.md`.
- 그 프로젝트의 파일과 Drive 자료는 수정·이동·삭제하지 않는다.

## 규칙

- 빌드 도구 없음(이 PC에 Node 없음). Vanilla JS ES 모듈만 쓴다.
- 로컬 실행: `python -m http.server 8765` 후 http://localhost:8765 (ES 모듈이라 파일을 직접 열면 동작하지 않는다).
- 문항 데이터는 `docs/specs/data_rules.md`를 따라 만들고 `python scripts/check_data.py --check`를 통과시킨다. 문항 id는 바꾸지 않는다(복습 일정이 id에 묶여 있다).
- 매일 07:10 예약 작업 `english-quiz-update`("영어 퀴즈 자료 갱신")가 새 자료를 반영해 푸시한다.
- 구글 시트 기록(12/8~ 새 퀴즈): 시트 `14Lpsp59kOdGtZ7AVCKln82OQEjHV51bzZztP_EeYwUg`(「Daily English Quiz 기록 (12/8 개편 · 수업·학습지 퀴즈)」). 기록을 보내는 Apps Script는 이전 퀴즈 시트 `10WaORaSqHZyukHCQZZDGqy8nXEMUkAau17gTmpnPpRc`(이전 기록 보관용)에 붙어 있고, `TARGET_ID`로 새 시트에 쓴다. 원본 `private/quiz-log.gs`에는 연동 키가 있으므로 키나 연동 링크를 저장소·문서·채팅에 적지 않는다. 스크립트를 고치면 Apps Script 편집기에 반영하고, 배포 관리에서 두 웹 앱 배포를 새 버전으로 올린다.
- 노션 학습 기록(12/8~): 「Daily English Quiz 학습 기록 (12/8~ 수업·학습지 퀴즈)」 https://app.notion.com/p/4305d750ba6c816890bbe402760b3768 — 사용자가 "채점 결과 복사" 내용을 붙여 주면 "시험 기록" 아래 최신이 맨 위에 오도록 추가한다. 이전 퀴즈 페이지(4145d750ba6c812699bccc8bf0702f5f)는 보관용이라 고치지 않는다.
- 데이터 구조나 문항 유형을 바꾸면 `docs/specs/quiz_flow.md`를 같이 고친다.
- 보고는 간결하게: 바뀐 파일, 실행할 명령, 다음 단계 순으로.
