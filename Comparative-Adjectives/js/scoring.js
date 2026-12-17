// Scoring & Progress Engine for Present_Simple_To_Be (5 exercises, 58 questions)
// Rules: Each question scored once per attempt; replaying audio never adds points;
// locked after submission until REPLAY; tracks wrong IDs for REVIEW mode.
window.ToBeScoring = (function () {
  const state = {
    answers: {},  // qid -> user answer
    results: {}   // qid -> true (correct) | false (wrong)
  };

  function record(qid, userAnswer, isCorrect) {
    if (Object.prototype.hasOwnProperty.call(state.results, qid)) {
      return state.results[qid];
    }
    state.answers[qid] = userAnswer;
    state.results[qid] = !!isCorrect;
    return state.results[qid];
  }

  function isAnswered(qid) {
    return Object.prototype.hasOwnProperty.call(state.results, qid);
  }

  function getAnswer(qid) {
    return state.answers[qid];
  }

  function getResult(qid) {
    return state.results[qid];
  }

  function resetExercise(questionIds) {
    questionIds.forEach(function (id) {
      delete state.answers[id];
      delete state.results[id];
    });
  }

  function getExerciseStats(questionIds) {
    let correct = 0;
    let wrong = 0;
    const wrongIds = [];
    questionIds.forEach(function (id) {
      if (!Object.prototype.hasOwnProperty.call(state.results, id)) return;
      if (state.results[id]) correct++;
      else {
        wrong++;
        wrongIds.push(id);
      }
    });
    const total = questionIds.length;
    const percent = total ? Math.round((correct / total) * 100) : 0;
    return { total, answered: correct + wrong, correct, wrong, percent, wrongIds };
  }

  function getGlobalStats() {
    const allIds = [];
    (window.TOBE_EXERCISES || []).forEach(function (ex) {
      ex.questions.forEach(function (q) { allIds.push(q.id); });
    });
    return getExerciseStats(allIds);
  }

  return { record, isAnswered, getAnswer, getResult, resetExercise, getExerciseStats, getGlobalStats };
})();
