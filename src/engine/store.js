// localStorage 래퍼. 저장이 막힌 환경(사생활 보호 모드 등)에서도 앱은 메모리로 계속 동작한다.

const PREFIX = "deq.v2.";
const memory = {};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : (memory[key] ?? fallback);
  } catch {
    return memory[key] ?? fallback;
  }
}

function write(key, value) {
  memory[key] = value;
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* 메모리에만 유지 */ }
}

export function addDays(dateKey, n) {
  const d = new Date(`${dateKey}T12:00:00`);
  d.setDate(d.getDate() + n);
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const loadDay = (date) => read(`day.${date}`, null);
export const saveDay = (day) => write(`day.${day.date}`, day);

// 이 기기에 저장된, 끝까지 푼 날의 기록 전부(날짜순)
export function loadDoneDays() {
  const days = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k.startsWith(`${PREFIX}day.`)) continue;
      const d = JSON.parse(localStorage.getItem(k));
      if (d?.done && d.answers?.length === d.questions?.length) days.push(d);
    }
  } catch { /* 저장소를 못 읽으면 빈 목록 */ }
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

// history: [{date, score, total, srcIds}] 최신순, 최대 60일
export const loadHistory = () => read("history", []);
export function recordResult(date, score, total, srcIds) {
  const rest = loadHistory().filter((h) => h.date !== date);
  write("history", [{ date, score, total, srcIds }, ...rest].slice(0, 60));
}

// 지금까지 이 기기에서 푼 문항(최근 60일 기록 기준)
export const seenSrcIds = () => loadHistory().flatMap((h) => h.srcIds);

export function recentSrcIds(days = 5) {
  return loadHistory().slice(0, days).flatMap((h) => h.srcIds);
}

export function streak(today) {
  const done = new Set(loadHistory().map((h) => h.date));
  let day = done.has(today) ? today : addDays(today, -1); // 오늘 아직 안 풀었으면 어제까지의 연속 기록
  let n = 0;
  while (done.has(day)) { n++; day = addDays(day, -1); }
  return n;
}

// ── 간격 반복(SRS)
// 틀리면 3일 뒤에 다시 나온다. 복습에서 맞히면 7일 뒤 한 번 더, 그것도 맞히면 졸업한다.
// 복습에서 또 틀리면 다시 3일 뒤(다음 날로 당겨지지 않는다).
const INTERVALS = [3, 7];
const SRS_VERSION = 3;
export const loadSrs = () => read("srs", {});
export function updateSrs(key, correct, today) {
  const srs = loadSrs();
  const cur = srs[key];
  if (!correct) srs[key] = { box: 0, due: addDays(today, INTERVALS[0]) };
  else if (cur) {
    const box = cur.box + 1;
    if (box >= INTERVALS.length) delete srs[key];
    else srs[key] = { box, due: addDays(today, INTERVALS[box]) };
  }
  write("srs", srs);
}
// 저장 형식이 바뀔 때 한 번만 정리한다.
// v3(2026-12): 노션 일기·구동사 퀴즈를 수업·학습지 퀴즈로 바꾸면서, 예전 문항의 복습 일정과 복습 노트를 지운다.
export function migrateSrs() {
  if (read("srsVersion", 1) >= SRS_VERSION) return;
  const srs = loadSrs();
  for (const k of Object.keys(srs)) if (!k.startsWith("item:")) delete srs[k];
  write("srs", srs);
  write("review", loadReview().filter((r) => r.q?.srs?.startsWith("item:")));
  write("srsVersion", SRS_VERSION);
}
// 복습할 때가 된 항목. 오래 기다린 것부터.
export function dueKeys(today) {
  return Object.entries(loadSrs())
    .filter(([, v]) => v.due <= today)
    .sort((a, b) => a[1].due.localeCompare(b[1].due) || a[0].localeCompare(b[0]))
    .map(([k]) => k);
}
// 복습 일정이 잡혀 있는 모든 항목(아직 때가 안 된 것 포함)
export const scheduledKeys = () => Object.keys(loadSrs());
export function scheduledCount() {
  return Object.keys(loadSrs()).length;
}

// ── 구글 시트 기록 연동. logConfig: {url, key} | null, outbox: 아직 못 보낸 기록들
export const loadLogConfig = () => read("logConfig", null);
export const saveLogConfig = (cfg) => write("logConfig", cfg);
export const loadOutbox = () => read("outbox", []);
export const saveOutbox = (list) => write("outbox", list.slice(-30));
export function deviceId() {
  let id = read("device", null);
  if (!id) {
    id = Math.random().toString(36).slice(2, 8);
    write("device", id);
  }
  return id;
}

// ── 복습 노트: 틀린 문항(문항 전체를 저장해 다시 풀 수 있게 한다). 같은 문항은 최신 기록 하나만.
export const loadReview = () => read("review", []);
export function addReview(item) {
  write("review", [item, ...loadReview().filter((r) => r.id !== item.id)].slice(0, 200));
}
// 같은 표현을 다른 유형의 문항으로 맞힌 경우에도 노트에서 뺀다.
export function removeReviewBySrs(srsKey) {
  write("review", loadReview().filter((r) => r.q?.srs !== srsKey));
}
export function removeReview(id) {
  write("review", loadReview().filter((r) => r.id !== id));
}
