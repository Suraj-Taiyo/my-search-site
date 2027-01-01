(() => {
  // 1. Hide the unnecessary web New Tab / Incognito bar everywhere (desktop + mobile)
  const st = document.createElement("style");
  st.id = "qf-clean-ui-style";
  st.textContent = `
    .qf-tabs-bar,
    .qf-tab-add,
    .qf-incog-btn {
      display: none !important;
    }
  `;
  (document.head || document.documentElement).appendChild(st);

  // 2. If inside an Incognito tab (?incognito=1), block search history saves cleanly
  let isIncog = false;
  try {
    isIncog =
      new URLSearchParams(window.location.search).get("incognito") === "1" ||
      window.QuickFindIncognito === true;
  } catch {}

  if (isIncog) {
    window.QuickFindIncognito = true;

    // Show a subtle Incognito badge at top-center
    const badge = document.createElement("div");
    badge.id = "qf-incog-badge";
    badge.textContent = "Incognito · History paused";
    badge.style.cssText = [
      "position:fixed",
      "top:10px",
      "left:50%",
      "transform:translateX(-50%)",
      "z-index:99995",
      "background:#111214",
      "color:#e5e7eb",
      "border:1px solid rgba(255,255,255,0.22)",
      "border-radius:999px",
      "padding:4px 12px",
      "font-size:11.5px",
      "font-weight:600",
      "font-family:system-ui,-apple-system,sans-serif",
      "pointer-events:none"
    ].join(";");

    const mount = () => {
      if (!document.getElementById("qf-incog-badge") && document.body) {
        document.body.appendChild(badge);
      }
    };
    if (document.body) mount();
    else document.addEventListener("DOMContentLoaded", mount);

    // Block history writes in localStorage during Incognito
    const origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (
        this === window.localStorage &&
        /history|recent/i.test(String(key || ""))
      ) {
        return;
      }
      return origSetItem.call(this, key, value);
    };
  }
})();
