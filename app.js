/* Deal desk UI. Pricing and rules live in calc.js. */
(function () {
  "use strict";
  const { priceDeal, fmt, pct, PAYMENT } = window.DealDesk;
  const $ = id => document.getElementById(id);

  const EXAMPLES = {
    starter: { customer: "Saffron Foods", edition: "standard", term: 1, credits: [40000], support: "standard", servicesDays: 3, trainingSeats: 5, recurringDiscount: 5, servicesDiscount: 0, payment: "annual" },
    ramp: { customer: "Northwind Payments", edition: "enterprise", term: 3, credits: [150000, 250000, 350000], support: "premium", servicesDays: 15, trainingSeats: 20, recurringDiscount: 12, servicesDiscount: 0, payment: "annual" },
    stretch: { customer: "Bluepeak Lending", edition: "enterprise", term: 1, credits: [600000], support: "mission", servicesDays: 20, trainingSeats: 0, recurringDiscount: 32, servicesDiscount: 20, payment: "quarterly" },
  };
  const FIELDS = ["customer", "edition", "term", "support", "servicesDays", "trainingSeats", "recurringDiscount", "servicesDiscount", "payment"];

  function renderCreditInputs(term, values) {
    const box = $("credits");
    const current = values || [...box.querySelectorAll("input")].map(i => Number(i.value) || 0);
    box.innerHTML = "";
    for (let i = 0; i < term; i++) {
      const v = current[i] ?? current[current.length - 1] ?? 0;
      box.insertAdjacentHTML("beforeend", `<label>Year ${i + 1}<input type="number" min="0" step="10000" data-year="${i}" value="${v}"></label>`);
    }
    box.querySelectorAll("input").forEach(el => el.addEventListener("input", render));
  }

  function load(d) {
    FIELDS.forEach(f => { $(f).value = d[f]; });
    renderCreditInputs(Number(d.term), d.credits);
    render();
  }

  function read() {
    return {
      customer: $("customer").value.trim(),
      edition: $("edition").value,
      term: Number($("term").value),
      credits: [...$("credits").querySelectorAll("input")].map(i => Number(i.value) || 0),
      support: $("support").value,
      servicesDays: Number($("servicesDays").value) || 0,
      trainingSeats: Number($("trainingSeats").value) || 0,
      recurringDiscount: (Number($("recurringDiscount").value) || 0) / 100,
      servicesDiscount: (Number($("servicesDiscount").value) || 0) / 100,
      payment: $("payment").value,
    };
  }

  let last = null;
  function render() {
    const deal = read();
    const r = priceDeal(deal);
    last = { deal, r };

    $("k-tcv").textContent = fmt(r.tcv);
    $("k-acv").textContent = fmt(r.acvYear1);
    $("k-arr").textContent = fmt(r.arrExit);
    $("k-disc").textContent = pct(r.effectiveDiscount);
    $("k-disc-note").textContent = `${pct(r.recurringDiscount)} negotiated + volume tiers`;
    const m = $("k-margin");
    m.textContent = pct(r.grossMargin);
    m.className = r.grossMargin < 0.6 ? "bad" : r.grossMargin < 0.7 ? "warn" : "";

    const ys = r.years;
    const head = `<thead><tr><th></th>${ys.map(y => `<th>Year ${y.year}</th>`).join("")}</tr></thead>`;
    const body = [
      ["Compute credits", y => y.credits.toLocaleString("en-US"), "sub"],
      ["Platform (" + r.edition + ")", y => fmt(y.platformList * (1 - r.recurringDiscount))],
      ["Credits after volume tiers", y => fmt(y.creditsList * (1 - r.recurringDiscount))],
      ["Support (" + r.support + ")", y => fmt(y.supportNet)],
      ["Recurring (ACV)", y => fmt(y.recurringNet), "total"],
      ["Services and training", y => y.oneTimeNet ? fmt(y.oneTimeNet) : "–"],
      ["Total billed", y => fmt(y.totalNet), "total"],
    ].map(([l, f, c]) => `<tr class="${c || ""}"><td>${l}</td>${ys.map(y => `<td class="${c === "sub" ? "sub" : ""}">${f(y)}</td>`).join("")}</tr>`).join("");
    $("years").innerHTML = head + `<tbody>${body}</tbody>`;

    $("approvals").innerHTML = r.approvals.map(a =>
      `<li class="${a.level >= 3 ? "exec" : ""}"><b>${a.approver}</b><span class="why">${a.reasons.join("; ")}</span></li>`).join("");
    $("gets").innerHTML = r.giveGets.length
      ? r.giveGets.map(g => `<li>${g}</li>`).join("")
      : `<li class="none">Nothing to trade: this deal is at standard terms.</li>`;

    const name = deal.customer || "Customer";
    $("q-title").textContent = `Quote summary: ${name}`;
    $("q-sub").textContent = `${r.term}-year ${r.edition} · ${PAYMENT[r.payment]} · prepared ${new Date().toLocaleDateString("en-GB")}`;
    history.replaceState(null, "", "#" + encode(deal));
  }

  function encode(deal) {
    const p = new URLSearchParams();
    FIELDS.forEach(f => p.set(f, f.endsWith("Discount") ? Math.round(deal[f] * 1000) / 10 : deal[f]));
    p.set("credits", deal.credits.join("-"));
    return p.toString();
  }
  function decode(hash) {
    const p = new URLSearchParams(hash.replace(/^#/, ""));
    if (!p.has("edition")) return null;
    const d = {};
    FIELDS.forEach(f => d[f] = p.get(f) ?? "");
    d.credits = (p.get("credits") || "0").split("-").map(Number);
    return d;
  }

  function summary() {
    const { deal, r } = last;
    const lines = [
      `Deal Desk request: ${deal.customer || "Customer"}`,
      `${r.term}-year ${r.edition}, ${r.support} support, ${PAYMENT[r.payment]}`,
      `Credits by year: ${deal.credits.slice(0, r.term).map(c => c.toLocaleString("en-US")).join(" / ")}`,
      `TCV ${fmt(r.tcv)} | Year-1 ACV ${fmt(r.acvYear1)} | Exit ARR ${fmt(r.arrExit)}`,
      `Discount ${pct(r.recurringDiscount)} negotiated (${pct(r.effectiveDiscount)} effective) | Gross margin ${pct(r.grossMargin)}`,
      ``,
      `Approvals needed:`,
      ...r.approvals.map((a, i) => `${i + 1}. ${a.approver}: ${a.reasons.join("; ")}`),
    ];
    if (r.giveGets.length) lines.push("", "Proposed give-gets:", ...r.giveGets.map(g => `- ${g}`));
    lines.push("", `Model: ${location.href}`);
    return lines.join("\n");
  }

  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg); } catch (e) { window.prompt("Copy this:", text); }
  }
  function toast(msg) { const t = $("toast"); t.textContent = msg; setTimeout(() => (t.textContent = ""), 2500); }

  FIELDS.forEach(f => $(f).addEventListener("input", render));
  $("term").addEventListener("change", () => { renderCreditInputs(Number($("term").value)); render(); });
  $("example").addEventListener("change", e => { if (EXAMPLES[e.target.value]) load(EXAMPLES[e.target.value]); });
  $("copy-summary").addEventListener("click", () => copy(summary(), "Summary copied"));
  $("copy-link").addEventListener("click", () => copy(location.href, "Link copied"));
  $("print").addEventListener("click", () => window.print());

  const fromUrl = decode(location.hash);
  if (fromUrl) {
    fromUrl.recurringDiscount = Number(fromUrl.recurringDiscount);
    fromUrl.servicesDiscount = Number(fromUrl.servicesDiscount);
    load(fromUrl);
  } else {
    $("example").value = "ramp";
    load(EXAMPLES.ramp);
  }
})();
