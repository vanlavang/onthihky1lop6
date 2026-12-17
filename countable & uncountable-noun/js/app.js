(function () {
  "use strict";

  let mode = "home"; // "home" | "quiz" | "result"
  let currentEx = null;
  let deck = [];
  let currentIdx = 0;
  let reviewMode = false;
  let pendingMcChoice = null;
  let scrambleChosen = []; // indices into q.tokens
  let activeWordEl = null;

  let shuffledOptsMap = {};
  function getDisplayOpts(q) {
    if (q.type !== "mc") return q.opts;
    if (!shuffledOptsMap[q.id]) {
      const copy = q.opts.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
      }
      shuffledOptsMap[q.id] = copy;
    }
    return shuffledOptsMap[q.id];
  }

  // Global question index map (1..58)
  const GLOBAL_NUM = {};
  let gCounter = 1;
  (window.TOBE_EXERCISES || []).forEach(function (ex) {
    ex.questions.forEach(function (q) { GLOBAL_NUM[q.id] = gCounter++; });
  });
  const TOTAL_ALL = gCounter - 1; // 58

  // DOM
  const screenHome = document.getElementById("screenHome");
  const screenQuiz = document.getElementById("screenQuiz");
  const screenResult = document.getElementById("screenResult");
  const homeExGrid = document.getElementById("homeExGrid");

  const exTitleHead = document.getElementById("exTitleHead");
  const qCounterEl = document.getElementById("qCounter");
  const progressFillEl = document.getElementById("progressFill");
  const scoreCorrectEl = document.getElementById("scoreCorrect");
  const scoreWrongEl = document.getElementById("scoreWrong");

  const qImageEl = document.getElementById("qImage");
  const ruleChipEl = document.getElementById("ruleChip");
  const qBoxEl = document.getElementById("qBox");
  const qSentenceEl = document.getElementById("qSentence");
  const feedbackBoxEl = document.getElementById("feedbackBox");
  const answerAreaEl = document.getElementById("answerArea");

  const btnHome = document.getElementById("btnHome");
  const btnReplay = document.getElementById("btnReplay");
  const btnSound = document.getElementById("btnSound");
  const btnBack = document.getElementById("btnBack");
  const btnNext = document.getElementById("btnNext");
  const btnReviewWrong = document.getElementById("btnReviewWrong");
  const btnResultReplay = document.getElementById("btnResultReplay");
  const btnResultHome = document.getElementById("btnResultHome");

  const wordPopupEl = document.getElementById("wordPopup");
  const wpWordEl = document.getElementById("wpWord");
  const wpIpaEl = document.getElementById("wpIpa");
  const wpPosEl = document.getElementById("wpPos");
  const wpViEl = document.getElementById("wpVi");

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function normText(str) {
    return (str || "")
      .replace(/[\u2018\u2019`]/g, "'")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[.!?]+$/g, "")
      .toLowerCase();
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    if (a.length > 1 && a.every(function (x, i) { return x.id === arr[i].id; })) {
      a.push(a.shift());
    }
    return a;
  }

  function lookupVocab(raw) {
    const clean = (raw || "").replace(/[\u2018\u2019]/g, "'").replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "").toLowerCase();
    if (!clean) return null;
    const dict = window.TOBE_VOCAB || {};
    if (dict[clean]) return dict[clean];
    const cands = [];
    if (clean.endsWith("'s") && clean.length > 2) cands.push(clean.slice(0, -2));
    if (clean.endsWith("ies") && clean.length > 4) cands.push(clean.slice(0, -3) + "y");
    if (clean.endsWith("es") && clean.length > 3) { cands.push(clean.slice(0, -2)); cands.push(clean.slice(0, -1)); }
    if (clean.endsWith("s") && !clean.endsWith("ss") && clean.length > 2) cands.push(clean.slice(0, -1));
    if (clean.endsWith("ing") && clean.length > 4) { cands.push(clean.slice(0, -3)); cands.push(clean.slice(0, -3) + "e"); }
    for (let i = 0; i < cands.length; i++) {
      if (dict[cands[i]]) return dict[cands[i]];
    }
    return null;
  }

  function openWordPopup(rawWord, anchorEl, explicitAudio) {
    const entry = lookupVocab(rawWord);
    const clean = (rawWord || "").replace(/[\u2018\u2019]/g, "'").trim();
    if (!entry && !explicitAudio) return;

    if (activeWordEl) activeWordEl.classList.remove("active-word");
    activeWordEl = anchorEl;
    activeWordEl.classList.add("active-word");

    const audioSrc = explicitAudio || (entry ? entry.audio : null);
    wpWordEl.textContent = entry ? entry.word : clean;
    wpIpaEl.textContent = entry ? (entry.ipa || "") : "";
    wpPosEl.textContent = entry ? (entry.pos || "") : "";
    wpViEl.textContent = entry ? entry.vi : "";

    wordPopupEl.classList.add("show");
    const rect = anchorEl.getBoundingClientRect();
    const popRect = wordPopupEl.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - popRect.width / 2;
    left = Math.max(10, Math.min(window.innerWidth - popRect.width - 10, left));
    let top = rect.top - popRect.height - 10;
    if (top < 10) top = rect.bottom + 10;
    if (top + popRect.height > window.innerHeight - 10) top = window.innerHeight - popRect.height - 10;
    wordPopupEl.style.left = Math.round(left) + "px";
    wordPopupEl.style.top = Math.round(top) + "px";

    if (audioSrc) window.ToBeAudio.playVoice(audioSrc);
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

  function linkifyPlain(text) {
    // Support single-letter words (a, I), accented words (cafés), contractions, possessives (Mai's), and hyphenated words
    return text.replace(/(<[^>]+>)|(\([A-D]\))|\b([A-Za-zÀ-ÿ](?:[A-Za-zÀ-ÿ'\u2019-]*[A-Za-zÀ-ÿ])?)\b/g, function (full, tag, optLbl, word) {
      if (tag) return tag;
      if (optLbl) return optLbl;
      if (!word) return full;
      if (!lookupVocab(word)) return full;
      const safe = word.replace(/['\u2019]/g, "\\'");
      return '<span class="word-token" data-w="' + safe + '">' + word + '</span>';
    });
  }

  function bindWordTokens(container) {
    container.querySelectorAll(".word-token").forEach(function (sp) {
      sp.addEventListener("click", function (ev) {
        ev.stopPropagation();
        openWordPopup(sp.textContent, sp);
      });
    });
  }

  function updateHeader() {
    const gStats = window.ToBeScoring.getGlobalStats();
    scoreCorrectEl.textContent = gStats.correct;
    scoreWrongEl.textContent = gStats.wrong;

    if (mode === "quiz" && currentEx) {
      const q = deck[currentIdx];
      exTitleHead.textContent = (reviewMode ? "[REVIEW CÂU SAI] " : "") + currentEx.shortTitle + " (" + (currentIdx + 1) + "/" + deck.length + ")";
      qCounterEl.textContent = "QUESTION " + pad2(GLOBAL_NUM[q.id]) + "/" + pad2(TOTAL_ALL);
      progressFillEl.style.width = (((currentIdx + 1) / deck.length) * 100) + "%";
    } else if (mode === "result" && currentEx) {
      exTitleHead.textContent = currentEx.shortTitle + " – Kết quả";
      qCounterEl.textContent = "DONE " + deck.length + "/" + deck.length;
      progressFillEl.style.width = "100%";
    } else {
      exTitleHead.textContent = "5 Bài tập · 48 Câu hỏi (Đếm được & Không đếm được)";
      qCounterEl.textContent = "DONE " + pad2(gStats.answered) + "/" + pad2(TOTAL_ALL);
      progressFillEl.style.width = gStats.percent + "%";
    }
  }

  function showScreen(target) {
    mode = target;
    closeWordPopup();
    window.ToBeAudio.stopAll();
    screenHome.classList.toggle("active", mode === "home");
    screenQuiz.classList.toggle("active", mode === "quiz");
    screenResult.classList.toggle("active", mode === "result");

    btnReplay.disabled = !currentEx || mode === "home";
    btnBack.disabled = mode !== "quiz" || currentIdx === 0;
    btnNext.disabled = mode !== "quiz";
    if (mode === "quiz") {
      btnNext.textContent = currentIdx === deck.length - 1 ? "FINISH ✓" : "NEXT →";
    } else {
      btnNext.textContent = "NEXT →";
    }

    if (mode === "home") renderHome();
    updateHeader();
  }

  function renderHome() {
    homeExGrid.innerHTML = "";
    window.TOBE_EXERCISES.forEach(function (ex) {
      const ids = ex.questions.map(function (q) { return q.id; });
      const st = window.ToBeScoring.getExerciseStats(ids);
      const card = document.createElement("div");
      card.className = "ex-card";
      card.innerHTML =
        '<img class="ex-card-img" src="' + ex.image + '" alt="' + ex.shortTitle + '" />' +
        '<div class="ex-card-body">' +
          '<div><h3>' + ex.shortTitle + '</h3><p>' + ex.rule + '</p></div>' +
          '<div class="ex-card-foot">' +
            '<span class="tag-pill ' + (st.correct === st.total ? "done" : "") + '">' +
              (st.answered > 0 ? st.correct + "/" + st.total + " đúng" : st.total + " câu") +
            '</span>' +
            '<span style="color:var(--primary);">Bắt đầu →</span>' +
          '</div>' +
        '</div>';
      card.addEventListener("click", function () { startExercise(ex, false); });
      homeExGrid.appendChild(card);
    });
  }

  function startExercise(ex, shuffled) {
    currentEx = ex;
    reviewMode = false;
    if (shuffled) {
      ex.questions.forEach(function (q) { delete shuffledOptsMap[q.id]; });
      window.ToBeScoring.resetExercise(ex.questions.map(function (q) { return q.id; }));
      deck = shuffleArray(ex.questions);
    } else {
      deck = ex.questions.slice();
    }
    currentIdx = 0;
    showScreen("quiz");
    renderQuestion();
  }

  function startReviewWrong() {
    if (!currentEx) return;
    const ids = currentEx.questions.map(function (q) { return q.id; });
    const st = window.ToBeScoring.getExerciseStats(ids);
    if (!st.wrongIds.length) return;
    reviewMode = true;
    deck = currentEx.questions.filter(function (q) { return st.wrongIds.indexOf(q.id) !== -1; });
    currentIdx = 0;
    showScreen("quiz");
    renderQuestion();
  }

  function getCorrectSentenceAudio(q) {
    return q.audioAns || q.audioFixed || q.audioQ;
  }

  function renderQuestion(keepAudio) {
    closeWordPopup();
    if (!keepAudio) window.ToBeAudio.stopAll();
    pendingMcChoice = null;
    scrambleChosen = [];

    const q = deck[currentIdx];
    const imgSrc = q.image || currentEx.image;
    qImageEl.src = imgSrc;
    qImageEl.classList.toggle("contain-img", imgSrc.indexOf("than-chu-es") !== -1);
    qImageEl.alt = currentEx.shortTitle;
    ruleChipEl.textContent = "📌 " + currentEx.rule;

    if (q.type === "error") {
      qSentenceEl.innerHTML = linkifyPlain(q.qHtml);
      bindWordTokens(qSentenceEl);
    } else if (q.type === "scramble") {
      qSentenceEl.textContent = q.q;
    } else {
      qSentenceEl.innerHTML = linkifyPlain(q.q);
      bindWordTokens(qSentenceEl);
    }

    qBoxEl.onclick = function (ev) {
      if (ev.target && ev.target.classList && ev.target.classList.contains("word-token")) return;
      window.ToBeAudio.playVoice(q.audioQ);
    };

    const answered = window.ToBeScoring.isAnswered(q.id);
    const savedAns = window.ToBeScoring.getAnswer(q.id);
    const isOk = window.ToBeScoring.getResult(q.id);

    // Feedback box (NO speaker icon)
    if (answered) {
      let msg = (isOk ? "✅ Chính xác! " : "❌ Chưa đúng! ") + q.exp;
      if (q.type === "error") msg = (isOk ? "✅ Chính xác! " : "❌ Chưa đúng! ") + "Đáp án: " + q.ans + " (" + q.fix + "). " + q.exp;
      if (q.type === "scramble" || q.type === "rewrite") {
        msg = (isOk ? "✅ Chính xác! " : "❌ Chưa đúng! Đáp án chuẩn: " + q.answerSentence + " — ") + q.exp;
      }
      if (q.type === "dual_rewrite") {
        msg = (isOk ? "✅ Chính xác! " : "❌ Chưa đúng! ") + "(–) " + q.negSentence + " | (?) " + q.qSentence + " — " + q.exp;
      }
      feedbackBoxEl.className = "feedback-box show " + (isOk ? "good" : "bad");
      feedbackBoxEl.innerHTML = '<span>' + msg + '</span>';
    } else {
      feedbackBoxEl.className = "feedback-box";
      feedbackBoxEl.innerHTML = "";
    }

    // Answer Area by question type
    answerAreaEl.innerHTML = "";

    if (q.type === "mc" || q.type === "error") {
      const grid = document.createElement("div");
      grid.className = "opts-grid";
      const optBtns = [];

      const actions = document.createElement("div");
      actions.className = "inline-actions";
      const chkBtn = document.createElement("button");
      chkBtn.type = "button";
      chkBtn.className = "f-btn success";
      chkBtn.id = "btnCheckMc";
      chkBtn.textContent = "✓ CHECK";
      chkBtn.disabled = true;

      const displayLetters = ["A", "B", "C", "D", "E", "F"];
      getDisplayOpts(q).forEach(function (pair, optIdx) {
        const key = pair[0], txt = pair[1];
        const dispLetter = q.type === "mc" ? (displayLetters[optIdx] || key) : key;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "opt-btn";
        btn.setAttribute("data-opt", key);
        if (answered) {
          btn.disabled = true;
          if (key === q.ans) btn.classList.add("correct");
          else if (key === savedAns) btn.classList.add("wrong");
        }
        const left = document.createElement("span");
        left.className = "opt-left";
        left.innerHTML = '<span class="opt-letter">' + dispLetter + '</span><span>' + txt + '</span>';

        btn.appendChild(left);
        btn.addEventListener("click", function () {
          if (window.ToBeScoring.isAnswered(q.id)) return;
          // Play option Kokoro Bella MP3 immediately on click
          window.ToBeAudio.playVoice(q.optAudios[key]);
          pendingMcChoice = key;
          optBtns.forEach(function (b) {
            b.classList.toggle("selected", b.getAttribute("data-opt") === key);
          });
          chkBtn.disabled = false;
        });
        optBtns.push(btn);
        grid.appendChild(btn);
      });

      chkBtn.addEventListener("click", function () {
        if (window.ToBeScoring.isAnswered(q.id) || !pendingMcChoice) return;
        const ok = pendingMcChoice === q.ans;
        window.ToBeScoring.record(q.id, pendingMcChoice, ok);
        renderQuestion(true);
        // Immediately pronounce the complete correct answer sentence MP3!
        window.ToBeAudio.playVoice(getCorrectSentenceAudio(q));
      });

      actions.appendChild(chkBtn);
      answerAreaEl.appendChild(grid);
      answerAreaEl.appendChild(actions);
    }

    else if (q.type === "scramble") {
      const zone = document.createElement("div");
      zone.className = "scramble-zone";
      zone.id = "scrambleZone";

      const bank = document.createElement("div");
      bank.className = "scramble-bank";

      function redrawScramble() {
        zone.innerHTML = "";
        if (answered) {
          const span = document.createElement("span");
          span.style.fontWeight = "800";
          span.style.fontSize = "1.08rem";
          span.style.color = isOk ? "var(--success)" : "var(--danger)";
          span.textContent = savedAns || q.answerSentence;
          zone.appendChild(span);
        } else if (scrambleChosen.length === 0) {
          const hint = document.createElement("span");
          hint.style.color = "var(--muted)";
          hint.style.fontSize = "0.92rem";
          hint.textContent = "Bấm vào các thẻ từ bên dưới theo đúng thứ tự để ghép câu...";
          zone.appendChild(hint);
        } else {
          scrambleChosen.forEach(function (tokIdx, pos) {
            const c = document.createElement("button");
            c.type = "button";
            c.className = "chip in-zone";
            c.textContent = q.tokens[tokIdx];
            c.onclick = function () {
              scrambleChosen.splice(pos, 1);
              redrawScramble();
            };
            zone.appendChild(c);
          });
        }

        bank.innerHTML = "";
        q.tokens.forEach(function (tok, idx) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "chip" + (scrambleChosen.indexOf(idx) !== -1 || answered ? " used" : "");
          b.textContent = tok;
          b.disabled = answered || scrambleChosen.indexOf(idx) !== -1;
          b.onclick = function () {
            if (answered) return;
            const tAud = q.tokenAudios ? (Array.isArray(q.tokenAudios) ? q.tokenAudios[idx] : q.tokenAudios[tok]) : null;
            if (tAud) window.ToBeAudio.playVoice(tAud);
            scrambleChosen.push(idx);
            redrawScramble();
          };
          bank.appendChild(b);
        });
      }

      const actions = document.createElement("div");
      actions.className = "inline-actions";
      const chk = document.createElement("button");
      chk.type = "button";
      chk.className = "f-btn success";
      chk.textContent = "✓ CHECK";
      chk.disabled = answered;
      chk.onclick = function () {
        if (answered || scrambleChosen.length === 0) return;
        const built = scrambleChosen.map(function (i) { return q.tokens[i]; }).join(" ") + (q.punct || "");
        const nBuilt = normText(built);
        const validList = [normText(q.answerSentence)].concat((q.altAccepted || []).map(normText)).concat((q.accepted || []).map(normText));
        const ok = validList.indexOf(nBuilt) !== -1;
        window.ToBeScoring.record(q.id, built, ok);
        renderQuestion(true);
        window.ToBeAudio.playVoice(getCorrectSentenceAudio(q));
      };

      const clr = document.createElement("button");
      clr.type = "button";
      clr.className = "f-btn";
      clr.textContent = "↻ Xếp lại";
      clr.disabled = answered;
      clr.onclick = function () { scrambleChosen = []; redrawScramble(); };

      actions.appendChild(chk);
      actions.appendChild(clr);

      answerAreaEl.appendChild(zone);
      answerAreaEl.appendChild(bank);
      answerAreaEl.appendChild(actions);
      redrawScramble();
    }

    else if (q.type === "rewrite") {
      const wrap = document.createElement("div");
      wrap.className = "rewrite-wrap";
      const pref = document.createElement("span");
      pref.className = "rewrite-prefix";
      pref.textContent = q.prefix ? ("→ " + q.prefix) : "→";

      const inp = document.createElement("input");
      inp.type = "text";
      inp.className = "text-input" + (answered ? (isOk ? " correct" : " wrong") : "");
      inp.placeholder = q.placeholder || (q.prefix ? "Nhập phần tiếp theo hoặc cả câu bắt đầu bằng '" + q.prefix + "'..." : "Nhập câu viết lại hoàn chỉnh...");
      inp.value = answered ? (savedAns || "") : "";
      inp.disabled = answered;

      const chk = document.createElement("button");
      chk.type = "button";
      chk.className = "f-btn success";
      chk.textContent = "✓ CHECK";
      chk.disabled = answered;

      function submitRewrite() {
        if (window.ToBeScoring.isAnswered(q.id)) return;
        const raw = inp.value.trim();
        if (!raw) { inp.focus(); return; }
        const normAccepted = (q.accepted || []).map(normText);
        if (q.answerSentence) normAccepted.push(normText(q.answerSentence));
        const ok = normAccepted.indexOf(normText(raw)) !== -1 || (q.prefix && normAccepted.indexOf(normText(q.prefix + " " + raw)) !== -1);
        window.ToBeScoring.record(q.id, raw, ok);
        renderQuestion(true);
        window.ToBeAudio.playVoice(getCorrectSentenceAudio(q));
      }

      chk.onclick = submitRewrite;
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") submitRewrite(); });

      wrap.appendChild(pref);
      wrap.appendChild(inp);
      wrap.appendChild(chk);
      answerAreaEl.appendChild(wrap);
      if (!answered) setTimeout(function () { inp.focus(); }, 50);
    }

    else if (q.type === "dual_rewrite") {
      const wrap = document.createElement("div");
      wrap.className = "dual-rewrite-wrap";
      const savedObj = (savedAns && typeof savedAns === "object") ? savedAns : { neg: "", q: "", negOk: false, qOk: false };

      const rowNeg = document.createElement("div");
      rowNeg.className = "dual-row";
      const bNeg = document.createElement("span");
      bNeg.className = "dual-badge";
      bNeg.textContent = "(–) Phủ định";
      const inpNeg = document.createElement("input");
      inpNeg.type = "text";
      inpNeg.className = "text-input" + (answered ? (savedObj.negOk ? " correct" : " wrong") : "");
      inpNeg.placeholder = "Viết câu phủ định (don't / doesn't + V)...";
      inpNeg.value = answered ? (savedObj.neg || "") : "";
      inpNeg.disabled = answered;
      rowNeg.appendChild(bNeg);
      rowNeg.appendChild(inpNeg);

      const rowQ = document.createElement("div");
      rowQ.className = "dual-row";
      const bQ = document.createElement("span");
      bQ.className = "dual-badge";
      bQ.textContent = "(?) Nghi vấn";
      const inpQ = document.createElement("input");
      inpQ.type = "text";
      inpQ.className = "text-input" + (answered ? (savedObj.qOk ? " correct" : " wrong") : "");
      inpQ.placeholder = "Viết câu nghi vấn (Do / Does + S + V?)...";
      inpQ.value = answered ? (savedObj.q || "") : "";
      inpQ.disabled = answered;
      rowQ.appendChild(bQ);
      rowQ.appendChild(inpQ);

      const actions = document.createElement("div");
      actions.className = "inline-actions";
      const chk = document.createElement("button");
      chk.type = "button";
      chk.className = "f-btn success";
      chk.textContent = "✓ CHECK";
      chk.disabled = answered;

      function submitDual() {
        if (window.ToBeScoring.isAnswered(q.id)) return;
        const rawNeg = inpNeg.value.trim();
        const rawQ = inpQ.value.trim();
        if (!rawNeg) { inpNeg.focus(); return; }
        if (!rawQ) { inpQ.focus(); return; }
        const negOk = q.negAccepted.indexOf(normText(rawNeg)) !== -1;
        const qOk = q.qAccepted.indexOf(normText(rawQ)) !== -1;
        const ok = negOk && qOk;
        window.ToBeScoring.record(q.id, { neg: rawNeg, q: rawQ, negOk: negOk, qOk: qOk }, ok);
        renderQuestion(true);
        window.ToBeAudio.playVoice(getCorrectSentenceAudio(q));
      }

      chk.onclick = submitDual;
      inpNeg.addEventListener("keydown", function (e) { if (e.key === "Enter") inpQ.focus(); });
      inpQ.addEventListener("keydown", function (e) { if (e.key === "Enter") submitDual(); });

      actions.appendChild(chk);
      wrap.appendChild(rowNeg);
      wrap.appendChild(rowQ);
      wrap.appendChild(actions);
      answerAreaEl.appendChild(wrap);
      if (!answered) setTimeout(function () { inpNeg.focus(); }, 50);
    }

    btnBack.disabled = currentIdx === 0;
    btnNext.disabled = false;
    btnNext.textContent = currentIdx === deck.length - 1 ? "FINISH ✓" : "NEXT →";
    updateHeader();
  }

  function showResult() {
    const ids = currentEx.questions.map(function (q) { return q.id; });
    const st = window.ToBeScoring.getExerciseStats(ids);
    document.getElementById("resTitle").textContent = currentEx.shortTitle + " – KẾT QUẢ";
    document.getElementById("resTotal").textContent = st.total;
    document.getElementById("resCorrect").textContent = st.correct;
    document.getElementById("resWrong").textContent = st.wrong;
    document.getElementById("resPercent").textContent = st.percent + "%";
    btnReviewWrong.style.display = st.wrongIds.length > 0 ? "inline-flex" : "none";
    showScreen("result");
  }

  // Footer Events
  btnHome.onclick = function () { if (mode === "home") { window.location.href = "../index.html"; } else { showScreen("home"); } };
  btnResultHome.onclick = function () { showScreen("home"); };
  btnReplay.onclick = function () { if (currentEx) startExercise(currentEx, true); };
  btnResultReplay.onclick = function () { if (currentEx) startExercise(currentEx, true); };
  btnReviewWrong.onclick = startReviewWrong;

  btnBack.onclick = function () {
    if (mode !== "quiz" || currentIdx <= 0) return;
    currentIdx--;
    renderQuestion();
  };

  btnNext.onclick = function () {
    if (mode !== "quiz") return;
    if (currentIdx < deck.length - 1) {
      currentIdx++;
      renderQuestion();
    } else {
      showResult();
    }
  };

  btnSound.onclick = function () {
    const on = window.ToBeAudio.setEnabled(!window.ToBeAudio.isEnabled());
    btnSound.classList.toggle("sound-on", on);
    btnSound.textContent = on ? "SOUND ON" : "SOUND OFF";
  };

  // Mnemonic Modal (Câu thần chú -es)
  const btnMnemonic = document.getElementById("btnMnemonic");
  const mnemonicModal = document.getElementById("mnemonicModal");
  const btnCloseMnemonic = document.getElementById("btnCloseMnemonic");
  if (btnMnemonic && mnemonicModal) {
    btnMnemonic.onclick = function () { mnemonicModal.classList.add("show"); };
    btnCloseMnemonic.onclick = function () { mnemonicModal.classList.remove("show"); };
    mnemonicModal.addEventListener("click", function (ev) {
      if (ev.target === mnemonicModal) mnemonicModal.classList.remove("show");
    });
  }

  // Init
  showScreen("home");
})();
