(() => {
  // 1. Always hide the website's New tab | + bar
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

    document.querySelectorAll("button").forEach((b) => {
      if ((b.textContent || "").trim().toLowerCase() === "new tab") {
        const bar = b.parentElement;
        if (bar && bar.getBoundingClientRect().height < 72) {
          bar.style.setProperty("display", "none", "important");
        }
      }
    });
  }

  // 2. Detect Incognito from URL (?incognito=1), Android bridge, OR the website's own banner
  function isIncognitoActive() {
    try {
      if (window.QuickFindIncognito === true) return true;
      if (sessionStorage.getItem("qf-incog-tab") === "1") return true;
      if (new URLSearchParams(window.location.search).get("incognito") === "1") {
        sessionStorage.setItem("qf-incog-tab", "1");
        return true;
      }
    } catch {}
    const txt = document.body ? document.body.innerText || "" : "";
    return /You're in Incognito/i.test(txt);
  }

  // 3. Intercept localStorage history writes dynamically whenever Incognito is active
  const origSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (
      this === window.localStorage &&
      /history|recent|search/i.test(String(key || "")) &&
      !/pinned|theme|accent|lang|font/i.test(String(key || "")) &&
      isIncognitoActive()
    ) {
      return;
    }
    return origSetItem.call(this, key, value);
  };

  function runChecks() {
    hideWebTabBar();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", runChecks);
  } else {
    runChecks();
  }
  const obs = new MutationObserver(runChecks);
  obs.observe(document.documentElement, { childList: true, subtree: true });
})();
