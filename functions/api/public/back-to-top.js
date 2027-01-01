(() => {
  function init() {
    if (document.getElementById("qf-top-btn")) return;

    const btn = document.createElement("button");
    btn.id = "qf-top-btn";
    btn.type = "button";
    btn.title = "Back to top";
    btn.setAttribute("aria-label", "Back to top");
    btn.textContent = "↑";
    btn.style.cssText = [
      "position:fixed",
      "right:16px",
      "bottom:56px",
      "z-index:99978",
      "width:38px",
      "height:38px",
      "border-radius:999px",
      "background:#161b22",
      "color:var(--qf-accent, #58a6ff)",
      "border:1px solid rgba(110,118,129,0.45)",
      "font-size:18px",
      "font-weight:700",
      "box-shadow:0 6px 18px rgba(0,0,0,0.35)",
      "cursor:pointer",
      "opacity:0",
      "pointer-events:none",
      "transition:opacity 0.2s ease"
    ].join(";");

    btn.onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });
    document.body.appendChild(btn);

    window.addEventListener("scroll", () => {
      const show = window.scrollY > 320;
      btn.style.opacity = show ? "1" : "0";
      btn.style.pointerEvents = show ? "auto" : "none";
    }, { passive: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
