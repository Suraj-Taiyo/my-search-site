(() => {
  const KEY = "qf-recent-searches";
  const INPUT_SELECTOR = 'input[type="search"], input[name="q"], #search-input, #searchInput, #q';

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function save(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list.slice(0, 6)));
    } catch {}
  }

  function record(q) {
    const clean = (q || "").trim();
    if (clean.length < 2 || clean.length > 80) return;
    const next = [clean, ...load().filter((x) => x.toLowerCase() !== clean.toLowerCase())];
    save(next);
  }

  function getBox() {
    let box = document.getElementById("qf-recent-box");
    if (box) return box;
    box = document.createElement("div");
    box.id = "qf-recent-box";
    box.style.cssText = [
      "position:fixed",
      "z-index:99977",
      "display:none",
      "flex-wrap:wrap",
      "align-items:center",
      "gap:6px",
      "padding:8px 10px",
      "border-radius:12px",
      "background:#161b22",
      "color:#f0f6fc",
      "border:1px solid rgba(110,118,129,0.4)",
      "box-shadow:0 8px 22px rgba(0,0,0,0.35)",
      "font-family:system-ui,-apple-system,sans-serif",
      "font-size:12px"
    ].join(";");
    document.body.appendChild(box);
    return box;
  }

  function showFor(input) {
    const items = load();
    const box = getBox();
    if (items.length === 0 || (input.value || "").trim().length > 0) {
      box.style.display = "none";
      return;
    }
    box.innerHTML = "";

    items.forEach((q) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.textContent = q;
      chip.style.cssText = "background:#0d1117;color:var(--qf-accent, #58a6ff);border:1px solid rgba(110,118,129,0.35);border-radius:999px;padding:4px 10px;font-size:12px;cursor:pointer;";
      chip.onmousedown = (e) => {
        e.preventDefault();
        input.value = q;
        box.style.display = "none";
        const form = input.closest("form");
        if (form) form.requestSubmit ? form.requestSubmit() : form.submit();
        else input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      };
      box.appendChild(chip);
    });

    const clr = document.createElement("button");
    clr.type = "button";
    clr.textContent = "Clear";
    clr.style.cssText = "background:transparent;color:#8b949e;border:none;font-size:11.5px;cursor:pointer;margin-left:auto;";
    clr.onmousedown = (e) => {
      e.preventDefault();
      save([]);
      box.style.display = "none";
    };
    box.appendChild(clr);

    const rect = input.getBoundingClientRect();
    box.style.left = `${Math.max(12, rect.left)}px`;
    box.style.top = `${Math.min(window.innerHeight - 90, rect.bottom + 6)}px`;
    box.style.maxWidth = `${Math.min(window.innerWidth - 24, Math.max(240, rect.width))}px`;
    box.style.display = "flex";
  }

  function init() {
    document.addEventListener("focusin", (e) => {
      if (e.target && e.target.matches && e.target.matches(INPUT_SELECTOR)) {
        showFor(e.target);
      }
    });
    document.addEventListener("input", (e) => {
      if (e.target && e.target.matches && e.target.matches(INPUT_SELECTOR)) {
        if ((e.target.value || "").trim().length > 0) getBox().style.display = "none";
        else showFor(e.target);
      }
    });
    document.addEventListener("focusout", () => {
      setTimeout(() => { getBox().style.display = "none"; }, 120);
    });
    document.addEventListener("submit", (e) => {
      const inp = e.target && e.target.querySelector && e.target.querySelector(INPUT_SELECTOR);
      if (inp) record(inp.value);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target && e.target.matches && e.target.matches(INPUT_SELECTOR)) {
        record(e.target.value);
      }
    });
    // Also capture ?q= from URL on page load
    try {
      const q = new URLSearchParams(window.location.search).get("q");
      if (q) record(q);
    } catch {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
