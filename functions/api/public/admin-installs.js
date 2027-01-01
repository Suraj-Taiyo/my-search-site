(() => {
  if (!/admin/i.test(window.location.pathname + window.location.hash) && !new URLSearchParams(window.location.search).has("stats")) return;

  function init() {
    if (document.getElementById("qf-install-stats")) return;

    const card = document.createElement("div");
    card.id = "qf-install-stats";
    card.style.cssText = [
      "margin:16px auto",
      "max-width:460px",
      "padding:14px 16px",
      "border-radius:14px",
      "background:#161b22",
      "color:#f0f6fc",
      "border:1px solid rgba(110,118,129,0.45)",
      "font-family:system-ui,-apple-system,sans-serif",
      "font-size:13px"
    ].join(";");

    card.innerHTML = `
      <div style="font-weight:700;font-size:14px;margin-bottom:8px;">QuickFind Browser Installs</div>
      <div style="display:flex;gap:8px;margin-bottom:10px;">
        <input id="qf-adm-key" type="password" placeholder="Enter ADMIN_KEY" style="flex:1;background:#0d1117;color:#f0f6fc;border:1px solid rgba(110,118,129,0.45);border-radius:8px;padding:6px 8px;font-size:12px;" />
        <button id="qf-adm-load" type="button" style="background:#238636;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;">Check</button>
      </div>
      <div id="qf-adm-out" style="color:#8b949e;font-size:12.5px;">Enter your ADMIN_KEY and click Check.</div>
    `;

    document.body.appendChild(card);

    card.querySelector("#qf-adm-load").onclick = async () => {
      const key = (card.querySelector("#qf-adm-key").value || "").trim();
      const out = card.querySelector("#qf-adm-out");
      if (!key) {
        out.textContent = "Please enter your ADMIN_KEY first.";
        return;
      }
      out.textContent = "Loading…";
      try {
        const res = await fetch(`/api/install?key=${encodeURIComponent(key)}`);
        const data = await res.json();
        if (!data.ok) {
          out.textContent = `Error: ${data.error || "Unauthorized"}`;
          return;
        }
        out.innerHTML = `
          <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Total installs</span><strong style="color:#58a6ff;">${data.totalInstalls}</strong></div>
          <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Active (24 hours)</span><strong>${data.activeLast24Hours}</strong></div>
          <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Active (7 days)</span><strong>${data.activeLast7Days}</strong></div>
        `;
      } catch {
        out.textContent = "Could not reach /api/install.";
      }
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
