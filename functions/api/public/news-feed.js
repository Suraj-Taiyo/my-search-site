(() => {
  const COUNTRY_KEY = "qf-news-country";
const COUNTRIES = [
    { id: "in", label: "India" },
    { id: "world", label: "World" },
    { id: "us", label: "United States" },
    { id: "uk", label: "United Kingdom" },
    { id: "ca", label: "Canada" },
    { id: "au", label: "Australia" },
    { id: "jp", label: "Japan" },
    { id: "de", label: "Germany" },
    { id: "fr", label: "France" },
    { id: "me", label: "Middle East" },
    { id: "af", label: "Africa" },
    { id: "la", label: "Latin America" }
  ];
  
  const CATS = [
    { id: "top", label: "Top" },
    { id: "bihar", label: "Bihar" },
    { id: "tech", label: "Tech" },
    { id: "sports", label: "Sports" }
  ];

  function timeAgo(dateStr) {
    const t = Date.parse(dateStr || "");
    if (!Number.isFinite(t)) return "";
    const mins = Math.max(1, Math.floor((Date.now() - t) / 60000));
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  }

  function init() {
    if (document.getElementById("qf-news-btn")) return;

    let activeCat = "top";
    let activeCountry = "in";
    try { activeCountry = localStorage.getItem(COUNTRY_KEY) || "in"; } catch {}

    const btn = document.createElement("button");
    btn.id = "qf-news-btn";
    btn.type = "button";
    btn.textContent = "Live News";
    btn.style.cssText = [
      "position:fixed",
      "left:14px",
      "bottom:56px",
      "z-index:99980",
      "background:#161b22",
      "color:var(--qf-accent, #58a6ff)",
      "border:1px solid rgba(110,118,129,0.45)",
      "border-radius:999px",
      "padding:7px 12px",
      "font-size:12px",
      "font-weight:700",
      "font-family:system-ui,-apple-system,sans-serif",
      "box-shadow:0 6px 18px rgba(0,0,0,0.35)",
      "cursor:pointer"
    ].join(";");

    const panel = document.createElement("div");
    panel.id = "qf-news-panel";
    panel.style.cssText = [
      "position:fixed",
      "left:14px",
      "bottom:98px",
      "z-index:99982",
      "display:none",
      "width:min(390px, calc(100vw - 28px))",
      "max-height:70vh",
      "overflow-y:auto",
      "background:#161b22",
      "color:#f0f6fc",
      "border:1px solid rgba(110,118,129,0.45)",
      "border-radius:14px",
      "padding:14px",
      "box-shadow:0 16px 40px rgba(0,0,0,0.5)",
      "font-family:system-ui,-apple-system,sans-serif",
      "font-size:13px"
    ].join(";");

    const head = document.createElement("div");
    head.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;";

    const leftHead = document.createElement("div");
    leftHead.style.cssText = "display:flex;align-items:center;gap:8px;";
    const title = document.createElement("strong");
    title.textContent = "Live News";
    title.style.fontSize = "14.5px";

    const select = document.createElement("select");
    select.style.cssText = "background:#0d1117;color:#f0f6fc;border:1px solid rgba(110,118,129,0.45);border-radius:8px;padding:3px 6px;font-size:11.5px;cursor:pointer;";
    COUNTRIES.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = c.label;
      if (c.id === activeCountry) opt.selected = true;
      select.appendChild(opt);
    });
    leftHead.append(title, select);

    const right = document.createElement("div");
    right.style.cssText = "display:flex;gap:8px;align-items:center;";
    const refreshBtn = document.createElement("button");
    refreshBtn.type = "button";
    refreshBtn.textContent = "↻";
    refreshBtn.title = "Refresh";
    refreshBtn.style.cssText = "background:transparent;color:#c9d1d9;border:none;font-size:15px;cursor:pointer;";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "×";
    closeBtn.style.cssText = "background:transparent;color:#8b949e;border:none;font-size:18px;cursor:pointer;";
    right.append(refreshBtn, closeBtn);
    head.append(leftHead, right);

    const tabs = document.createElement("div");
    tabs.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;";

    const list = document.createElement("div");
    list.style.cssText = "display:flex;flex-direction:column;gap:8px;";

    function renderTabs() {
      tabs.innerHTML = "";
      CATS.forEach((c) => {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.textContent = c.label;
        const on = c.id === activeCat;
        pill.style.cssText = [
          "border-radius:999px",
          "padding:4px 10px",
          "font-size:11.5px",
          "font-weight:600",
          "cursor:pointer",
          on
            ? "background:var(--qf-accent, #58a6ff);color:#0d1117;border:1px solid transparent;"
            : "background:#0d1117;color:#c9d1d9;border:1px solid rgba(110,118,129,0.4);"
        ].join(";");
        pill.onclick = () => {
          activeCat = c.id;
          renderTabs();
          loadNews();
        };
        tabs.appendChild(pill);
      });
    }

    async function loadNews() {
      list.innerHTML = '<div style="color:#8b949e;font-size:12px;">Loading headlines…</div>';
      try {
        const q = `/api/news?cat=${encodeURIComponent(activeCat)}&country=${encodeURIComponent(activeCountry)}`;
        const res = await fetch(q);
        const data = await res.json();
        if (!data || !data.ok || !Array.isArray(data.items) || data.items.length === 0) {
          list.innerHTML = '<div style="color:#8b949e;font-size:12px;">Could not load news right now.</div>';
          return;
        }
        list.innerHTML = "";
        data.items.forEach((it) => {
          const card = document.createElement("a");
          card.href = it.link;
          card.target = "_blank";
          card.rel = "noopener";
          card.style.cssText = "display:block;padding:8px 10px;border-radius:10px;background:#0d1117;border:1px solid rgba(110,118,129,0.25);text-decoration:none;color:#f0f6fc;";
          const h = document.createElement("div");
          h.textContent = it.title;
          h.style.cssText = "font-size:12.5px;font-weight:600;line-height:1.35;margin-bottom:4px;";
          const meta = document.createElement("div");
          const ago = timeAgo(it.pubDate);
          meta.textContent = ago ? `${it.source} • ${ago}` : it.source;
          meta.style.cssText = "font-size:11px;color:#8b949e;";
          card.append(h, meta);
          list.appendChild(card);
        });
      } catch {
        list.innerHTML = '<div style="color:#8b949e;font-size:12px;">Network error loading news.</div>';
      }
    }

    select.onchange = () => {
      activeCountry = select.value;
      activeCat = "top";
      try { localStorage.setItem(COUNTRY_KEY, activeCountry); } catch {}
      renderTabs();
      loadNews();
    };

    refreshBtn.onclick = loadNews;
    closeBtn.onclick = () => { panel.style.display = "none"; };
    btn.onclick = () => {
      const open = panel.style.display === "block";
      panel.style.display = open ? "none" : "block";
      if (!open) {
        renderTabs();
        loadNews();
      }
    };

    panel.append(head, tabs, list);
    document.body.append(panel, btn);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
