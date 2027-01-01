(() => {
  function fmt(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function init() {
    if (document.getElementById("qf-pomo-wrap")) return;

    let mode = "focus"; // "focus" | "break"
    let remaining = 25 * 60;
    let timerId = null;

    const wrap = document.createElement("div");
    wrap.id = "qf-pomo-wrap";
    wrap.style.cssText = [
      "position:fixed",
      "right:16px",
      "bottom:14px",
      "z-index:99976",
      "display:flex",
      "align-items:center",
      "gap:6px",
      "background:#161b22",
      "color:#f0f6fc",
      "border:1px solid rgba(110,118,129,0.45)",
      "border-radius:999px",
      "padding:5px 10px",
      "box-shadow:0 6px 18px rgba(0,0,0,0.35)",
      "font-family:system-ui,-apple-system,sans-serif",
      "font-size:12px"
    ].join(";");

    const label = document.createElement("span");
    label.style.cssText = "font-variant-numeric:tabular-nums;font-weight:700;color:var(--qf-accent, #58a6ff);cursor:pointer;";
    label.title = "Click to switch Focus (25m) / Break (5m)";

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.style.cssText = "background:transparent;color:#f0f6fc;border:none;font-size:12px;font-weight:600;cursor:pointer;padding:0 3px;";

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.textContent = "↺";
    resetBtn.title = "Reset timer";
    resetBtn.style.cssText = "background:transparent;color:#8b949e;border:none;font-size:13px;cursor:pointer;padding:0 2px;";

    function render() {
      label.textContent = `${mode === "focus" ? "Focus" : "Break"} ${fmt(remaining)}`;
      toggleBtn.textContent = timerId ? "⏸" : "▶";
    }

    function stop() {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
      render();
    }

    label.onclick = () => {
      stop();
      mode = mode === "focus" ? "break" : "focus";
      remaining = mode === "focus" ? 25 * 60 : 5 * 60;
      render();
    };

    resetBtn.onclick = () => {
      stop();
      remaining = mode === "focus" ? 25 * 60 : 5 * 60;
      render();
    };

    toggleBtn.onclick = () => {
      if (timerId) {
        stop();
        return;
      }
      timerId = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          stop();
          mode = mode === "focus" ? "break" : "focus";
          remaining = mode === "focus" ? 25 * 60 : 5 * 60;
          render();
          alert(mode === "break" ? "Focus session done! Time for a 5-minute break." : "Break over! Ready for another 25-minute focus session.");
          return;
        }
        render();
      }, 1000);
      render();
    };

    wrap.append(label, toggleBtn, resetBtn);
    document.body.appendChild(wrap);
    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
