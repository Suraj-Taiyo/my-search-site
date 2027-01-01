(() => {
  const INPUT_SELECTOR = 'input[type="search"], input[name="q"], #search-input, #searchInput, #q';
  const RESULT_SELECTOR = '#ai-answer, #answer, .answer-card, #search-results, #results, .results, [data-results], main section:nth-of-type(2)';

  let pendingObserver = null;
  let pendingTimer = null;
  let hasScrolled = false;

  function cancelPending() {
    if (pendingObserver) {
      pendingObserver.disconnect();
      pendingObserver = null;
    }
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
  }

  function closeKeyboard(input) {
    if (input && typeof input.blur === "function") {
      input.blur();
    }
    if (document.activeElement && typeof document.activeElement.blur === "function") {
      document.activeElement.blur();
    }
  }

  function scrollToResults(input) {
    if (hasScrolled) return;
    const target = document.querySelector(RESULT_SELECTOR);
    if (target) {
      const rect = target.getBoundingClientRect();
      // Only scroll if target is actually below the fold or near bottom
      if (rect.top > 90 && rect.height > 20) {
        hasScrolled = true;
        cancelPending();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
    }
    // Fallback: scroll gently just below the search input
    if (input) {
      const y = input.getBoundingClientRect().bottom + window.scrollY - 16;
      if (y > window.scrollY + 60) {
        hasScrolled = true;
        cancelPending();
        window.scrollTo({ top: y, behavior: "smooth" });
      }
    }
  }

  function triggerAfterSearch(input) {
    closeKeyboard(input);
    cancelPending();
    hasScrolled = false;

    // Try quickly, then watch for async results (up to 3s)
    setTimeout(() => scrollToResults(input), 280);

    pendingObserver = new MutationObserver(() => {
      scrollToResults(input);
    });
    pendingObserver.observe(document.body, { childList: true, subtree: true });

    pendingTimer = setTimeout(() => cancelPending(), 3000);
  }

  function init() {
    // Stop auto-scroll if user starts scrolling manually
    ["wheel", "touchmove"].forEach((evt) => {
      window.addEventListener(evt, cancelPending, { passive: true });
    });

    document.addEventListener("submit", (e) => {
      const inp = e.target && e.target.querySelector && e.target.querySelector(INPUT_SELECTOR);
      if (inp) triggerAfterSearch(inp);
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target && e.target.matches && e.target.matches(INPUT_SELECTOR)) {
        triggerAfterSearch(e.target);
      }
    });

    document.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest && e.target.closest('button[type="submit"], #search-btn, #searchBtn, .search-btn');
      if (!btn) return;
      const inp = document.querySelector(INPUT_SELECTOR);
      if (inp && (inp.value || "").trim().length > 0) {
        triggerAfterSearch(inp);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
