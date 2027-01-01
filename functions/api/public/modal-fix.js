(() => {
  function lum(rgb) {
    const m = (rgb || "").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m) return null;
    const a = m[4] === undefined ? 1 : parseFloat(m[4]);
    if (a < 0.2) return null;
    return (0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]);
  }

  function findAccountModal() {
    const nodes = document.querySelectorAll("div, section, aside, [role='dialog']");
    for (const el of nodes) {
      if (el.children.length === 0) continue;
      const head = el.querySelector("h1, h2, h3, h4, strong");
      if (head && head.textContent && head.textContent.trim() === "Account & Settings") {
        // Walk up slightly to the card with a visible background
        let cur = el;
        for (let i = 0; i < 4 && cur; i++) {
          const l = lum(getComputedStyle(cur).backgroundColor);
          if (l !== null && cur.getBoundingClientRect().width > 240) return cur;
          cur = cur.parentElement;
        }
        return el;
      }
    }
    return null;
  }

  function fixModal() {
    const modal = findAccountModal();
    if (!modal) return;
    const modalLum = lum(getComputedStyle(modal).backgroundColor);
    if (modalLum === null || modalLum > 140) return; // Leave light mode alone

    modal.querySelectorAll("button, li, label, div, a").forEach((el) => {
      if (el === modal) return;
      const cs = getComputedStyle(el);
      const l = lum(cs.backgroundColor);
      if (l !== null && l > 185) {
        el.style.setProperty("background-color", "rgba(255, 255, 255, 0.10)", "important");
        el.style.setProperty("border-color", "rgba(255, 255, 255, 0.18)", "important");
        el.style.setProperty("color", "#f8fafc", "important");
      }
    });

    // Also make sure scrollbar blends with dark modal
    modal.style.setProperty("color-scheme", "dark");
    modal.querySelectorAll("*").forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.overflowY === "auto" || cs.overflowY === "scroll") {
        el.style.setProperty("color-scheme", "dark");
      }
    });
  }

  function start() {
    fixModal();
    const obs = new MutationObserver(() => fixModal());
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden"] });
    document.addEventListener("click", () => setTimeout(fixModal, 30));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
