import { h } from "./dom.js";
import { isExact, matchesAny, similarity } from "../engine/grade.js";

// 문항 1개. 답을 확정하면 onAnswer({correct, your})를 한 번 호출하고, 피드백 뒤 onNext로 넘어간다.
export function QuizCard({ q, index, total, isLast, onAnswer, onNext }) {
  const card = h("article", { class: "card" });
  const feedback = h("div", { class: "feedback", "aria-live": "polite" });
  const nextBtn = h("button", { class: "btn btn--primary", type: "button", onclick: onNext }, isLast ? "결과 보기" : "다음 문제");

  const head = h("header", { class: "card__head" },
    h("span", { class: "card__tags" },
      h("span", { class: `tag tag--${q.part}` }, q.label),
      q.review && h("span", { class: "tag tag--review" }, "복습")
    ),
    h("span", { class: "card__count" }, `${index + 1} / ${total}`)
  );

  function settle(correct, your, lines) {
    card.classList.add(correct ? "is-correct" : "is-wrong");
    feedback.replaceChildren(
      h("p", { class: "feedback__verdict" }, correct ? "정답이에요" : "아쉬워요"),
      ...lines,
      nextBtn
    );
    onAnswer({ correct, your });
    nextBtn.focus();
  }

  let body;

  if (q.type === "choice") {
    const buttons = q.choices.map((c) =>
      h("button", {
        class: "choice", type: "button",
        onclick: () => {
          buttons.forEach((b) => {
            b.disabled = true;
            if (b.textContent === q.answer) b.classList.add("is-answer");
          });
          const correct = c === q.answer;
          if (!correct) buttons.find((b) => b.textContent === c).classList.add("is-picked-wrong");
          settle(correct, c, [h("p", { class: "feedback__model" }, q.full), q.explain && h("p", { class: "feedback__note" }, q.explain)]);
        },
      }, c)
    );
    const long = q.choices.some((c) => c.length > 7);
    body = [
      q.ask && h("p", { class: "card__ask" }, q.ask),
      h("p", { class: `card__sentence ${q.strike ? "card__wrong" : ""}` }, q.text),
      q.ko && h("p", { class: "card__ko" }, q.ko),
      h("div", { class: `choices ${long ? "choices--stack" : ""} ${q.strike ? "choices--sentences" : ""}` }, buttons),
    ];
  } else if (q.type === "fix") {
    // 내 실수 고치기: 틀린 문장을 미리 넣어 두고, 틀린 곳만 고쳐서 제출한다.
    const input = h("textarea", { class: "input input--area", rows: 3, autocapitalize: "sentences", spellcheck: false, "aria-label": "고친 문장" });
    input.value = q.wrong;
    const hintBox = h("p", { class: "card__hint", hidden: true }, q.hint);
    const hintBtn = q.hint && h("button", { class: "btn btn--ghost", type: "button", onclick: () => { hintBox.hidden = false; hintBtn.hidden = true; } }, "힌트 보기");
    const submit = h("button", { class: "btn btn--primary", type: "submit" }, "확인");
    const lines = () => [h("p", { class: "feedback__model" }, q.model), q.explain && h("p", { class: "feedback__note" }, q.explain)];
    const form = h("form", {
      class: "answer",
      onsubmit: (e) => {
        e.preventDefault();
        const your = input.value.trim();
        if (!your) { input.focus(); return; }
        input.readOnly = true;
        submit.hidden = true;
        if (hintBtn) hintBtn.hidden = true;
        if (matchesAny(your, [q.model, ...q.accept])) return settle(true, your, lines());
        if (isExact(your, q.wrong)) return settle(false, your, lines()); // 고치지 않고 그대로 낸 경우
        // 정답과 다르게 고쳤다면, 같은 뜻의 올바른 문장일 수 있으니 직접 판정한다.
        feedback.replaceChildren(
          h("p", { class: "feedback__label" }, "모범 답안"),
          ...lines(),
          h("p", { class: "feedback__note" }, "모범 답안과 다르게 고쳤어요. 틀린 곳을 바르게 고쳤다면 맞은 것으로 하세요."),
          h("div", { class: "judge" },
            h("button", { class: "btn btn--ok", type: "button", onclick: () => settle(true, your, lines()) }, "맞게 고쳤어요"),
            h("button", { class: "btn btn--no", type: "button", onclick: () => settle(false, your, lines()) }, "틀렸어요")
          )
        );
      },
    }, input, hintBox, h("div", { class: "answer__actions" }, hintBtn, submit));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
    });
    body = [
      h("p", { class: "card__ask" }, "틀린 곳을 찾아 바르게 고쳐 쓰세요."),
      h("p", { class: "card__sentence card__wrong" }, q.wrong),
      h("p", { class: "card__ko" }, q.ko),
      form,
    ];
    queueMicrotask(() => input.focus({ preventScroll: true }));
  } else if (q.type === "cloze") {
    // 빈칸 채우기: 정답이 여러 단어면 단어마다 칸을 따로 만들고, 칸 너비를 단어 길이에 맞춘다(take on → 긴 칸 + 짧은 칸).
    const words = q.answer.trim().split(/\s+/);
    const at = q.full.indexOf(q.answer);
    const before = at >= 0 ? q.full.slice(0, at) : "";
    const after = at >= 0 ? q.full.slice(at + q.answer.length) : "";
    const blanks = words.map((w, i) =>
      h("input", {
        class: "blank", type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: false,
        enterKeyHint: i === words.length - 1 ? "done" : "next",
        size: Math.max(2, w.length), style: `width: ${Math.max(2, w.length) + 1.2}ch`,
        "aria-label": `빈칸 ${i + 1} / ${words.length}`,
      })
    );
    const sentence = h("p", { class: "card__sentence card__cloze" }, before.trimEnd(), " ");
    blanks.forEach((b, i) => sentence.append(b, i < blanks.length - 1 ? " " : ""));
    sentence.append(after.startsWith(" ") || after === "" || /^[.,!?;:)'’]/.test(after) ? "" : " ", after);

    const hintBox = h("p", { class: "card__hint", hidden: true }, q.hint);
    const hintBtn = q.hint && h("button", { class: "btn btn--ghost", type: "button", onclick: () => { hintBox.hidden = false; hintBtn.hidden = true; } }, "힌트 보기");
    const submit = h("button", { class: "btn btn--primary", type: "submit" }, "확인");
    const form = h("form", {
      class: "answer",
      onsubmit: (e) => {
        e.preventDefault();
        const your = blanks.map((b) => b.value.trim()).filter(Boolean).join(" ");
        const empty = blanks.find((b) => !b.value.trim());
        if (empty) { empty.focus(); return; } // 모든 칸을 채워야 제출된다(모르면 아무 단어나 써서 제출)
        blanks.forEach((b) => { b.readOnly = true; });
        submit.hidden = true;
        if (hintBtn) hintBtn.hidden = true;
        settle(matchesAny(your, [q.answer, ...(q.accept ?? [])]), your, [
          h("p", { class: "feedback__model" }, q.full),
          q.explain && h("p", { class: "feedback__note" }, q.explain),
        ]);
      },
    }, hintBox, h("div", { class: "answer__actions" }, hintBtn, submit));

    // 스페이스·엔터로 다음 칸, 빈 칸에서 백스페이스로 앞 칸. 마지막 칸에서 엔터는 제출.
    blanks.forEach((b, i) => b.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if ((e.key === " " || e.key === "Enter") && i < blanks.length - 1) { e.preventDefault(); blanks[i + 1].focus(); }
      else if (e.key === "Enter") { e.preventDefault(); form.requestSubmit(); }
      else if (e.key === "Backspace" && !b.value && i > 0) { e.preventDefault(); blanks[i - 1].focus(); }
    }));
    // 휴대폰에서 두 단어를 한 칸에 붙여 쓴 경우: 공백 뒤 내용을 다음 칸으로 넘긴다.
    blanks.forEach((b, i) => b.addEventListener("input", () => {
      if (i < blanks.length - 1 && /\s/.test(b.value)) {
        const [head, ...rest] = b.value.split(/\s+/);
        b.value = head;
        blanks[i + 1].value = rest.join(" ") + blanks[i + 1].value;
        blanks[i + 1].focus();
        blanks[i + 1].dispatchEvent(new Event("input")); // 남은 단어를 그다음 칸들로 계속 넘긴다
      }
    }));

    body = [
      words.length > 1 && h("p", { class: "card__ask" }, `빈칸 ${words.length}개 — 한 칸에 한 단어씩`),
      sentence,
      h("p", { class: "card__ko" }, q.ko),
      form,
    ];
    queueMicrotask(() => blanks[0].focus({ preventScroll: true }));
  } else {
    const isCloze = q.type === "cloze";
    const input = isCloze
      ? h("input", { class: "input", type: "text", placeholder: "빈칸에 들어갈 표현", autocomplete: "off", autocapitalize: "off", spellcheck: false, enterKeyHint: "done", "aria-label": "빈칸 답" })
      : h("textarea", { class: "input input--area", rows: 3, placeholder: "영어로 써 보세요", autocapitalize: "sentences", spellcheck: false, "aria-label": "영작 답" });
    const hintBox = h("p", { class: "card__hint", hidden: true }, q.hint);
    const hintBtn = q.hint && h("button", { class: "btn btn--ghost", type: "button", onclick: () => { hintBox.hidden = false; hintBtn.hidden = true; } }, "힌트 보기");
    const submit = h("button", { class: "btn btn--primary", type: "submit" }, "확인");

    const form = h("form", {
      class: "answer",
      onsubmit: (e) => {
        e.preventDefault();
        const your = input.value.trim();
        if (!your) { input.focus(); return; }
        input.readOnly = true;
        submit.hidden = true;
        if (hintBtn) hintBtn.hidden = true;

        if (isCloze) {
          settle(matchesAny(your, [q.answer, ...(q.accept ?? [])]), your, [
            h("p", { class: "feedback__model" }, q.full),
            h("p", { class: "feedback__note" }, q.explain),
          ]);
          return;
        }
        // 영작: 표현은 여러 가지가 맞을 수 있어 모범 답안과 비교한 뒤 스스로 판정한다.
        const pct = Math.round(similarity(your, q.model) * 100);
        const judge = (correct) => () => settle(correct, your, [
          h("p", { class: "feedback__model" }, q.model),
          q.explain && h("p", { class: "feedback__note" }, q.explain),
        ]);
        feedback.replaceChildren(
          h("p", { class: "feedback__label" }, "모범 답안"),
          h("p", { class: "feedback__model" }, q.model),
          h("p", { class: "feedback__note" }, `모범 답안과 겹치는 단어 ${pct}% · 뜻이 통하면 맞은 것으로 하세요.`),
          h("div", { class: "judge" },
            h("button", { class: "btn btn--ok", type: "button", onclick: judge(true) }, "맞았어요"),
            h("button", { class: "btn btn--no", type: "button", onclick: judge(false) }, "다시 볼래요")
          )
        );
      },
    }, input, hintBox, h("div", { class: "answer__actions" }, hintBtn, submit));

    // 한 줄 영작은 Enter로 제출(줄바꿈은 Shift+Enter)
    if (!isCloze) input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
    });

    body = isCloze
      ? [h("p", { class: "card__sentence" }, q.text), h("p", { class: "card__ko" }, q.ko), form]
      : [h("p", { class: "card__prompt" }, q.ko), form];
    queueMicrotask(() => input.focus({ preventScroll: true }));
  }

  card.append(head, ...body.filter(Boolean), feedback, q.from ? h("p", { class: "card__from" }, `출처: ${q.from}`) : "");
  return card;
}
