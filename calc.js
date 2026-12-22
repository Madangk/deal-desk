/*
 * Deal desk: pricing, deal economics and approval rules. Pure functions, no DOM.
 * The price book is for a fictional data platform ("Northwind Data Cloud").
 */
(function (root) {
  "use strict";

  const PRICE_BOOK = {
    currency: "USD",
    editions: {
      standard: { name: "Standard", annual: 24000, cost: 0.10 },
      enterprise: { name: "Enterprise", annual: 60000, cost: 0.10 },
    },
    credits: {
      listPerCredit: 3.0,
      costPerCredit: 0.8,
      // Graduated volume tiers on credits bought per year (like tax bands).
      tiers: [
        { upTo: 100000, discount: 0 },
        { upTo: 500000, discount: 0.10 },
        { upTo: 1000000, discount: 0.15 },
        { upTo: Infinity, discount: 0.20 },
      ],
    },
    support: {
      standard: { name: "Standard", rate: 0 },
      premium: { name: "Premium", rate: 0.15 },
      mission: { name: "Mission-critical", rate: 0.25 },
      costShare: 0.40,
    },
    services: { perDay: 2000, costPerDay: 1100 },
    training: { perSeat: 500, costPerSeat: 150 },
  };

  const RULES = {
    discountBands: [
      { max: 0.10, approver: "Account Executive" },
      { max: 0.20, approver: "Sales Manager" },
      { max: 0.30, approver: "Regional VP" },
      { max: 1.00, approver: "CRO + Deal Desk" },
    ],
    marginFloor: 0.60,
    tcvExecReview: 1000000,
    maxStandardTerm: 3,
    standardPayment: ["annual", "prepaid"],
  };

  const PAYMENT = {
    annual: "Annual in advance",
    prepaid: "Multi-year prepaid",
    quarterly: "Quarterly in advance",
    monthly: "Monthly in arrears",
  };

  const round = v => Math.round(v * 100) / 100;

  /** List value of credits after graduated volume tiers. */
  function creditsListAfterVolume(credits, pb = PRICE_BOOK) {
    let remaining = Math.max(0, credits), lower = 0, total = 0;
    for (const t of pb.credits.tiers) {
      const band = Math.min(remaining, t.upTo - lower);
      if (band <= 0) break;
      total += band * pb.credits.listPerCredit * (1 - t.discount);
      remaining -= band;
      lower = t.upTo;
    }
    return total;
  }

  /**
   * deal = { term, edition, credits: [y1, y2, ...], support, servicesDays, trainingSeats,
   *          recurringDiscount, servicesDiscount, payment }
   * Discounts are decimals (0.15 = 15%).
   */
  function priceDeal(deal, pb = PRICE_BOOK) {
    const term = Math.max(1, Math.round(deal.term || 1));
    const edition = pb.editions[deal.edition] || pb.editions.standard;
    const support = pb.support[deal.support] || pb.support.standard;
    const rd = clamp(deal.recurringDiscount || 0, 0, 1);
    const sd = clamp(deal.servicesDiscount || 0, 0, 1);
    const credits = Array.from({ length: term }, (_, i) => Math.max(0, (deal.credits || [])[i] ?? (deal.credits || [0]).slice(-1)[0] ?? 0));

    const years = credits.map((c, i) => {
      const platformList = edition.annual;
      const creditsFullList = c * pb.credits.listPerCredit;
      const creditsList = creditsListAfterVolume(c, pb);
      const subList = platformList + creditsList;
      const subNet = subList * (1 - rd);
      const supportNet = subNet * support.rate;
      const recurringNet = subNet + supportNet;
      const recurringFullList = (platformList + creditsFullList) * (1 + support.rate);

      const servicesList = i === 0 ? (deal.servicesDays || 0) * pb.services.perDay + (deal.trainingSeats || 0) * pb.training.perSeat : 0;
      const oneTimeNet = servicesList * (1 - sd);

      const cost = platformList * edition.cost + c * pb.credits.costPerCredit + supportNet * pb.support.costShare +
        (i === 0 ? (deal.servicesDays || 0) * pb.services.costPerDay + (deal.trainingSeats || 0) * pb.training.costPerSeat : 0);

      return {
        year: i + 1, credits: c,
        platformList, creditsFullList, creditsList, volumeSavings: creditsFullList - creditsList,
        subNet, supportNet, recurringNet, recurringFullList, oneTimeList: servicesList, oneTimeNet,
        totalNet: recurringNet + oneTimeNet, cost,
      };
    });

    const sum = k => years.reduce((a, y) => a + y[k], 0);
    const tcv = sum("totalNet");
    const recurringTotal = sum("recurringNet");
    const fullList = sum("recurringFullList");
    const cost = sum("cost");
    const result = {
      term, edition: edition.name, support: support.name, payment: deal.payment || "annual", years,
      tcv: round(tcv),
      acvYear1: round(years[0].recurringNet),
      arrExit: round(years[term - 1].recurringNet),
      averageAcv: round(recurringTotal / term),
      oneTime: round(sum("oneTimeNet")),
      recurringDiscount: rd,
      effectiveDiscount: fullList ? 1 - recurringTotal / fullList : 0,   // volume tiers + negotiated
      volumeSavings: round(sum("volumeSavings")),
      grossMargin: tcv ? (tcv - cost) / tcv : 0,
      downRamp: credits.some((c, i) => i > 0 && c < credits[i - 1]),
      upRamp: credits.some((c, i) => i > 0 && c > credits[i - 1]),
    };
    result.approvals = approvals(deal, result);
    result.giveGets = giveGets(deal, result);
    return result;
  }

  function approvals(deal, r, rules = RULES) {
    const out = [];
    const band = rules.discountBands.find(b => r.recurringDiscount <= b.max + 1e-9);
    out.push({ approver: band.approver, reason: `Recurring discount of ${pct(r.recurringDiscount)}`, level: rules.discountBands.indexOf(band) });
    if ((deal.servicesDiscount || 0) > 0) out.push({ approver: "Services Director", reason: `Services discount of ${pct(deal.servicesDiscount)}`, level: 1 });
    if (!rules.standardPayment.includes(r.payment)) out.push({ approver: "Finance", reason: `Non-standard payment terms (${PAYMENT[r.payment] || r.payment})`, level: 1 });
    if (r.term > rules.maxStandardTerm) out.push({ approver: "Legal + Deal Desk", reason: `Term of ${r.term} years is above the ${rules.maxStandardTerm}-year standard`, level: 2 });
    if (r.downRamp) out.push({ approver: "Deal Desk", reason: "Commitment goes down in a later year (down-ramp)", level: 2 });
    if (r.grossMargin < rules.marginFloor) out.push({ approver: "CFO", reason: `Gross margin ${pct(r.grossMargin)} is below the ${pct(rules.marginFloor)} floor`, level: 3 });
    if (r.tcv >= rules.tcvExecReview) out.push({ approver: "CRO", reason: `TCV of ${fmt(r.tcv)} needs executive review`, level: 3 });
    // one row per approver, keep the first reason order
    const seen = new Map();
    for (const a of out) seen.has(a.approver) ? seen.get(a.approver).reasons.push(a.reason) : seen.set(a.approver, { ...a, reasons: [a.reason] });
    // The CRO already signs when the discount needs "CRO + Deal Desk": fold the TCV review into that step.
    if (seen.has("CRO") && seen.has("CRO + Deal Desk")) {
      seen.get("CRO + Deal Desk").reasons.push(...seen.get("CRO").reasons);
      seen.get("CRO + Deal Desk").level = Math.max(seen.get("CRO + Deal Desk").level, seen.get("CRO").level);
      seen.delete("CRO");
    }
    return [...seen.values()].sort((a, b) => a.level - b.level).map(({ approver, reasons, level }) => ({ approver, reasons, level }));
  }

  function giveGets(deal, r) {
    const gets = [];
    if (r.recurringDiscount > 0.10 && r.term === 1) gets.push("Ask for a 2 or 3 year term in return for the discount.");
    if (r.recurringDiscount > 0.10 && !["annual", "prepaid"].includes(r.payment)) gets.push("Ask for annual payment in advance instead of quarterly or monthly billing.");
    if (r.recurringDiscount > 0.15) gets.push("Ask for a public case study or reference call within 6 months.");
    if (r.recurringDiscount > 0.20) gets.push("Tie the extra discount to signature by quarter-end.");
    if (r.term > 1 && !r.upRamp && !r.downRamp) gets.push("Consider a ramp: a lower year-1 commitment that grows, instead of a flat discount.");
    if (r.downRamp) gets.push("Replace the down-ramp with a flat commitment and a smaller discount, or a ramp that grows.");
    if ((deal.servicesDiscount || 0) > 0) gets.push("Hold services at list where possible: services discounts rarely change the decision.");
    if (r.grossMargin < RULES.marginFloor) gets.push("Margin is below the floor: reduce credits discount or move to a higher edition.");
    return gets;
  }

  function clamp(v, a, b) { return Math.min(b, Math.max(a, Number(v) || 0)); }
  function pct(v) { return `${Math.round(v * 1000) / 10}%`; }
  function fmt(v) {
    const a = Math.abs(v), s = v < 0 ? "-" : "";
    if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(2)}M`;
    if (a >= 1e3) return `${s}$${(a / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
    return `${s}$${Math.round(a)}`;
  }

  const api = { PRICE_BOOK, RULES, PAYMENT, priceDeal, creditsListAfterVolume, approvals, giveGets, fmt, pct };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DealDesk = api;
})(this);
