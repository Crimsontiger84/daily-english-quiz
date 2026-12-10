import { h } from "./components/dom.js";
import { ProgressBar } from "./components/ProgressBar.js";
import { QuizCard } from "./components/QuizCard.js";
import { ResultModal, resultPayload } from "./components/ResultModal.js";
import * as logsync from "./engine/logsync.js";
import { ReviewNote } from "./components/ReviewNote.js";
import { buildDailySet, todayKey, lessonDate, usableLesson, QUOTA } from "./engine/quiz.js";
import { prompt as promptOf } from "./components/ResultModal.js";
import * as store from "./engine/store.js";

const app = document.getElementById("app");
const today = todayKey(); // 학습일: 오전 8시에 바뀐다
const SET_VERSION = 7; // 문항 구성을 바꿀 때 올린다
let day; // {date, questions, answers: [{correct, your}], done}
let study = null; // docs/data/study.json (새 세트를 만들 때만 불러온다)

// 휴대폰 브라우저가 예전에 받아 둔 파일을 다시 쓰지 않도록 매번 새 주소로 받는다(12/10 옛 데이터로 출제된 문제).
async function loadJson(path) {
  const res = await fetch(`${path}?v=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return res.json();
}

// ── 구글 시트 기록 ─────────────────────────────────────────────
let logNote = ""; // 마지막 전송 결과(홈 화면에 표시)

function logStatusText() {
  if (!store.loadLogConfig()) return "기록 저장: 꺼짐";
  const waiting = store.loadOutbox().length;
  return `기록 저장: 구글 시트 연결됨${waiting ? ` · 대기 ${waiting}건` : ""}${logNote ? ` · ${logNote}` : ""}`;
}

function refreshLogStatus() {
  const el = document.getElementById("log-status");
  if (el) el.textContent = logStatusText();
}

// 못 보낸 기록을 순서대로 보낸다. 실패한 것은 남겨 두고 다음에 다시 시도한다.
async function flushOutbox() {
  const cfg = store.loadLogConfig();
  if (!cfg) return;
  for (const payload of store.loadOutbox()) {
    try {
      const result = await logsync.send(cfg, payload);
      store.saveOutbox(store.loadOutbox().filter((p) => p.runId !== payload.runId));
      logNote = result === "saved" ? `${payload.date} 저장됨` : `${payload.date} 전송함`;
    } catch (err) {
      logNote = `전송 실패(${err.message}) — 다음에 다시 시도해요`;
      break;
    }
  }
  refreshLogStatus();
}

function queueLog() {
  const payload = resultPayload(day, store.deviceId());
  store.saveOutbox([...store.loadOutbox().filter((p) => p.runId !== payload.runId), payload]);
  return flushOutbox();
}

// 이 기기에 남아 있는 끝낸 퀴즈를 모두 보낸다(연결 전에 푼 것 포함). 이미 저장된 기록은 시트 쪽에서 걸러진다.
function queueAllDone() {
  const device = store.deviceId();
  const all = store.loadDoneDays().map((d) => resultPayload(d, device));
  const ids = new Set(all.map((p) => p.runId));
  store.saveOutbox([...store.loadOutbox().filter((p) => !ids.has(p.runId)), ...all]);
  return flushOutbox().then(() => all.length);
}

// 연동 링크를 주소 뒤에 붙여 열면(#log=…) 그 기기에 저장하고 주소에서 지운다.
function readSetupLink() {
  const m = location.hash.match(/^#log=(.+)$/);
  if (!m) return;
  const cfg = logsync.parseLink(decodeURIComponent(m[1]));
  if (cfg) store.saveLogConfig(cfg);
  history.replaceState(null, "", location.pathname + location.search);
}

// round 1 = 오늘의 퀴즈, 2~ = "한 세트 더". 저장 키는 day.<학습일> / day.<학습일>#<round>
function makeSet(round = 1, exclude = []) {
  store.migrateSrs(today);
  const set = buildDailySet(today, study, {
    recentIds: store.recentSrcIds(), seenIds: store.seenSrcIds(),
    dueKeys: store.dueKeys(today), scheduled: store.scheduledKeys(), exclude, round,
  });
  // 홈 화면에 "어떤 자료로 만든 퀴즈인지" 보여 준다: 기준 학습지 + 그 전에 있었던 가장 최근 수업
  const lastClass = study.lessons
    .filter((l) => l.kind === "class" && usableLesson(l, today)) // 지난주까지의 수업
    .sort((a, b) => lessonDate(b.id).localeCompare(lessonDate(a.id)))[0];
  const materials = [set.focus, lastClass?.title].filter(Boolean);
  const date = round > 1 ? `${today}#${round}` : today;
  const made = { ...set, date, round, materials, synced: study.syncedAt, v: SET_VERSION, answers: [], done: false };
  store.saveDay(made);
  return made;
}

async function init() {
  readSetupLink();
  flushOutbox();
  day = store.loadDay(today);
  // 아직 풀기 시작하지 않은 세트는, 문항 구성이나 데이터가 바뀌었으면 새로 만든다(아침 갱신 전에 열어 둔 경우 등).
  if (day && day.answers.length === 0) {
    study = await loadJson("docs/data/study.json");
    if (day.v !== SET_VERSION || day.synced !== study.syncedAt) day = null;
  }
  if (!day) {
    study ??= await loadJson("docs/data/study.json");
    day = makeSet(1);
  }
  showHome();
}

// 오늘 이미 푼(또는 푸는 중인) 모든 세트
function todaysSets() {
  const sets = [store.loadDay(today)].filter(Boolean);
  for (let n = 2; ; n++) {
    const d = store.loadDay(`${today}#${n}`);
    if (!d) return sets;
    sets.push(d);
  }
}

// 한 세트 더: 오늘 낸 문항을 빼고 같은 규칙으로 10문항을 새로 만든다.
async function startExtra() {
  const sets = todaysSets();
  const open = sets.find((d) => d.round > 1 && !d.done);
  if (open) { day = open; return showQuiz(); }
  study ??= await loadJson("docs/data/study.json");
  day = makeSet(sets.length + 1, sets.flatMap((d) => d.questions.map((q) => q.src)));
  showQuiz();
}

function show(...nodes) {
  app.replaceChildren(...nodes);
  window.scrollTo(0, 0);
}

function showHome() {
  day = store.loadDay(today) ?? day; // 추가 세트를 풀다가 돌아와도 홈은 오늘의 퀴즈 기준
  const extras = todaysSets().filter((d) => d.round > 1);
  const extraOpen = extras.find((d) => !d.done);
  const extraDone = extras.filter((d) => d.done);
  const answered = day.answers.length;
  const total = day.questions.length;
  const score = day.answers.filter((a) => a.correct).length;
  const reviewCount = store.loadReview().length;
  const reviewToday = day.questions.filter((q) => q.review).length;

  const cta = day.done
    ? h("button", { class: "btn btn--primary btn--big", type: "button", onclick: () => showResult() }, "오늘 결과 다시 보기")
    : h("button", { class: "btn btn--primary btn--big", type: "button", onclick: showQuiz }, answered ? `이어서 풀기 (${answered}/${total})` : "오늘의 퀴즈 시작");

  const lead = day.done
    ? `오늘 ${score} / ${total} 완료. 내일 오전 8시에 새 문제가 나와요.`
    : `수업 표현 ${QUOTA.cloze} · 문법 패턴 ${QUOTA.pattern} · 내 실수 고치기 ${QUOTA.fix}${reviewToday ? ` · 그중 복습 ${reviewToday}문항` : ""}`;

  show(h("section", { class: "home" },
    h("p", { class: "home__date" }, `${today} · 매일 오전 8시 갱신`),
    h("h1", { class: "home__title" }, "Daily English Quiz"),
    h("p", { class: "home__lead" }, lead),
    day.materials?.length ? h("p", { class: "home__materials" }, `오늘의 기준 자료: ${day.materials.join(" · ")}`) : null,
    h("div", { class: "stats" },
      h("div", { class: "stat" }, h("strong", {}, `${store.streak(today)}`), h("span", {}, "연속 학습일")),
      h("div", { class: "stat" }, h("strong", {}, `${reviewCount}`), h("span", {}, "복습 노트"))
    ),
    cta,
    day.done && h("button", { class: "btn btn--ghost btn--big", type: "button", onclick: startExtra },
      extraOpen ? `추가 세트 이어서 풀기 (${extraOpen.answers.length}/${extraOpen.questions.length})`
        : `한 세트 더 풀기 (다른 10문항${extraDone.length ? ` · 오늘 ${extraDone.length}세트 더 풀었어요` : ""})`),
    h("button", { class: "btn btn--ghost btn--big", type: "button", onclick: showReview }, "복습 노트"),
    h("button", { class: "linkbtn", type: "button", id: "log-status", onclick: showLogSettings }, logStatusText())
  ));
}

function showLogSettings(note) {
  const cfg = store.loadLogConfig();
  const input = h("input", { class: "input", type: "url", placeholder: "https://script.google.com/macros/s/…/exec?key=…", autocomplete: "off", autocapitalize: "off", spellcheck: false, "aria-label": "연동 링크" });
  const msg = h("p", { class: "view__lead", "aria-live": "polite" }, typeof note === "string" ? note : cfg ? "현재 연결되어 있어요. 퀴즈를 끝내면 결과가 자동으로 시트에 저장됩니다." : "아직 연결되지 않았어요.");

  const save = async () => {
    const next = logsync.parseLink(input.value);
    if (!next) { msg.textContent = "링크 형식이 맞지 않아요. script.google.com 으로 시작하고 ?key= 가 붙은 링크를 붙여 넣어 주세요."; return; }
    msg.textContent = "연결을 확인하는 중…";
    try {
      if (!(await logsync.test(next))) { msg.textContent = "연동 키가 맞지 않아요. 링크를 다시 확인해 주세요."; return; }
      store.saveLogConfig(next);
      input.value = "";
      const n = await queueAllDone();
      showLogSettings(`연결됐어요. 이 기기에 있던 결과 ${n}건을 보냈습니다. ${logNote}`);
    } catch {
      // 일부 브라우저는 확인 응답을 읽지 못한다. 저장은 하고, 테스트 전송으로 확인하게 한다.
      store.saveLogConfig(next);
      showLogSettings("링크를 저장했어요. 연결 확인 응답은 읽지 못했으니 아래 '테스트 기록 보내기'로 확인해 주세요.");
    }
  };

  // 시트에 실제로 한 줄이 써지는지 확인한다. 서버가 돌려준 오류를 그대로 보여 준다.
  const sendTest = async () => {
    msg.textContent = "테스트 기록을 보내는 중…";
    try {
      const result = await logsync.send(store.loadLogConfig(), {
        runId: `test-${Date.now()}`, date: today, device: "연결 테스트", score: 0, total: 0, items: [],
      });
      msg.textContent = result === "saved"
        ? "저장 확인됨. 시트의 '요약' 탭에 '연결 테스트' 줄이 생겼어요(지워도 됩니다)."
        : "보내긴 했지만 응답을 읽지 못했어요. 시트의 '요약' 탭에 '연결 테스트' 줄이 생겼는지 확인해 주세요.";
    } catch (err) {
      msg.textContent = `저장 실패: ${err.message}`;
    }
  };

  const resendAll = async () => {
    msg.textContent = "보내는 중…";
    const n = await queueAllDone();
    msg.textContent = n ? `결과 ${n}건을 보냈습니다. ${logNote}` : "이 기기에 끝낸 퀴즈 기록이 없어요. 오늘 퀴즈를 끝내면 자동으로 저장됩니다.";
  };

  show(h("section", { class: "view" },
    h("header", { class: "view__head" },
      h("button", { class: "btn btn--ghost btn--small", type: "button", onclick: showHome }, "← 홈"),
      h("h2", {}, "기록 저장 설정")
    ),
    h("p", { class: "view__lead" }, "퀴즈 결과를 내 구글 시트에 자동으로 저장합니다. 연동 링크는 이 기기에만 저장되고 다른 곳으로 보내지 않습니다."),
    msg,
    h("form", { class: "answer", onsubmit: (e) => { e.preventDefault(); save(); } },
      input,
      h("button", { class: "btn btn--primary", type: "submit" }, cfg ? "링크 바꾸기" : "연결하기")
    ),
    cfg && h("button", { class: "btn btn--ghost", type: "button", onclick: () => { store.saveLogConfig(null); logNote = ""; showLogSettings(); } }, "연결 끊기"),
    cfg && h("button", { class: "btn btn--ghost", type: "button", onclick: sendTest }, "테스트 기록 보내기"),
    cfg && h("button", { class: "btn btn--ghost", type: "button", onclick: resendAll }, "지난 결과 모두 다시 보내기")
  ));
}

function reviewItem(q, your) {
  return {
    id: q.id, date: today, label: q.label, your, q,
    prompt: promptOf(q),
    answer: q.model ?? q.full,
    note: q.explain,
  };
}

function showQuiz() {
  const i = day.answers.length;
  const total = day.questions.length;
  if (i >= total) return finish();
  const q = day.questions[i];
  const bar = () => ProgressBar({ total, current: i, results: day.answers.map((a) => a.correct) });

  show(
    h("div", { class: "quiz__top" },
      h("button", { class: "btn btn--ghost btn--small", type: "button", onclick: showHome, "aria-label": "홈으로" }, "← 홈"),
      bar()
    ),
    QuizCard({
      q, index: i, total, isLast: i === total - 1,
      onAnswer: ({ correct, your }) => {
        day.answers.push({ correct, your });
        store.saveDay(day);
        store.updateSrs(q.srs, correct, today);
        if (!correct) store.addReview(reviewItem(q, your));
        else if (q.review) store.removeReviewBySrs(q.srs);
        app.querySelector(".progress").replaceWith(bar());
      },
      onNext: showQuiz,
    })
  );
}

function finish() {
  if (!day.done) {
    day.done = true;
    store.saveDay(day);
    store.recordResult(day.date, day.answers.filter((a) => a.correct).length, day.questions.length, day.questions.map((q) => q.src));
    queueLog(); // 연결돼 있으면 바로 전송, 아니면 연결될 때까지 보관
  }
  const finished = day;
  showHome();
  showResult(finished);
}

function showResult(d = day) {
  const modal = ResultModal({ day: d, streak: store.streak(today), onClose: () => {}, onReview: showReview });
  document.body.append(modal);
  modal.showModal();
}

function showReview() {
  show(ReviewNote({
    items: store.loadReview(),
    scheduled: store.scheduledCount(),
    onRemove: (id) => { store.removeReview(id); showReview(); },
    onBack: showHome,
    onRetry: () => showRetry(store.loadReview().filter((r) => r.q), 0, []),
  }));
}

// 복습 노트 다시 풀기: 맞히면 노트에서 빠진다. 오늘의 점수·간격 반복 일정에는 영향을 주지 않는다.
function showRetry(items, i, results) {
  if (i >= items.length) return showReview();
  const q = { ...items[i].q, review: true };
  const bar = () => ProgressBar({ total: items.length, current: i, results });
  show(
    h("div", { class: "quiz__top" },
      h("button", { class: "btn btn--ghost btn--small", type: "button", onclick: showReview }, "← 노트"),
      bar()
    ),
    QuizCard({
      q, index: i, total: items.length, isLast: i === items.length - 1,
      onAnswer: ({ correct, your }) => {
        results.push(correct);
        if (correct) store.removeReview(q.id);
        else store.addReview(reviewItem(items[i].q, your));
        app.querySelector(".progress").replaceWith(bar());
      },
      onNext: () => showRetry(items, i + 1, results),
    })
  );
}

// 휴대폰에서 탭을 열어 둔 채 다음 날 다시 보면 학습일이 바뀌었을 수 있다. 그때는 새로 불러온다.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && todayKey() !== today) location.reload();
});

init().catch((err) => {
  console.error(err);
  show(h("p", { class: "empty" }, "퀴즈 데이터를 불러오지 못했어요. 새로고침해 주세요."));
});
