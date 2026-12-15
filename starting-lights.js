(function () {
  const root = document.querySelector("[data-lights-game]");
  if (!root) return;

  const pods = Array.prototype.slice.call(root.querySelectorAll(".light-pod"));
  const stage = root.querySelector("[data-lights-stage]");
  const startBtn = root.querySelector("[data-lights-start]");
  const readout = root.querySelector("[data-lights-readout]");
  const comparison = root.querySelector("[data-lights-comparison]");
  const bestEl = root.querySelector("[data-lights-best]");

  const storageKey = "f1-lights-best-ms";
  let state = "idle"; // idle | sequence | waiting | go | finished
  const timers = [];
  let goTimestamp = 0;
  let bestMs = null;

  try {
    const saved = window.localStorage.getItem(storageKey);
    if (saved && /^\d+$/.test(saved)) {
      bestMs = parseInt(saved, 10);
      if (bestEl) bestEl.textContent = bestMs + " ms";
    }
  } catch (e) {
    // Ignore storage access errors in restricted contexts
  }

  function clearAllTimers() {
    while (timers.length) {
      window.clearTimeout(timers.pop());
    }
  }

  function setLightsCount(count) {
    pods.forEach(function (pod, idx) {
      pod.classList.toggle("is-on", idx < count);
    });
  }

  function resetFeedback(msg, sub) {
    readout.textContent = msg;
    readout.classList.remove("is-jump", "is-fast");
    if (comparison) comparison.textContent = sub || "";
  }

  function startSequence() {
    if (state === "sequence" || state === "waiting") return;
    clearAllTimers();
    setLightsCount(0);
    state = "sequence";
    stage.classList.remove("is-go", "is-jump");
    stage.classList.add("is-armed");
    startBtn.disabled = true;
    startBtn.textContent = "Semaforo attivo…";
    resetFeedback("Attendi lo spegnimento…", "Premi Spazio o clicca sul riquadro appena le 5 luci si spengono.");

    pods.forEach(function (_, index) {
      const t = window.setTimeout(function () {
        setLightsCount(index + 1);
        if (index === pods.length - 1) {
          state = "waiting";
          const randomDelay = 200 + Math.floor(Math.random() * 2800);
          const offTimer = window.setTimeout(function () {
            setLightsCount(0);
            state = "go";
            goTimestamp = performance.now();
            stage.classList.remove("is-armed");
            stage.classList.add("is-go");
            readout.textContent = "VIA! CLICCA ORA!";
          }, randomDelay);
          timers.push(offTimer);
        }
      }, (index + 1) * 750);
      timers.push(t);
    });
  }

  function triggerReaction() {
    if (state === "idle" || state === "finished") return;

    if (state === "sequence" || state === "waiting") {
      clearAllTimers();
      setLightsCount(0);
      state = "finished";
      stage.classList.remove("is-armed", "is-go");
      stage.classList.add("is-jump");
      readout.textContent = "JUMP START! (+5s penalità)";
      readout.classList.add("is-jump");
      if (comparison) {
        comparison.textContent = "Sei partito prima dello spegnimento dei semafori FIA.";
      }
      startBtn.disabled = false;
      startBtn.textContent = "Riprova partenza";
      return;
    }

    if (state === "go") {
      const reaction = Math.max(1, Math.round(performance.now() - goTimestamp));
      state = "finished";
      stage.classList.remove("is-go");
      readout.textContent = reaction + " ms";
      if (reaction <= 220) {
        readout.classList.add("is-fast");
      }

      const diff = reaction - 200;
      if (comparison) {
        if (reaction < 180) {
          comparison.textContent = "Riflessi da pole position! (" + Math.abs(diff) + " ms più rapido della media piloti F1 ~200 ms)";
        } else if (reaction <= 230) {
          comparison.textContent = "In linea con la griglia F1! (Media piloti ~200 ms)";
        } else {
          comparison.textContent = "Partenza prudente: +" + diff + " ms rispetto alla media dei piloti F1 (~200 ms).";
        }
      }

      if (bestMs === null || reaction < bestMs) {
        bestMs = reaction;
        if (bestEl) bestEl.textContent = bestMs + " ms";
        try {
          window.localStorage.setItem(storageKey, String(bestMs));
        } catch (e) {
          // Ignore storage access errors
        }
      }

      startBtn.disabled = false;
      startBtn.textContent = "Nuova partenza";
    }
  }

  startBtn.addEventListener("click", function (event) {
    event.stopPropagation();
    startSequence();
  });

  stage.addEventListener("pointerdown", function (event) {
    if (event.target.closest("button")) return;
    if (state === "idle") {
      startSequence();
    } else {
      triggerReaction();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.code !== "Space" && event.key !== " ") return;
    if (state === "sequence" || state === "waiting" || state === "go") {
      event.preventDefault();
      triggerReaction();
    }
  });
})();
