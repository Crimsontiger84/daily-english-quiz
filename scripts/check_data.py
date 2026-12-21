"""퀴즈 데이터(docs/data/study.json) 규격 검사.

study.json 은 Aartie 수업 PDF 와 AI 영어복습 학습지에서 뽑은 문항 모음이다.
  lessons: [{id, title, kind: class|review, fileId, topics}]
  items:   cloze/pattern → sentence({{빈칸}} 정확히 1개), fix → wrong/answer/distractors(오답 보기 3개)
           공통: id, lesson, type, topic, ko, tip, level(1 메인·2 보조·3 참고용), accept(선택)

사용법:
  python scripts/check_data.py           # 요약
  python scripts/check_data.py --check   # 오류가 있으면 종료 코드 1
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "docs" / "data" / "study.json"
BLANK = re.compile(r"\{\{.+?\}\}")
TYPES = {"cloze", "pattern", "fix"}


def norm(s):
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9' ]", " ", s.lower().replace("’", "'"))).strip()


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    lessons = {l["id"]: l for l in data["lessons"]}
    errors = []
    for l in data["lessons"]:
        if not re.fullmatch(r"(review-)?\d{4}-\d{2}-\d{2}", l["id"]):
            errors.append(f"lesson {l['id']}: id 형식 오류")
        for k in ("title", "kind", "fileId"):
            if not l.get(k):
                errors.append(f"lesson {l['id']}: {k} 없음")

    seen_ids, seen_text = set(), {}
    for it in data["items"]:
        iid = it.get("id", "?")
        if iid in seen_ids:
            errors.append(f"{iid}: id 중복")
        seen_ids.add(iid)
        if it.get("type") not in TYPES:
            errors.append(f"{iid}: type 오류 {it.get('type')}")
        if it.get("lesson") not in lessons:
            errors.append(f"{iid}: 없는 lesson {it.get('lesson')}")
        for k in ("topic", "ko", "tip"):
            if not it.get(k):
                errors.append(f"{iid}: {k} 없음")
        lv = it.get("level")
        if lv not in (1, 2, 3):
            errors.append(f"{iid}: level 은 1(메인)·2(보조)·3(참고용) 중 하나여야 함")
        elif it.get("type") == "fix" and lv != 1:
            errors.append(f"{iid}: fix(내 실수)는 level 1 이어야 함")
        if not isinstance(it.get("accept", []), list):
            errors.append(f"{iid}: accept 는 배열이어야 함")
        if it.get("type") == "fix":
            if not it.get("wrong") or not it.get("answer"):
                errors.append(f"{iid}: wrong/answer 없음")
            elif norm(it["wrong"]) == norm(it["answer"]):
                errors.append(f"{iid}: wrong 과 answer 가 같음")
            ds = it.get("distractors")
            if not isinstance(ds, list) or len(ds) != 3 or not all(isinstance(x, str) and x.strip() for x in ds):
                errors.append(f"{iid}: distractors 는 문장 3개여야 함 (객관식 오답 보기)")
            else:
                taken = {norm(it["answer"]), norm(it.get("wrong", ""))} | {norm(a) for a in it.get("accept", [])}
                if len({norm(x) for x in ds}) != 3:
                    errors.append(f"{iid}: distractors 끼리 같음")
                if any(norm(x) in taken for x in ds):
                    errors.append(f"{iid}: distractors 가 answer/accept/wrong 과 같음")
            text = it.get("answer", "")
        else:
            s = it.get("sentence", "")
            if len(BLANK.findall(s)) != 1:
                errors.append(f"{iid}: sentence 에 {{{{ }}}} 빈칸이 정확히 1개여야 함")
            text = BLANK.sub(lambda m: m.group(0)[2:-2], s)
        key = norm(text)
        if key in seen_text:
            errors.append(f"{iid}: {seen_text[key]} 와 같은 문장")
        seen_text[key] = iid

    by_type = Counter(it["type"] for it in data["items"])
    by_lesson = Counter(it["lesson"] for it in data["items"])
    by_level = Counter(it.get("level") for it in data["items"])
    print(f"자료 {len(lessons)}개, 문항 {len(data['items'])}개 ({', '.join(f'{t} {by_type[t]}' for t in sorted(TYPES))})")
    print(f"중요도: 메인 {by_level[1]} · 보조 {by_level[2]} · 참고용(출제 안 함) {by_level[3]}")
    for lid in sorted(lessons, key=lambda x: x[-10:]):
        print(f"  {lessons[lid]['title']}: {by_lesson[lid]}문항")
    for e in errors:
        print("ERROR", e)
    if errors and "--check" in sys.argv:
        sys.exit(1)
    if not errors:
        print("OK")


if __name__ == "__main__":
    main()
