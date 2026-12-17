// Single-channel offline MP3 audio player (Kokoro Bella en-US + correct/wrong SFX)
window.ToBeAudio = (function () {
  let enabled = true;
  let currentVoice = null;
  let currentSfx = null;

  function stopVoice() {
    if (currentVoice) {
      try { currentVoice.pause(); currentVoice.currentTime = 0; } catch (e) {}
      currentVoice = null;
    }
  }

  function stopAll() {
    stopVoice();
    if (currentSfx) {
      try { currentSfx.pause(); currentSfx.currentTime = 0; } catch (e) {}
      currentSfx = null;
    }
  }

  function playVoice(src, onStart, onEnd) {
    if (!enabled || !src) {
      if (typeof onEnd === "function") onEnd();
      return;
    }
    stopVoice();
    const audio = new Audio(src);
    currentVoice = audio;
    let doneFlag = false;
    function done() {
      if (doneFlag) return;
      doneFlag = true;
      if (currentVoice === audio) currentVoice = null;
      if (typeof onEnd === "function") onEnd();
    }
    if (typeof onStart === "function") onStart();
    audio.addEventListener("ended", done);
    audio.addEventListener("error", done);
    audio.play().catch(done);
  }

  function playEffect(type) {
    if (!enabled) return;
    const src = type === "correct" ? "audio/effects/correct.mp3" : "audio/effects/wrong.mp3";
    if (currentSfx) {
      try { currentSfx.pause(); currentSfx.currentTime = 0; } catch (e) {}
    }
    const sfx = new Audio(src);
    currentSfx = sfx;
    sfx.play().catch(function () {});
  }

  function setEnabled(v) {
    enabled = !!v;
    if (!enabled) stopAll();
    return enabled;
  }

  function isEnabled() { return enabled; }

  return { playVoice, stopVoice, stopAll, playEffect, setEnabled, isEnabled };
})();
