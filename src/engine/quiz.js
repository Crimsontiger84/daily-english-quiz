// 하루 10문항 세트 생성기. 같은 "학습일"에는 항상 같은 세트가 나온다(날짜 시드). 학습일은 오전 8시에 바뀐다.
// 자료: docs/data/study.json — Aartie 수업 PDF + AI 복습 학습지에서 뽑은 문항(최근 한 달)
// 구성(쉬운 것 → 어려운 것): 수업 표현 빈칸 3 · 문법 패턴 빈칸 3 · 내 실수 고치기 4(객관식: 바르게 고친 문장 고르기)
// 기준 자료: "전날 학습지" — 오늘 날짜보다 앞선 가장 최근 AI 복습 학습지. 오늘 아침 새로 생긴 자료는 다음 날 퀴즈에 쓴다.
// 수업 자료는 지난주 수업까지만(이번 주 수업은 다음 주부터).
// 출제 순서: ① 복습할 때가 된 문항(하루 최대 3개) ② 전날 학습지 문항(유형별 절반, 무작위)
//           ③ 나머지는 최근 한 달 자료 중 안 본 문항을 무작위로 ④ 그래도 모자라면 본 문항·전날 학습지 문항으로 채운다
// "한 세트 더"(round 2~)는 같은 규칙으로 다른 문항을 낸다(오늘 이미 낸 문항은 exclude로 뺀다).

const RESET_HOUR = 8;
const MAX_REVIEW = 3;
const FOCUS_SHARE = 0.5; // 전날 학습지에서 내는 비율(유형별, 올림)
const WINDOW_DAYS = 31; // 이보다 오래된 자료는 새 문항으로 내지 않는다(복습은 예외)
export const QUOTA = { cloze: 3, pattern: 3, fix: 4 };
export const ORDER = ["cloze", "pattern", "fix"];
export const LABEL = { cloze: "수업 표현 · 빈칸", pattern: "문법 패턴 · 빈칸", fix: "내 실수 고치기" };

function seededRandom(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rnd) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function todayKey(now = new Date()) {
  const d = new Date(now.getTime() - RESET_HOUR * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function shiftDate(dateKey, days) {
  const d = new Date(`${dateKey}T12:00:00`);
  d.setDate(d.getDate() + days);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// "review-2026-12-08" / "2026-12-02" → "2026-12-08" / "2026-12-02"
export const lessonDate = (lessonId) => lessonId.slice(-10);

// 중요도(2026-12-21 사용자 요청: 수업 메인과 내 실수 위주로).
// 1 = 메인(오늘의 표현·문법·수업 중 교정·내 실수) → 주로 출제 / 2 = 보조(기사 Useful Expression 등) → 1이 모자랄 때만
// 3 = 참고용(기사 단어·More Words·지나가듯 나온 단어) → 출제·복습 안 함. level이 없는 예전 문항은 실수=1, 나머지=2로 본다.
export const levelOf = (it) => it.level ?? (it.type === "fix" ? 1 : 2);

// 그 주 월요일(YYYY-MM-DD)
export function weekStart(dateKey) {
  const d = new Date(`${dateKey}T12:00:00`);
  return shiftDate(dateKey, -((d.getDay() + 6) % 7));
}

// 수업 자료(수업 PDF·수업 분석 노트)는 지난주 수업까지만 쓴다. 이번 주 수업은 아직 복습 학습지로 다루기 전이다(2026-12-10 사용자 요청).
// 복습 학습지는 기존대로 오늘 이전 것까지.
export function usableLesson(lesson, date) {
  if (!lesson) return false;
  return lesson.kind === "class" ? lessonDate(lesson.id) < weekStart(date) : lessonDate(lesson.id) < date;
}

function parseCloze(sentence) {
  const m = sentence.match(/\{\{(.+?)\}\}/);
  return {
    // 기록·복습 노트용 표시: 단어마다 그 길이만큼 밑줄(take on → "____ __")
    text: sentence.replace(/\{\{(.+?)\}\}/, (_, a) => a.trim().split(/\s+/).map((w) => "_".repeat(Math.max(2, w.length))).join(" ")),
    answer: m[1],
    full: sentence.replace(/\{\{(.+?)\}\}/, "$1"),
  };
}

export function toQuestion(item, lesson, review = false, rnd = Math.random) {
  const base = {
    id: `q-${item.id}`, src: item.id, srs: `item:${item.id}`, part: item.type, label: LABEL[item.type],
    review, ko: item.ko, explain: item.tip, topic: item.topic, from: lesson?.title ?? "",
  };
  if (item.type === "fix") {
    // 내 실수 고치기(2026-12-10~): 내가 쓴 틀린 문장을 보여 주고, 바르게 고친 문장을 4개 중에서 고른다.
    if (item.distractors?.length >= 3) {
      return {
        ...base, type: "choice", strike: true, wrong: item.wrong,
        ask: "내가 쓴 문장이에요. 바르게 고친 문장을 고르세요.", text: item.wrong,
        choices: shuffle([item.answer, ...item.distractors.slice(0, 3)], rnd), answer: item.answer, full: item.answer,
      };
    }
    // 오답 보기가 아직 없는 문항만 예전처럼 직접 고쳐 쓴다.
    return { ...base, type: "fix", wrong: item.wrong, model: item.answer, accept: item.accept ?? [], hint: item.tip };
  }
  const c = parseCloze(item.sentence);
  // 빈칸 정답과 같은 자리에 들어갈 수 있는 다른 정답은, 문장 전체 비교용으로 바꿔 둔다.
  return {
    ...base, type: "cloze", ...c, accept: item.accept ?? [],
    hint: item.type === "pattern"
      ? `패턴: ${item.topic}`
      : `첫 글자: ${c.answer.trim().split(/\s+/).map((w) => `${w[0]}(${w.length})`).join(" · ")}`,
  };
}

// study: {lessons, items}. opts: recentIds(최근 5일), seenIds(지금까지 본 것), dueKeys(오래된 순), scheduled(복습 예약 전부)
export function buildDailySet(date, study, { recentIds = [], seenIds = [], dueKeys = [], scheduled = [], exclude = [], round = 1 } = {}) {
  const rnd = seededRandom(round > 1 ? `${date}#${round}` : date);
  const lessons = new Map(study.lessons.map((l) => [l.id, l]));
  const byId = new Map(study.items.map((it) => [it.id, it]));
  const idOf = (k) => k.slice(k.indexOf(":") + 1);

  // ① 복습: 오래 기다린 것부터, 지금 데이터에 남아 있는 것만, 하루 최대 3개
  const excluded = new Set(exclude);
  const chosen = dueKeys
    .filter((k) => k.startsWith("item:") && byId.has(idOf(k)) && !excluded.has(idOf(k)) && levelOf(byId.get(idOf(k))) <= 2)
    .slice(0, MAX_REVIEW);
  const reviewIds = new Set(chosen.map(idOf));
  const blocked = new Set([...recentIds, ...scheduled.map(idOf), ...exclude]); // 최근에 냈거나 복습 대기 중인 것은 새 문항으로 안 낸다
  const seen = new Set(seenIds);
  const since = shiftDate(date, -WINDOW_DAYS);
  // 오늘 날짜의 자료는 아직 공부 전이므로 제외한다(전날까지의 자료만).
  const inWindow = (it) => lessonDate(it.lesson) >= since && usableLesson(lessons.get(it.lesson), date);
  const focus = focusLesson(study, date);

  const picked = { cloze: [], pattern: [], fix: [] };
  const usedTopics = new Set(); // 같은 표현·패턴이 하루에 두 번 나오지 않게
  const take = (it, review) => {
    const topic = `${it.type}:${it.topic}`;
    if (picked[it.type].some((p) => p.item.id === it.id) || usedTopics.has(topic)) return false;
    picked[it.type].push({ item: it, review });
    usedTopics.add(topic);
    return true;
  };
  for (const id of reviewIds) take(byId.get(id), true);

  const fresh = study.items.filter((it) => inWindow(it) && !blocked.has(it.id) && !reviewIds.has(it.id) && levelOf(it) <= 2);
  const isFocus = (it) => focus && it.lesson === focus.id;
  const main = (list) => list.filter((it) => levelOf(it) === 1);
  const support = (list) => list.filter((it) => levelOf(it) === 2);
  // 같은 목록 안에서는 메인(1)을 먼저, 보조(2)는 뒤에
  const byLevel = (list) => [...main(list), ...support(list)];
  const focused = byLevel(shuffle(fresh.filter(isFocus), rnd));
  const others = shuffle(fresh.filter((it) => !isFocus(it)), rnd);
  const unseen = main(others.filter((it) => !seen.has(it.id))); // 최근 한 달 메인 중 무작위
  const again = main(others.filter((it) => seen.has(it.id)));
  const supportPool = byLevel([...support(others.filter((it) => !seen.has(it.id))), ...support(others.filter((it) => seen.has(it.id)))]);
  const fallback = byLevel(shuffle(study.items.filter((it) => !reviewIds.has(it.id) && !excluded.has(it.id) && levelOf(it) <= 2 && usableLesson(lessons.get(it.lesson), date)), rnd)); // 자료가 너무 적을 때만

  // ② 전날 학습지: 유형별 정원의 절반(올림)까지, 메인 문항만
  const share = (type) => Math.ceil(QUOTA[type] * FOCUS_SHARE);
  for (const type of ORDER) {
    for (const it of main(focused)) {
      if (picked[type].length >= share(type)) break;
      if (it.type === type) take(it, false);
    }
  }
  // ③ 나머지: 메인(안 본 최근 자료 무작위 → 본 자료 → 전날 학습지) → 보조 → 그 밖의 자료
  const fill = (type, quota) => {
    for (const list of [unseen, again, main(focused), supportPool, support(focused), fallback]) {
      for (const it of list) {
        if (picked[type].length >= quota) return;
        if (it.type === type) take(it, false);
      }
    }
  };
  for (const type of ORDER) fill(type, QUOTA[type]);
  // 어떤 유형이 모자라면 다른 유형으로 10문항을 채운다.
  const total = () => ORDER.reduce((n, t) => n + picked[t].length, 0);
  for (const type of ORDER) if (total() < 10) fill(type, picked[type].length + (10 - total()));

  const questions = ORDER.flatMap((type) => picked[type].map(({ item, review }) => toQuestion(item, lessons.get(item.lesson), review, rnd)));
  return { date, questions, focus: focus?.title ?? null };
}

// 기준이 되는 "전날 학습지": 오늘보다 앞선 날짜의 학습지 중 가장 최근 것(주말·휴일엔 마지막 학습지)
export function focusLesson(study, date) {
  return study.lessons
    .filter((l) => l.kind === "review" && lessonDate(l.id) < date)
    .sort((a, b) => lessonDate(b.id).localeCompare(lessonDate(a.id)))[0] ?? null;
}
