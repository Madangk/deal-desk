# Deal Desk

A browser-based quoting tool for enterprise SaaS deals. Shape a deal (edition, term, a consumption ramp, support, services, discounts and payment terms) and see what it's worth, what it costs, **who has to approve it**, and what to ask for in return, before the quote goes out.

**▶ Live app:** https://madangk.github.io/deal-desk/

Built by **Madan Gopal Koushik**, Senior Enterprise Account Executive, with AI coding tools. The price book is for a fictional data platform.

![Deal Desk with a heavily discounted enterprise deal](docs/deal-desk.png)

---

## Why I built it

Most deals that stall late don't stall on the buyer's side. They stall in the approval chain: a discount nobody pre-cleared, quarterly billing Finance won't accept, a margin the CFO has to sign off. Knowing the approval path while the deal is still being shaped lets a seller trade properly and get approvals moving early.

## What it does

| Area | Details |
|---|---|
| **Pricing** | Platform edition, compute credits with **graduated volume tiers**, support as a % of subscription, services and training |
| **Deal shape** | 1 to 5 year terms, a different commitment each year (**ramp**), negotiated discount, payment terms |
| **Deal economics** | TCV, year-1 ACV, ARR at end of term, effective discount (negotiated + volume tiers), **gross margin** |
| **Approval path** | Who signs, in order, and why: discount bands, services discounts, non-standard payment, long terms, down-ramps, a margin floor and an executive review threshold |
| **Give-gets** | What to ask for in return, based on the deal's shape: longer term, annual prepay, a case study, signature by quarter-end, a ramp instead of a flat discount |
| **Sharing** | Copy a summary for the Deal Desk channel, copy a link that reopens the exact deal, or print a clean quote summary |

### Approval rules (all editable in `calc.js`)

| Trigger | Approver |
|---|---|
| Recurring discount up to 10% / 20% / 30% / above | AE / Sales Manager / Regional VP / CRO + Deal Desk |
| Any services discount | Services Director |
| Quarterly or monthly billing | Finance |
| Term longer than 3 years | Legal + Deal Desk |
| Commitment drops in a later year | Deal Desk |
| Gross margin below 60% | CFO |
| TCV of $1M or more | CRO |

## How it works

```mermaid
flowchart LR
    A[Deal inputs] --> B[priceDeal<br/>price book + volume tiers]
    B --> C[Deal economics<br/>TCV, ACV, ARR, margin]
    C --> D[approvals<br/>rules → ordered sign-offs]
    C --> E[giveGets<br/>what to trade]
    D & E --> F[Summary, share link,<br/>printable quote]
```

| File | What it does |
|---|---|
| `calc.js` | Price book, approval rules and all the maths, kept apart from the page so it can be tested |
| `app.js` | Inputs, the yearly table, approval path, share links and the Deal Desk summary |
| `index.html`, `styles.css` | Layout, responsive on mobile, and a print style for the quote |
| `tests/calc.test.js` | 9 tests: volume tiers, ramps, discounts, margin floor and every approval trigger |

Plain JavaScript with no libraries or build step. Run the tests with [Node.js](https://nodejs.org) 18+:

```bash
node --test tests/*.test.js
```

## Related

- [cloud-roi-calculator](https://github.com/Madangk/cloud-roi-calculator): the buyer's business case behind the deal
- [sales-capacity-model](https://github.com/Madangk/sales-capacity-model) · [territory-planner](https://github.com/Madangk/territory-planner) · [call-insights](https://github.com/Madangk/call-insights)
- [meddpicc-deal-kit](https://github.com/Madangk/meddpicc-deal-kit): includes a mutual action plan for the paper process

📫 [LinkedIn](https://www.linkedin.com/in/madankoushik/) · 🌐 [Portfolio](https://madangk.github.io/madankoushikportfolio/)
