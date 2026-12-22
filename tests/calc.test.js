// Run with: node --test tests/*.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { priceDeal, creditsListAfterVolume, fmt, pct } = require("../calc.js");

const base = {
  term: 1, edition: "standard", credits: [50000], support: "standard",
  servicesDays: 0, trainingSeats: 0, recurringDiscount: 0, servicesDiscount: 0, payment: "annual",
};

test("graduated volume tiers on credits", () => {
  assert.equal(creditsListAfterVolume(100000), 300000);
  // 100k at $3 + 50k at $2.70
  assert.equal(creditsListAfterVolume(150000), 300000 + 135000);
  // 100k@3 + 400k@2.7 + 500k@2.55 + 100k@2.4
  assert.equal(creditsListAfterVolume(1100000), 300000 + 1080000 + 1275000 + 240000);
});

test("simple list-price deal", () => {
  const r = priceDeal(base);
  assert.equal(r.acvYear1, 24000 + 150000);
  assert.equal(r.tcv, 174000);
  assert.equal(r.effectiveDiscount, 0);
  assert.deepEqual(r.approvals.map(a => a.approver), ["Account Executive"]);
});

test("discount, premium support and services", () => {
  const r = priceDeal({ ...base, recurringDiscount: 0.2, support: "premium", servicesDays: 10, servicesDiscount: 0.1 });
  const subNet = 174000 * 0.8;
  assert.equal(r.acvYear1, Math.round(subNet * 1.15 * 100) / 100);
  assert.equal(r.oneTime, 18000);
  assert.ok(r.tcv > r.acvYear1);
  const who = r.approvals.map(a => a.approver);
  assert.ok(who.includes("Sales Manager"));
  assert.ok(who.includes("Services Director"));
});

test("ramped multi-year deal: TCV, exit ARR and volume savings", () => {
  const r = priceDeal({ ...base, term: 3, edition: "enterprise", credits: [100000, 200000, 300000] });
  assert.equal(r.years.length, 3);
  assert.equal(r.acvYear1, 60000 + 300000);
  assert.equal(r.arrExit, 60000 + 300000 + 200000 * 2.7);
  assert.ok(r.upRamp && !r.downRamp);
  assert.ok(r.volumeSavings > 0);
  assert.ok(r.effectiveDiscount > 0); // volume tiers alone count as discount vs full list
});

test("missing ramp years repeat the last value", () => {
  const r = priceDeal({ ...base, term: 3, credits: [80000] });
  assert.deepEqual(r.years.map(y => y.credits), [80000, 80000, 80000]);
});

test("approval triggers", () => {
  const r = priceDeal({ ...base, term: 4, credits: [400000, 300000, 300000, 300000], recurringDiscount: 0.35, payment: "monthly" });
  const who = r.approvals.map(a => a.approver);
  for (const a of ["CRO + Deal Desk", "Finance", "Legal + Deal Desk", "Deal Desk"]) assert.ok(who.includes(a), a);
  // the CRO appears once, with the TCV review folded in
  assert.ok(!who.includes("CRO"));
  // sorted by level, lowest first
  const levels = r.approvals.map(a => a.level);
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b));
});

test("margin floor sends the deal to the CFO", () => {
  const r = priceDeal({ ...base, credits: [2000000], recurringDiscount: 0.45 });
  assert.ok(r.grossMargin < 0.6);
  assert.ok(r.approvals.some(a => a.approver === "CFO"));
});

test("give-gets react to the deal shape", () => {
  const r = priceDeal({ ...base, recurringDiscount: 0.25, payment: "quarterly" });
  const text = r.giveGets.join(" ");
  assert.match(text, /2 or 3 year term/);
  assert.match(text, /annual payment/);
  assert.match(text, /case study/);
});

test("formatting", () => {
  assert.equal(fmt(1250000), "$1.25M");
  assert.equal(fmt(174000), "$174K");
  assert.equal(fmt(18500), "$18.5K");
  assert.equal(pct(0.125), "12.5%");
});
