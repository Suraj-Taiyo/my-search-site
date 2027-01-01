(() => {
  const INPUT_SELECTOR = 'input[type="search"], input[name="q"], #search-input, #searchInput, #q';

  function isTyping(el) {
    if (!el) return false;
    const tag = (el.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable;
  }

  function focusSearch() {
    const input = document.querySelector(INPUT_SELECTOR);
    if (!input) return;
    input.focus();
    if (typeof input.select === "function") input.select();
  }

  function toggleHelp() {
    let modal = document.getElementById("qf-shortcuts-help");
    if (modal) {
      modal.remove();
      return;
    }
    modal = document.createElement("div");
    modal.id = "qf-shortcuts-help";
    modal.style.cssText = [
      "position:fixed",
      "inset:0",
      "z-index:100000",
      "display:flex",
      "align-items:center",
      "justify-content:center",
      "background:rgba(0,0,0,0.55)",
      "font-family:system-ui,-apple-system,sans-serif"
    ].join(";");

    const box = document.createElement("div");
    box.style.cssText = [
      "background:#161b22",
      "color:#f0f6fc",
      "border:1px solid rgba(110,118,129,0.45)",
      "border-radius:14px",
      "padding:18px 20px",
      "width:min(340px, calc(100vw - 32px))",
      "box-shadow:0 16px 40px rgba(0,0,0,0.5)"
    ].join(";");

    const rows = [
      ["/", "Focus search box"],
      ["Esc", "Close popup / unfocus"],
      ["Alt + N", "Open new tab"],
      ["Alt + T", "Toggle theme"],
      ["?", "Show / hide this menu"]
    ];

    box.innerHTML =
      '<div style="font-size:15px;font-weight:700;margin-bottom:12px;">Keyboard Shortcuts</div>' +
      rows
        .map(
          ([k, d]) =>
            `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid rgba(110,118,129,0.2);font-size:13px;">` +
            `<span style="color:#c9d1d9;">${d}</span>` +
            `<kbd style="background:#0d1117;border:1px solid rgba(110,118,129,0.5);border-radius:6px;padding:2px 7px;font-size:11.5px;color:#58a6ff;">${k}</kbd>` +
            `</div>`
        )
        .join("") +
      '<div style="margin-top:12px;text-align:right;font-size:11.5px;color:#8b949e;">Click anywhere or press Esc to close</div>';

    modal.appendChild(box);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });
    document.body.appendChild(modal);
  }

  document.addEventListener("keydown", (e) => {
    const typing = isTyping(document.activeElement);

    if (e.key === "Escape") {
      const help = document.getElementById("qf-shortcuts-help");
      if (help) help.remove();
      const calc = document.getElementById("qf-calc-card");
      if (calc) calc.style.display = "none";
      if (typing && document.activeElement && document.activeElement.blur) {
        document.activeElement.blur();
      }
      return;
    }

    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      if (e.key.toLowerCase() === "n") {
        const addTab = document.querySelector(".qf-tab-add");
        if (addTab) {
          e.preventDefault();
          addTab.click();
        }
        return;
      }
      if (e.key.toLowerCase() === "t") {
        const themeBtn = document.querySelector('#theme-toggle, .theme-toggle, [data-action="toggle-theme"]');
        if (themeBtn) {
          e.preventDefault();
          themeBtn.click();
        }
        return;
      }
    }

    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === "/") {
        e.preventDefault();
        focusSearch();
      } else if (e.key === "?") {
        e.preventDefault();
        toggleHelp();
      }
    }
  });
})();
