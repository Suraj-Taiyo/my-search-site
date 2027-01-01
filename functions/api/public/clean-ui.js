(() => {
  // 1. Hide the unnecessary web New Tab / Incognito bar everywhere
  function hideWebTabBar() {
    const styleId = "qf-clean-ui-style";
    if (!document.getElementById(styleId)) {
      const st = document.createElement("style");
      st.id = styleId;
      st.textContent = `
        .qf-tabs-bar, .qf-tab-bar, .tabs-bar, .tab-bar,
        .qf-tab-add, .qf-incog-btn {
          display: none !important;
        }
      `;
      (document.head || document.documentElement).appendChild(st);
    }

    // Fallback: match the bar containing both "New tab" and "Incognito" buttons
    document.querySelectorAll("div, nav, header").forEach((el) => {
      if (el.dataset.qfBarChecked) return;
      const btns = el.querySelectorAll("button");
      if (btns.length < 2 || btns.length > 10) return;
      let hasNewTab = false;
      let hasIncog = false;
      btns.forEach((b) => {
        const t = (b.textContent || "").trim().toLowerCase();
        if (t === "new tab") hasNewTab = true;
        if (t.includes("incognito")) hasIncog = true;
      });
      if (hasNewTab && hasIncog && el.getBoundingClientRect().height < 70) {
        el.dataset.qfBarChecked = "1";
        el.style.setProperty("display", "none", "important");
      }
    });
  }

  // 2. Persist Incognito state across ?q= searches in THIS tab only (sessionStorage)
  let isIncog = false;
  try {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("incognito") === "1" || window.QuickFindIncognito === true) {
      sessionStorage.setItem("qf-incog-tab", "1");
    }
    isIncog = sessionStorage.getItem("qf-incog-tab") === "1";
  } catch {}

  if (isIncog) {
    window.QuickFindIncognito = true;

    const mountBadge = () => {
      if (document.getElementById("qf-incog-badge") || !document.body) return;
      const badge = document.createElement("div");
      badge.id = "qf-incog-badge";
      badge.textContent = "Incognito · History paused";
      badge.style.cssText =
        "position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:99995;background:#111214;color:#e5e7eb;border:1px solid rgba(255,255,255,0.22);border-radius:999px;padding:4px 12px;font-size:11.5px;font-weight:600;font-family:system-ui,-apple-system,sans-serif;pointer-events:none;";
      document.body.appendChild(badge);
    };
    if (document.body) mountBadge();
    else document.addEventListener("DOMContentLoaded", mountBadge);

    // Block only localStorage history writes (never touch fetch / AI answers)
    const origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === window.localStorage && /history|recent/i.test(String(key || ""))) {
        return;
      }
      return origSetItem.call(this, key, value);
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", hideWebTabBar);
  } else {
    hideWebTabBar();
  }
  const obs = new MutationObserver(() => hideWebTabBar());
  obs.observe(document.documentElement, { childList: true, subtree: true });
})();
