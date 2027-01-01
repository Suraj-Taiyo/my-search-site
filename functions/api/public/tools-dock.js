(() => {
  const TOOL_IDS = [
    "qf-news-btn",
    "qf-rl-btn",
    "qf-pomo-wrap"
  ];

  function getToolEls() {
    const els = TOOL_IDS.map((id) => document.getElementById(id)).filter(Boolean);
    const accentBtn = document.getElementById("qf-accent-btn");
    if (accentBtn && accentBtn.parentElement) els.push(accentBtn.parentElement);
    return els;
  }

  function applyVisibility(open) {
    getToolEls().forEach((el) => {
      el.style.setProperty("display", open ? "" : "none", "important");
    });
  }

  function init() {
    if (document.getElementById("qf-tools-toggle")) return;
    let open = false;

    const btn = document.createElement("button");
    btn.id = "qf-tools-toggle";
    btn.type = "button";
    btn.textContent = "Tools";
    btn.style.cssText = [
      "position:fixed",
      "right:14px",
      "bottom:14px",
      "z-index:99985",
      "background:#161b22",
      "color:var(--qf-accent, #58a6ff)",
      "border:1px solid rgba(110,118,129,0.5)",
      "border-radius:999px",
      "padding:7px 14px",
      "font-size:12px",
      "font-weight:700",
      "font-family:system-ui,-apple-system,sans-serif",
      "box-shadow:0 6px 18px rgba(0,0,0,0.4)",
      "cursor:pointer"
    ].join(";");

    // Lift Focus timer slightly above the Tools button when expanded
    const style = document.createElement("style");
    style.id = "qf-tools-dock-style";
    style.textContent = "#qf-pomo-wrap { bottom: 56px !important; right: 14px !important; } #qf-top-btn { bottom: 100px !important; }";
    document.head.appendChild(style);

    btn.onclick = () => {
      open = !open;
      btn.textContent = open ? "Hide" : "Tools";
      applyVisibility(open);
    };

    document.body.appendChild(btn);

    // Keep newly mounted tools hidden until Tools is tapped
    const obs = new MutationObserver(() => {
      if (!open) applyVisibility(false);
    });
    obs.observe(document.body, { childList: true });
    setTimeout(() => applyVisibility(open), 150);
    setTimeout(() => applyVisibility(open), 600);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
