(function () {
  "use strict";

  // State
  let mode = "home"; // "home" | "quiz" | "result"
  let deck = [];     // array of question objects (original order on Start, shuffled on Replay)
  let currentIndex = 0;
  let userAnswers = {}; // question.id -> selected key ("A" | "B" | "C")
  let activeWordEl = null;

  // DOM refs
  const screenHome = document.getElementById("screenHome");
  const screenQuiz = document.getElementById("screenQuiz");
  const screenResult = document.getElementById("screenResult");

  const qCounterEl = document.getElementById("qCounter");
  const progressFillEl = document.getElementById("progressFill");
  const scoreCorrectEl = document.getElementById("scoreCorrect");
  const scoreWrongEl = document.getElementById("scoreWrong");

  const qImageEl = document.getElementById("qImage");
  const sentenceBoxEl = document.getElementById("sentenceBox");
  const sentenceTextEl = document.getElementById("sentenceText");
  const explainBoxEl = document.getElementById("explainBox");
  const optionsRowEl = document.getElementById("optionsRow");

  const btnBack = document.getElementById("btnBack");
  const btnNext = document.getElementById("btnNext");
  const btnReplay = document.getElementById("btnReplay");
  const btnHome = document.getElementById("btnHome");
  const btnSound = document.getElementById("btnSound");
  const btnStart = document.getElementById("btnStart");
  const btnResultReplay = document.getElementById("btnResultReplay");
  const btnResultHome = document.getElementById("btnResultHome");

  const resCorrectEl = document.getElementById("resCorrect");
  const resWrongEl = document.getElementById("resWrong");
  const resPercentEl = document.getElementById("resPercent");
  const resMessageEl = document.getElementById("resMessage");

  const wordPopupEl = document.getElementById("wordPopup");
  const wpWordEl = document.getElementById("wpWord");
  const wpIpaEl = document.getElementById("wpIpa");
  const wpPosEl = document.getElementById("wpPos");
  const wpViEl = document.getElementById("wpVi");
  const fwCanvas = document.getElementById("fireworksCanvas");
  let checkingPending = false;

  // ================= FIREWORKS ANIMATION (ON CORRECT ANSWER) =================
  let fwParticles = [];
  let fwRafId = null;

  function launchFireworks() {
    if (!fwCanvas) return;
    const ctx = fwCanvas.getContext("2d");
    const rect = fwCanvas.getBoundingClientRect();
    fwCanvas.width = Math.max(1, Math.floor(rect.width));
    fwCanvas.height = Math.max(1, Math.floor(rect.height));

    const colors = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899", "#06b6d4", "#facc15"];
    const centers = [
      { x: fwCanvas.width * 0.25, y: fwCanvas.height * 0.32 },
      { x: fwCanvas.width * 0.50, y: fwCanvas.height * 0.24 },
      { x: fwCanvas.width * 0.75, y: fwCanvas.height * 0.34 }
    ];

    centers.forEach(function (c, bIdx) {
      const count = 34;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.18;
        const speed = 2.4 + Math.random() * 5.2;
        fwParticles.push({
          x: c.x,
          y: c.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          size: 3 + Math.random() * 3.5,
          color: colors[(i + bIdx * 3) % colors.length],
          alpha: 1,
          decay: 0.015 + Math.random() * 0.012
        });
      }
    });

    if (fwRafId) return;
    function step() {
      ctx.clearRect(0, 0, fwCanvas.width, fwCanvas.height);
      for (let i = fwParticles.length - 1; i >= 0; i--) {
        const p = fwParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.11; // gentle gravity
        p.vx *= 0.985;
        p.alpha -= p.decay;
        if (p.alpha <= 0) {
          fwParticles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (fwParticles.length > 0) {
        fwRafId = requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, fwCanvas.width, fwCanvas.height);
        fwRafId = null;
      }
    }
    fwRafId = requestAnimationFrame(step);
  }

  // Fisher-Yates shuffle (preserves each question object and its exact answer)
  function shuffleDeck(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    // Ensure shuffled order differs from original order
    if (arr.length > 1 && arr.every(function (q, idx) { return q.id === list[idx].id; })) {
      const first = arr.shift();
      arr.push(first);
    }
    return arr;
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function calcScores() {
    let correct = 0;
    let wrong = 0;
    deck.forEach(function (q) {
      const ans = userAnswers[q.id];
      if (!ans) return;
      if (ans === q.answer) correct++;
      else wrong++;
    });
    return { correct: correct, wrong: wrong, answered: correct + wrong };
  }

  function updateHeader() {
    const scores = calcScores();
    scoreCorrectEl.textContent = scores.correct;
    scoreWrongEl.textContent = scores.wrong;

    if (mode === "quiz") {
      qCounterEl.textContent = "QUESTION " + pad2(currentIndex + 1) + "/" + pad2(deck.length);
      progressFillEl.style.width = (((currentIndex + 1) / deck.length) * 100) + "%";
    } else if (mode === "result") {
      qCounterEl.textContent = "COMPLETED 10/10";
      progressFillEl.style.width = "100%";
    } else {
      qCounterEl.textContent = "QUESTION 00/10";
      progressFillEl.style.width = "0%";
    }
  }

  function showScreen(targetMode) {
    mode = targetMode;
    closeWordPopup();
    window.PSUAudio.stopVoice();
    screenHome.classList.toggle("active", mode === "home");
    screenQuiz.classList.toggle("active", mode === "quiz");
    screenResult.classList.toggle("active", mode === "result");
    updateHeader();
    updateFooterButtons();
  }

  function updateFooterButtons() {
    if (mode === "quiz") {
      btnBack.disabled = currentIndex === 0;
      btnNext.disabled = false;
      btnNext.textContent = currentIndex === deck.length - 1 ? "FINISH ✓" : "NEXT →";
      btnReplay.disabled = false;
    } else if (mode === "result") {
      btnBack.disabled = true;
      btnNext.disabled = true;
      btnNext.textContent = "NEXT →";
      btnReplay.disabled = false;
    } else {
      btnBack.disabled = true;
      btnNext.disabled = true;
      btnNext.textContent = "NEXT →";
      btnReplay.disabled = false;
    }
  }

  // Tokenize sentence while strictly preserving exact text, spacing, and punctuation
  function renderSentenceTokens(sentence) {
    sentenceTextEl.innerHTML = "";
    const tokenRe = /(a\.m\.|p\.m\.|100°C|7:30|o'clock|[A-Za-z]+|[0-9]+)/gi;
    let lastIdx = 0;
    let match;
    while ((match = tokenRe.exec(sentence)) !== null) {
      if (match.index > lastIdx) {
        sentenceTextEl.appendChild(document.createTextNode(sentence.slice(lastIdx, match.index)));
      }
      const rawToken = match[0];
      const key = rawToken.toLowerCase();
      const span = document.createElement("span");
      span.className = "word-token";
      span.textContent = rawToken;
      span.setAttribute("role", "button");
      span.setAttribute("tabindex", "0");
      span.setAttribute("data-vocab-key", key);
      span.addEventListener("click", function (ev) {
        ev.stopPropagation();
        openWordPopup(key, span);
      });
      span.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openWordPopup(key, span);
        }
      });
      sentenceTextEl.appendChild(span);
      lastIdx = tokenRe.lastIndex;
    }
    if (lastIdx < sentence.length) {
      sentenceTextEl.appendChild(document.createTextNode(sentence.slice(lastIdx)));
    }
  }

  function renderQuestion() {
    closeWordPopup();
    checkingPending = false;
    window.PSUAudio.stopAll();
    sentenceBoxEl.classList.remove("speaking");

    const q = deck[currentIndex];
    qImageEl.src = q.image;
    qImageEl.alt = "Illustration for: " + q.sentence;

    renderSentenceTokens(q.sentence);

    const selected = userAnswers[q.id] || null;
    const isAnswered = !!selected;

    // Render 3 fixed options A, B, C (NO speaker icon on options)
    optionsRowEl.innerHTML = "";
    window.PSU_OPTIONS.forEach(function (opt) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "opt-card";
      btn.setAttribute("data-opt", opt.key);
      if (isAnswered) {
        btn.disabled = true;
        if (opt.key === q.answer) btn.classList.add("correct");
        else if (opt.key === selected) btn.classList.add("wrong");
      }

      const left = document.createElement("span");
      left.className = "opt-left";
      left.innerHTML = '<span class="opt-key">' + opt.key + '</span><span>' + opt.label + '</span>';

      btn.appendChild(left);
      btn.addEventListener("click", function () {
        if (userAnswers[q.id] || checkingPending) return; // locked after click
        selectAnswer(q, opt.key);
      });
      optionsRowEl.appendChild(btn);
    });

    // Render explanation if already answered
    if (isAnswered) {
      const isRight = selected === q.answer;
      explainBoxEl.className = "explain-box show " + (isRight ? "good" : "bad");
      explainBoxEl.innerHTML =
        (isRight ? "✅ Chính xác! " : "❌ Chưa đúng! Đáp án đúng là " + q.answer + ". " + getOptionLabel(q.answer) + ". ") +
        q.explanation +
        '<span class="explain-rule">📌 ' + window.PSU_CATEGORY_INFO[q.answer] + "</span>";
    } else {
      explainBoxEl.className = "explain-box";
      explainBoxEl.innerHTML = "";
    }

    updateHeader();
    updateFooterButtons();
  }

  function getOptionLabel(key) {
    const found = window.PSU_OPTIONS.find(function (o) { return o.key === key; });
    return found ? found.label : key;
  }

  function selectAnswer(q, chosenKey) {
    checkingPending = true;
    const isRight = chosenKey === q.answer;
    const optObj = window.PSU_OPTIONS.find(function (o) { return o.key === chosenKey; });
    const qId = q.id;

    // Disable option buttons while option MP3 plays
    optionsRowEl.querySelectorAll(".opt-card").forEach(function (b) { b.disabled = true; });

    function finalizeCheck() {
      checkingPending = false;
      // Ensure user is still on the same question
      if (mode !== "quiz" || !deck[currentIndex] || deck[currentIndex].id !== qId) return;
      userAnswers[qId] = chosenKey;
      renderQuestion();
      if (isRight) {
        launchFireworks();
      } else {
        window.PSUAudio.playEffect("wrong");
      }
    }

    // Play clicked option MP3 FIRST, then evaluate right/wrong
    if (optObj && optObj.audio) {
      window.PSUAudio.playVoice(optObj.audio, null, finalizeCheck);
    } else {
      finalizeCheck();
    }
  }

  function playCurrentSentence() {
    if (mode !== "quiz") return;
    const q = deck[currentIndex];
    window.PSUAudio.playVoice(
      q.audio,
      function () { sentenceBoxEl.classList.add("speaking"); },
      function () { sentenceBoxEl.classList.remove("speaking"); }
    );
  }

  // ================= WORD POPUP (NO SPEAKER ICON) =================
  function openWordPopup(key, anchorEl) {
    const entry = window.PSU_VOCAB[key];
    if (!entry) return;

    if (activeWordEl) activeWordEl.classList.remove("active-word");
    activeWordEl = anchorEl;
    activeWordEl.classList.add("active-word");

    wpWordEl.textContent = entry.word;
    wpIpaEl.textContent = entry.ipa;
    wpPosEl.textContent = entry.pos;
    wpViEl.textContent = entry.vi;

    // Show first to measure dimensions, then position cleanly without covering the sentence
    wordPopupEl.classList.add("show");
    const rect = anchorEl.getBoundingClientRect();
    const popRect = wordPopupEl.getBoundingClientRect();
    const margin = 10;

    let left = rect.left + rect.width / 2 - popRect.width / 2;
    left = Math.max(margin, Math.min(window.innerWidth - popRect.width - margin, left));

    // Prefer placing above the word if space allows; otherwise below the word
    let top = rect.top - popRect.height - 10;
    if (top < margin) {
      top = rect.bottom + 10;
    }
    if (top + popRect.height > window.innerHeight - margin) {
      top = window.innerHeight - popRect.height - margin;
    }

    wordPopupEl.style.left = Math.round(left) + "px";
    wordPopupEl.style.top = Math.round(top) + "px";

    // Automatically pronounce clicked word via Kokoro Bella MP3
    window.PSUAudio.playVoice(entry.audio);
  }

  function closeWordPopup() {
    wordPopupEl.classList.remove("show");
    if (activeWordEl) {
      activeWordEl.classList.remove("active-word");
      activeWordEl = null;
    }
  }

  document.addEventListener("click", function (ev) {
    if (!wordPopupEl.classList.contains("show")) return;
    if (wordPopupEl.contains(ev.target)) return;
    if (ev.target.classList && ev.target.classList.contains("word-token")) return;
    closeWordPopup();
  });

  // ================= NAVIGATION ACTIONS =================
  function startLesson(shuffled) {
    deck = shuffled ? shuffleDeck(window.PSU_QUESTIONS) : window.PSU_QUESTIONS.slice();
    currentIndex = 0;
    userAnswers = {};
    showScreen("quiz");
    renderQuestion();
    playCurrentSentence();
  }

  function finishLesson() {
    const scores = calcScores();
    const pct = Math.round((scores.correct / deck.length) * 100);
    resCorrectEl.textContent = scores.correct;
    resWrongEl.textContent = scores.wrong;
    resPercentEl.textContent = pct + "%";
    if (pct >= 90) {
      resMessageEl.textContent = "Xuất sắc! Em đã nắm rất vững 3 cách dùng thì Hiện tại đơn!";
    } else if (pct >= 70) {
      resMessageEl.textContent = "Làm tốt lắm! Em hãy bấm REPLAY để luyện tập thêm nhé!";
    } else {
      resMessageEl.textContent = "Cố lên nhé! Em hãy bấm REPLAY để ôn lại Habit, Schedule và Fact!";
    }
    showScreen("result");
  }

  // Event Listeners
  btnStart.addEventListener("click", function () { startLesson(false); });
  btnReplay.addEventListener("click", function () { startLesson(true); });
  btnResultReplay.addEventListener("click", function () { startLesson(true); });
  btnHome.addEventListener("click", function () { showScreen("home"); });
  btnResultHome.addEventListener("click", function () { showScreen("home"); });

  btnBack.addEventListener("click", function () {
    if (mode !== "quiz" || currentIndex <= 0) return;
    currentIndex--;
    renderQuestion();
    playCurrentSentence();
  });

  btnNext.addEventListener("click", function () {
    if (mode !== "quiz") return;
    if (currentIndex < deck.length - 1) {
      currentIndex++;
      renderQuestion();
      playCurrentSentence();
    } else {
      finishLesson();
    }
  });

  sentenceBoxEl.addEventListener("click", function (ev) {
    if (ev.target && ev.target.classList && ev.target.classList.contains("word-token")) return;
    playCurrentSentence();
  });

  btnSound.addEventListener("click", function () {
    const nowOn = window.PSUAudio.setEnabled(!window.PSUAudio.isEnabled());
    btnSound.classList.toggle("sound-on", nowOn);
    btnSound.textContent = nowOn ? "SOUND ON" : "SOUND OFF";
  });

  // Clickable Home overview cards pronounce Habit / Schedule / Fact
  document.querySelectorAll(".use-card[data-audio]").forEach(function (card) {
    card.addEventListener("click", function () {
      window.PSUAudio.playVoice(card.getAttribute("data-audio"));
    });
  });

  // Init Home
  deck = window.PSU_QUESTIONS.slice();
  showScreen("home");
})();
