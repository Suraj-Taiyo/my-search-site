(() => {
  const INPUT_SELECTOR = 'input[type="search"], input[name="q"], #search-input, #searchInput, #q';

  // Safe arithmetic parser (no eval / Function)
  function evalMath(raw) {
    let expr = raw
      .trim()
      .toLowerCase()
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/−/g, "-")
      .replace(/\bpi\b/g, String(Math.PI));

    // Support "20% of 500"
    const pctOf = expr.match(/^(-?\d+(?:\.\d+)?)\s*%\s*of\s*(-?\d+(?:\.\d+)?)$/);
    if (pctOf) return (parseFloat(pctOf[1]) / 100) * parseFloat(pctOf[2]);

    // Must look like math (contains at least one operator or sqrt)
    if (!/[+\-*/^%]|sqrt\s*\(/.test(expr)) return null;
    if (!/^[\d\s+\-*/^%().sqrt]+$/.test(expr)) return null;

    // Replace sqrt(...) cleanly before tokenizing
    expr = expr.replace(/\bsqrt\s*\(([^()]+)\)/g, (_, inner) => {
      const val = evalMath(inner);
      return val === null || val < 0 ? "NaN" : String(Math.sqrt(val));
    });
    if (expr.includes("NaN")) return null;

    const tokens = expr.match(/\d+(?:\.\d+)?|[+\-*/^%()]/g);
    if (!tokens || tokens.join("") !== expr.replace(/\s+/g, "")) return null;

    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpr() {
      let left = parseTerm();
      while (peek() === "+" || peek() === "-") {
        const op = consume();
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parsePower();
      while (peek() === "*" || peek() === "/" || peek() === "%") {
        const op = consume();
        const right = parsePower();
        if (op === "*") left *= right;
        else if (op === "/") {
          if (right === 0) return NaN;
          left /= right;
        } else left %= right;
      }
      return left;
    }

    function parsePower() {
      let base = parseUnary();
      if (peek() === "^") {
        consume();
        base = Math.pow(base, parsePower());
      }
      return base;
    }

    function parseUnary() {
      if (peek() === "-") { consume(); return -parseUnary(); }
      if (peek() === "+") { consume(); return parseUnary(); }
      if (peek() === "(") {
        consume();
        const val = parseExpr();
        if (consume() !== ")") return NaN;
        return val;
      }
      const num = parseFloat(consume());
      return Number.isFinite(num) ? num : NaN;
    }

    const res = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(res)) return null;
    return res;
  }

  // Unit conversions
  const LENGTH = {
    mm: 0.001, cm: 0.01, m: 1, meter: 1, meters: 1,
    km: 1000, in: 0.0254, inch: 0.0254, inches: 0.0254,
    ft: 0.3048, foot: 0.3048, feet: 0.3048,
    yd: 0.9144, yard: 0.9144, yards: 0.9144,
    mi: 1609.344, mile: 1609.344, miles: 1609.344
  };
  const WEIGHT = {
    mg: 0.001, g: 1, gram: 1, grams: 1,
    kg: 1000, lb: 453.59237, lbs: 453.59237, pound: 453.59237, pounds: 453.59237,
    oz: 28.349523125
  };
  const DATA = {
    b: 1, byte: 1, bytes: 1,
    kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4
  };

  function normTemp(u) {
    if (/^(c|celsius|degc)$/.test(u)) return "c";
    if (/^(f|fahrenheit|degf)$/.test(u)) return "f";
    if (/^(k|kelvin)$/.test(u)) return "k";
    return null;
  }

  function formatNum(n) {
    if (!Number.isFinite(n)) return "";
    return Number(n.toPrecision(10)).toLocaleString(undefined, { maximumFractionDigits: 6 });
  }

  function convertUnits(raw) {
    const m = raw.trim().toLowerCase().match(/^(-?\d+(?:\.\d+)?)\s*([a-z]+)\s+(?:to|in|into|=)\s+([a-z]+)$/);
    if (!m) return null;
    const val = parseFloat(m[1]);
    const from = m[2];
    const to = m[3];

    if (LENGTH[from] && LENGTH[to]) {
      return { value: (val * LENGTH[from]) / LENGTH[to], label: `${formatNum(val)} ${from} =`, unit: to };
    }
    if (WEIGHT[from] && WEIGHT[to]) {
      return { value: (val * WEIGHT[from]) / WEIGHT[to], label: `${formatNum(val)} ${from} =`, unit: to };
    }
    if (DATA[from] && DATA[to]) {
      return { value: (val * DATA[from]) / DATA[to], label: `${formatNum(val)} ${from.toUpperCase()} =`, unit: to.toUpperCase() };
    }
    const tf = normTemp(from), tt = normTemp(to);
    if (tf && tt) {
      let c = tf === "c" ? val : tf === "f" ? (val - 32) * (5 / 9) : val - 273.15;
      let out = tt === "c" ? c : tt === "f" ? c * (9 / 5) + 32 : c + 273.15;
      return { value: out, label: `${formatNum(val)} °${tf.toUpperCase()} =`, unit: `°${tt.toUpperCase()}` };
    }
    return null;
  }

  function compute(query) {
    if (!query || query.trim().length < 3) return null;
    const unitRes = convertUnits(query);
    if (unitRes) {
      return { label: unitRes.label, result: `${formatNum(unitRes.value)} ${unitRes.unit}`, copy: String(Number(unitRes.value.toPrecision(10))) };
    }
    const mathRes = evalMath(query);
    if (mathRes !== null) {
      return { label: `${query.trim()} =`, result: formatNum(mathRes), copy: String(Number(mathRes.toPrecision(10))) };
    }
    return null;
  }

  function getCard() {
    let card = document.getElementById("qf-calc-card");
    if (card) return card;
    card = document.createElement("div");
    card.id = "qf-calc-card";
    card.style.cssText = [
      "position:fixed",
      "z-index:99990",
      "display:none",
      "align-items:center",
      "justify-content:space-between",
      "gap:12px",
      "padding:10px 14px",
      "border-radius:12px",
      "background:#161b22",
      "color:#f0f6fc",
      "border:1px solid rgba(88,166,255,0.45)",
      "box-shadow:0 10px 26px rgba(0,0,0,0.38)",
      "font-family:system-ui,-apple-system,sans-serif",
      "cursor:pointer"
    ].join(";");
    card.title = "Click to copy answer";
    card.innerHTML = '<div><div id="qf-calc-label" style="font-size:11.5px;color:#8b949e;"></div><div id="qf-calc-val" style="font-size:18px;font-weight:700;color:#58a6ff;"></div></div><span id="qf-calc-copy" style="font-size:11.5px;color:#c9d1d9;border:1px solid rgba(110,118,129,0.45);border-radius:7px;padding:4px 8px;">Copy</span>';
    card.addEventListener("click", () => {
      const val = card.dataset.copy || "";
      if (!val || !navigator.clipboard) return;
      navigator.clipboard.writeText(val).then(() => {
        const badge = document.getElementById("qf-calc-copy");
        if (badge) {
          badge.textContent = "Copied!";
          setTimeout(() => { badge.textContent = "Copy"; }, 1200);
        }
      }).catch(() => {});
    });
    document.body.appendChild(card);
    return card;
  }

  function updateForInput(input) {
    const card = getCard();
    const out = compute(input.value);
    if (!out) {
      card.style.display = "none";
      return;
    }
    const rect = input.getBoundingClientRect();
    card.style.left = `${Math.max(12, rect.left)}px`;
    card.style.top = `${Math.min(window.innerHeight - 76, rect.bottom + 8)}px`;
    card.style.width = `${Math.min(window.innerWidth - 24, Math.max(240, rect.width))}px`;
    card.dataset.copy = out.copy;
    document.getElementById("qf-calc-label").textContent = out.label;
    document.getElementById("qf-calc-val").textContent = out.result;
    card.style.display = "flex";
  }

  function init() {
    document.addEventListener("input", (e) => {
      if (e.target && e.target.matches && e.target.matches(INPUT_SELECTOR)) {
        updateForInput(e.target);
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const card = document.getElementById("qf-calc-card");
        if (card) card.style.display = "none";
      }
    });
    window.addEventListener("resize", () => {
      const card = document.getElementById("qf-calc-card");
      if (card) card.style.display = "none";
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
