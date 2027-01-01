(() => {
  const KEY = "qf-accent";
  const COLORS = [
    { name: "Blue", hex: "#58a6ff" },
    { name: "Emerald", hex: "#3fb950" },
    { name: "Amber", hex: "#d29922" },
    { name: "Crimson", hex: "#f85149" },
    { name: "Violet", hex: "#a371f7" }
  ];

  function applyAccent(hex) {
    document.documentElement.style.setProperty("--qf-accent", hex);
    try { localStorage.setItem(KEY, hex); } catch {}
    let st = document.getElementById("qf-accent-style");
    if (!st) {
      st = document.createElement("style");
      st.id = "qf-accent-style";
      document.head.appendChild(st);
    }
    st.textContent = `
      input:focus { border-color: ${hex} !important; box-shadow: 0 0 0 2px ${hex}33 !important; }
      #qf-calc-card { border-color: ${hex}88 !important; }
      #qf-calc-val { color: ${hex} !important; }
    `;
  }

  function init() {
    let saved = "#58a6ff";
    try { saved = localStorage.getItem(KEY) || saved; } catch {}
    applyAccent(saved);

    if (document.getElementById("qf-accent-btn")) return;

    const wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;left:110px;bottom:14px;z-index:99979;display:flex;align-items:center;gap:6px;";

    const btn = document.createElement("button");
    btn.id = "qf-accent-btn";
    btn.type = "button";
    btn.title = "Change accent color";
    btn.style.cssText = [
      "width:28px",
      "height:28px",
      "border-radius:999px",
      `background:${saved}`,
      "border:2px solid #f0f6fc",
      "box-shadow:0 4px 12px rgba(0,0,0,0.35)",
      "cursor:pointer",
      "padding:0"
    ].join(";");

    const palette = document.createElement("div");
    palette.style.cssText = [
      "display:none",
      "align-items:center",
      "gap:6px",
      "background:#161b22",
      "border:1px solid rgba(110,118,129,0.45)",
      "border-radius:999px",
      "padding:4px 8px",
      "box-shadow:0 6px 18px rgba(0,0,0,0.35)"
    ].join(";");

    COLORS.forEach((c) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.title = c.name;
      dot.style.cssText = `width:18px;height:18px;border-radius:999px;background:${c.hex};border:1px solid rgba(255,255,255,0.4);cursor:pointer;padding:0;`;
      dot.onclick = () => {
        applyAccent(c.hex);
        btn.style.background = c.hex;
        palette.style.display = "none";
      };
      palette.appendChild(dot);
    });

    btn.onclick = () => {
      palette.style.display = palette.style.display === "flex" ? "none" : "flex";
    };

    wrap.append(btn, palette);
    document.body.appendChild(wrap);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
