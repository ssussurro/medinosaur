const TERMS = window.MEDICAL_TERMS;
const STORAGE_KEY = "goldenbell-medical-quiz-v1";
const DEFAULT_WEIGHT = 3;

const elements = {
  totalText: document.querySelector("#totalText"),
  meaningText: document.querySelector("#meaningText"),
  questionMeta: document.querySelector("#questionMeta"),
  answerForm: document.querySelector("#answerForm"),
  answerInput: document.querySelector("#answerInput"),
  submitButton: document.querySelector("#submitButton"),
  skipButton: document.querySelector("#skipButton"),
  dontKnowButton: document.querySelector("#dontKnowButton"),
  showButton: document.querySelector("#showButton"),
  feedback: document.querySelector("#feedback"),
  attemptsText: document.querySelector("#attemptsText"),
  accuracyText: document.querySelector("#accuracyText"),
  streakText: document.querySelector("#streakText"),
  wrongText: document.querySelector("#wrongText"),
  priorityList: document.querySelector("#priorityList"),
  resetButton: document.querySelector("#resetButton"),
  modeButtons: [...document.querySelectorAll("[data-mode]")]
};

let state = loadState();
let current = null;
let answered = false;

function loadState() {
  const fallback = {
    mode: "all",
    session: { attempts: 0, correct: 0, wrong: 0, streak: 0 },
    progress: {}
  };

  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!stored || typeof stored !== "object") return fallback;
    return {
      ...fallback,
      ...stored,
      session: { ...fallback.session, ...(stored.session || {}) },
      progress: stored.progress || {}
    };
  } catch {
    return fallback;
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function ensureProgress(item) {
  if (!state.progress[item.id]) {
    state.progress[item.id] = {
      weight: DEFAULT_WEIGHT,
      correct: 0,
      wrong: 0,
      seen: 0
    };
  }
  return state.progress[item.id];
}

function normalizeAnswer(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");
}

function normalizeMeaning(value) {
  return String(value || "").replace(/[\s,，.()]/g, "");
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function acceptedAnswers(item) {
  const meaningKey = normalizeMeaning(item.meaning);
  const sameMeaningTerms = TERMS
    .filter((candidate) => normalizeMeaning(candidate.meaning) === meaningKey)
    .flatMap((candidate) => [candidate.term, ...(candidate.aliases || [])]);

  return unique([item.term, ...(item.aliases || []), ...sameMeaningTerms]);
}

function isCorrect(input, item) {
  const normalizedInput = normalizeAnswer(input);
  return acceptedAnswers(item).some((answer) => normalizeAnswer(answer) === normalizedInput);
}

function candidatesForMode() {
  const all = TERMS.map((item) => ({ item, progress: ensureProgress(item) }));
  if (state.mode === "wrong") {
    const wrongItems = all.filter(({ progress }) => progress.wrong > 0);
    return wrongItems.length ? wrongItems : all;
  }
  if (state.mode === "heavy") {
    const heavyItems = all.filter(({ progress }) => progress.weight > DEFAULT_WEIGHT);
    return heavyItems.length ? heavyItems : all;
  }
  return all;
}

function pickWeighted() {
  const candidates = candidatesForMode();
  const totalWeight = candidates.reduce((sum, { progress }) => sum + progress.weight, 0);
  let target = Math.random() * totalWeight;

  for (const candidate of candidates) {
    target -= candidate.progress.weight;
    if (target <= 0) return candidate.item;
  }

  return candidates[candidates.length - 1].item;
}

function renderQuestion() {
  current = pickWeighted();
  const progress = ensureProgress(current);
  progress.seen += 1;
  answered = false;
  saveState();

  elements.meaningText.textContent = current.meaning;
  elements.questionMeta.textContent = `#${current.id} · 노출점수 ${progress.weight} · ${modeLabel(state.mode)}`;
  elements.answerInput.value = "";
  elements.answerInput.disabled = false;
  elements.submitButton.textContent = "채점";
  hideFeedback();
  renderStats();
  elements.answerInput.focus();
}

function modeLabel(mode) {
  if (mode === "wrong") return "오답";
  if (mode === "heavy") return "집중";
  return "전체";
}

function showFeedback(kind, message) {
  elements.feedback.hidden = false;
  elements.feedback.className = `feedback ${kind}`;
  elements.feedback.innerHTML = message;
}

function hideFeedback() {
  elements.feedback.hidden = true;
  elements.feedback.className = "feedback";
  elements.feedback.textContent = "";
}

function answerText(item) {
  const answers = acceptedAnswers(item);
  const extras = answers.filter((answer) => normalizeAnswer(answer) !== normalizeAnswer(item.term));
  const extraText = extras.length ? `<br><span>인정: ${extras.join(", ")}</span>` : "";
  return `정답: <strong>${item.term}</strong>${extraText}`;
}

function gradeAnswer(input) {
  if (!current || answered) {
    renderQuestion();
    return;
  }

  const progress = ensureProgress(current);
  const before = progress.weight;
  state.session.attempts += 1;
  answered = true;
  elements.answerInput.disabled = true;
  elements.submitButton.textContent = "다음";

  if (isCorrect(input, current)) {
    state.session.correct += 1;
    state.session.streak += 1;
    progress.correct += 1;
    progress.weight = Math.max(1, progress.weight - 1);
    showFeedback(
      "is-correct",
      `정답. 노출점수 ${before} → ${progress.weight}`
    );
  } else {
    state.session.wrong += 1;
    state.session.streak = 0;
    progress.wrong += 1;
    progress.weight = Math.min(30, progress.weight + 3);
    showFeedback(
      "is-wrong",
      `오답. ${answerText(current)}<br>노출점수 ${before} → ${progress.weight}`
    );
  }

  saveState();
  renderStats();
}

function markDontKnow() {
  if (!current || answered) return;
  const progress = ensureProgress(current);
  const before = progress.weight;
  state.session.attempts += 1;
  state.session.wrong += 1;
  state.session.streak = 0;
  progress.wrong += 1;
  progress.weight = Math.min(30, progress.weight + 3);
  answered = true;
  elements.answerInput.disabled = true;
  elements.submitButton.textContent = "다음";
  showFeedback("is-wrong", `${answerText(current)}<br>노출점수 ${before} → ${progress.weight}`);
  saveState();
  renderStats();
}

function showAnswer() {
  if (!current) return;
  answered = true;
  elements.answerInput.disabled = true;
  elements.submitButton.textContent = "다음";
  showFeedback("", answerText(current));
}

function renderStats() {
  const { attempts, correct, wrong, streak } = state.session;
  const accuracy = attempts ? Math.round((correct / attempts) * 100) : 0;
  elements.totalText.textContent = `${TERMS.length}문항`;
  elements.attemptsText.textContent = attempts;
  elements.accuracyText.textContent = `${accuracy}%`;
  elements.streakText.textContent = streak;
  elements.wrongText.textContent = wrong;

  elements.modeButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.mode === state.mode);
  });

  renderPriorityList();
}

function renderPriorityList() {
  const ranked = TERMS
    .map((item) => ({ item, progress: ensureProgress(item) }))
    .filter(({ progress }) => progress.wrong > 0 || progress.weight > DEFAULT_WEIGHT)
    .sort((a, b) => {
      if (b.progress.weight !== a.progress.weight) return b.progress.weight - a.progress.weight;
      return b.progress.wrong - a.progress.wrong;
    })
    .slice(0, 8);

  if (!ranked.length) {
    elements.priorityList.innerHTML = `<li class="empty-list">아직 오답 없음</li>`;
    return;
  }

  elements.priorityList.innerHTML = ranked.map(({ item, progress }) => `
    <li>
      <div>
        <div class="priority-term">${item.term}</div>
        <div class="priority-meaning">${item.meaning}</div>
      </div>
      <div class="priority-weight">${progress.weight}</div>
    </li>
  `).join("");
}

elements.answerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  gradeAnswer(elements.answerInput.value);
});

elements.skipButton.addEventListener("click", renderQuestion);
elements.dontKnowButton.addEventListener("click", markDontKnow);
elements.showButton.addEventListener("click", showAnswer);

elements.modeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    state.mode = button.dataset.mode;
    saveState();
    renderStats();
    renderQuestion();
  });
});

elements.resetButton.addEventListener("click", () => {
  if (!confirm("학습 기록을 초기화할까?")) return;
  state = {
    mode: "all",
    session: { attempts: 0, correct: 0, wrong: 0, streak: 0 },
    progress: {}
  };
  saveState();
  renderQuestion();
});

if (!Array.isArray(TERMS) || TERMS.length !== 200) {
  showFeedback("is-wrong", "데이터 개수를 확인해야 해.");
} else {
  TERMS.forEach(ensureProgress);
  renderStats();
  renderQuestion();
}
