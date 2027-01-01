(() => {
  const KEY = "qf-read-later";

  function loadItems() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function saveItems(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));
    } catch {}
  }

  function init() {
    if (document.getElementById("qf-rl-btn")) return;

    const btn = document.createElement("button");
    btn.id = "qf-rl-btn";
    btn.type = "button";
    btn.title = "Read Later list";
    btn.style.cssText = [
      "position:fixed",
      "left:14px",
      "bottom:14px",
      "z-index:99980",
      "background:#161b22",
      "color:#f0f6fc",
      "border:1px solid rgba(110,118,129,0.45)",
      "border-radius:999px",
      "padding:7px 12px",
      "font-size:12px",
      "font-weight:600",
      "font-family:system-ui,-apple-system,sans-serif",
      "box-shadow:0 6px 18px rgba(0,0,0,0.35)",
      "cursor:pointer"
    ].join(";");

    const panel = document.createElement("div");
    panel.id = "qf-rl-panel";
    panel.style.cssText = [
      "position:fixed",
      "left:14px",
      "bottom:56px",
      "z-index:99981",
      "display:none",
      "width:min(320px, calc(100vw - 28px))",
      "max-height:360px",
      "overflow-y:auto",
      "background:#161b22",
      "color:#f0f6fc",
      "border:1px solid rgba(110,118,129,0.45)",
      "border-radius:14px",
      "padding:12px",
      "box-shadow:0 12px 32px rgba(0,0,0,0.45)",
      "font-family:system-ui,-apple-system,sans-serif",
      "font-size:12.5px"
    ].join(";");

    function updateBadge() {
      const n = loadItems().length;
      btn.textContent = n > 0 ? `Saved (${n})` : "Read Later";
    }

    function render() {
      const items = loadItems();
      updateBadge();
      panel.innerHTML = "";

      const head = document.createElement("div");
      head.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;";
      const t = document.createElement("strong");
      t.textContent = "Read Later";
      t.style.fontSize = "13.5px";
      const clr = document.createElement("button");
      clr.type = "button";
      clr.textContent = "Clear all";
      clr.style.cssText = "background:transparent;color:#8b949e;border:none;font-size:11.5px;cursor:pointer;";
      clr.onclick = () => { saveItems([]); render(); };
      head.append(t, clr);
      panel.appendChild(head);

      const form = document.createElement("div");
      form.style.cssText = "display:flex;gap:6px;margin-bottom:10px;";
      const inp = document.createElement("input");
      inp.type = "url";
      inp.placeholder = "Paste URL to save…";
      inp.style.cssText = "flex:1;min-width:0;background:#0d1117;color:#f0f6fc;border:1px solid rgba(110,118,129,0.45);border-radius:8px;padding:6px 8px;font-size:12px;";
      const add = document.createElement("button");
      add.type = "button";
      add.textContent = "Save";
      add.style.cssText = "background:var(--qf-accent, #58a6ff);color:#0d1117;border:none;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;";
      add.onclick = () => {
        const raw = inp.value.trim();
        if (!raw) return;
        const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
        const list = loadItems().filter((i) => i.url !== url);
        let label = url;
        try { label = new URL(url).hostname.replace(/^www\./, ""); } catch {}
        list.unshift({ title: label, url, added: Date.now() });
        saveItems(list);
        inp.value = "";
        render();
      };
      form.append(inp, add);
      panel.appendChild(form);

      if (items.length === 0) {
        const empty = document.createElement("div");
        empty.textContent = "No saved links yet.";
        empty.style.cssText = "color:#8b949e;padding:6px 0;font-size:12px;";
        panel.appendChild(empty);
        return;
      }

      items.forEach((it, idx) => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid rgba(110,118,129,0.2);";
        const a = document.createElement("a");
        a.href = it.url;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = it.title || it.url;
        a.style.cssText = "color:var(--qf-accent, #58a6ff);text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;";
        const del = document.createElement("button");
        del.type = "button";
        del.textContent = "×";
        del.style.cssText = "background:transparent;color:#8b949e;border:none;font-size:15px;cursor:pointer;padding:0 4px;";
        del.onclick = () => {
          const next = loadItems();
          next.splice(idx, 1);
          saveItems(next);
          render();
        };
        row.append(a, del);
        panel.appendChild(row);
      });
    }

    btn.onclick = () => {
      const open = panel.style.display === "block";
      panel.style.display = open ? "none" : "block";
      if (!open) render();
    };

    updateBadge();
    document.body.append(panel, btn);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
