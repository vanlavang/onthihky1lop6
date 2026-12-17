// Pure offline single-channel MP3 audio manager (Kokoro Bella en-US + wrong SFX)
// Never plays two MP3s simultaneously; stops any previous audio before playing a new one.
window.PSUAudio = (function () {
  let enabled = true;
  let activeAudio = null;

  function stopAll() {
    if (activeAudio) {
      try {
        activeAudio.pause();
        activeAudio.currentTime = 0;
      } catch (e) {}
      activeAudio = null;
    }
  }

  function playVoice(src, onStart, onEnd) {
    stopAll();
    if (!enabled || !src) {
      if (typeof onEnd === "function") onEnd();
      return;
    }
    const audio = new Audio(src);
    activeAudio = audio;
    let finished = false;
    function done() {
      if (finished) return;
      finished = true;
      if (activeAudio === audio) activeAudio = null;
      if (typeof onEnd === "function") onEnd();
    }
    if (typeof onStart === "function") onStart();
    audio.addEventListener("ended", done);
    audio.addEventListener("error", done);
    audio.play().catch(done);
  }

  function playEffect(type) {
    if (!enabled || type !== "wrong") return;
    stopAll();
    const sfx = new Audio("audio/effects/wrong.mp3");
    activeAudio = sfx;
    sfx.addEventListener("ended", function () {
      if (activeAudio === sfx) activeAudio = null;
    });
    sfx.addEventListener("error", function () {
      if (activeAudio === sfx) activeAudio = null;
    });
    sfx.play().catch(function () {
      if (activeAudio === sfx) activeAudio = null;
    });
  }

  function setEnabled(val) {
    enabled = !!val;
    if (!enabled) stopAll();
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  return { playVoice, stopVoice: stopAll, stopAll, playEffect, setEnabled, isEnabled };
})();
