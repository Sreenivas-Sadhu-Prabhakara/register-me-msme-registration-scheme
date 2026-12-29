# Register Me — MSME registration wizard

A free, single-page wizard that helps a micro business get **formal status** — classifying
your enterprise, listing the exact fields and documents you will be asked for, and handing
you off to the **official government portal** to register. It never charges a fee and it does
not file anything for you. Part of the **Open MSME** family of free tools for micro and small
businesses in **India and the Philippines**.

## What it does

- **India (Udyam):** classifies your enterprise as **Micro, Small or Medium** from your
  investment in plant/machinery/equipment and your annual turnover, applies **both tests**
  (the higher class wins), **excludes export sales** from turnover, shows which test decided
  your class and the limits it used, then links you to the free Udyam portal. It also flags
  the informal-unit Udyam Assist route.
- **Philippines (DTI):** collects a proposed business name and territorial scope, estimates
  the registration fee and shows the five-year validity, then links you to the official
  BNRS portal.
- A **checklist** of the fields/documents each portal asks for, with a readiness count.
- **Print** the checklist, or **Reset** a section. Everything stays in your browser.

## Who it's for

Unregistered kirana / sari-sari owners (and other micro businesses) who want formal status for
loans and B2B, and who should never pay a tout for a registration that is free.

## The named rules it implements

| Rule | What the tool does | Source | As of |
|------|--------------------|--------|-------|
| MSME size limits, S.O. 1364(E) (21 Mar 2025), in force 1 Apr 2025 | Micro ≤ ₹2.5 cr investment & ≤ ₹10 cr turnover; Small ≤ ₹25 cr & ≤ ₹100 cr; Medium ≤ ₹125 cr & ≤ ₹500 cr. Both tests; higher class wins | <https://udyamregistration.gov.in/> | 2025-04-01 |
| Udyam registration is free | States ₹0 and links only to the official portal | <https://udyamregistration.gov.in/> | 2025-04-01 |
| Turnover excludes exports | Export sales subtracted before the turnover test | <https://udyamregistration.gov.in/> | 2025-04-01 |
| MSMED (Amendment) Act, 2026 — false-registration penalty | Warns that wilfully false details can bring ₹1,000–₹50,000 after one warning | [taxaj.com summary](https://www.taxaj.com/learn/msmed-amendment-act-2026-in-force-15-october/) | 2026-10-15 |
| DTI business-name fees & 5-year validity *(not government-confirmed in this build)* | Barangay ₱200, City/Municipality ₱500, Regional ₱1,000, National ₱2,000, + ₱30 documentary stamp tax; valid 5 years. Shown as **unverified** — confirm on the portal | <https://bnrs.dti.gov.ph/faq> | 2026-06 (reported) |

Every statutory value lives in one place — `assets/core.js`, in the `RULES` object — each
annotated with its source and effective date. The India limits are confirmed from the 2025
notification; the Philippine fees are **not** confirmed from the government portal in this
build and the tool marks them unverified both in the UI and here.

## Install and run

A static page — no build step, no dependencies, no network calls. Serve the folder:

```sh
python3 -m http.server 8436
```

Then open <http://localhost:8436/>, or open `index.html` directly.

Run the tests (Node 18+):

```sh
node --test
```

## Scope and accuracy (what it does NOT do)

- It **does not register you** and **cannot make you registered, compliant or eligible** —
  only the official government portal does that. It prepares and points.
- The India classification uses the 2025 limits and the two-test rule; it does not judge any
  other eligibility (sector schemes, subsidies) or your GST/tax position.
- It does not auto-fill the portal, submit anything, or send any message. Nothing you type
  leaves your browser; there are no outbound network calls.
- Philippine fees are indicative and marked unverified — **check the current fee schedule on
  the portal before you pay.** A DTI business-name registration reserves a name only; it is
  **not** a licence to operate.
- Amounts are held in integer paise/centavos (never binary floats). Commas are read only as
  Indian (`1,00,000`) or international (`100,000`) thousands separators; anything else is
  refused with a message.

MIT licensed. Part of Open MSME.
