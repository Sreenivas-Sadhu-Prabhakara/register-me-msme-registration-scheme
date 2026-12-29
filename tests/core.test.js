"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const C = require("../assets/core.js");

// ---- parseAmount: comma handling (trap 25) ----
test("parses an Indian-grouped amount", () => {
  assert.deepEqual(C.parseAmount("10,00,000"), { ok: true, minor: 100000000 }); // 10 lakh rupees
});
test("parses an international-grouped amount", () => {
  assert.deepEqual(C.parseAmount("100,000"), { ok: true, minor: 10000000 }); // 1 lakh rupees
});
test("parses a crore amount with Indian grouping", () => {
  assert.deepEqual(C.parseAmount("2,50,00,000"), { ok: true, minor: 2500000000 }); // 2.5 crore
});
test("refuses a decimal comma (80,50 is not 8050)", () => {
  const r = C.parseAmount("80,50");
  assert.equal(r.ok, false);
  assert.match(r.reason, /80,50/);
});
test("refuses a misplaced thousands group (1,00,00)", () => {
  assert.equal(C.parseAmount("1,00,00").ok, false);
});
test("refuses 1,5", () => {
  assert.equal(C.parseAmount("1,5").ok, false);
});
test("parses a plain number with a decimal point", () => {
  assert.deepEqual(C.parseAmount("1000.50"), { ok: true, minor: 100050 });
});
test("blank is empty, not an error", () => {
  assert.deepEqual(C.parseAmount("  "), { ok: false, empty: true });
});
test("refuses letters", () => {
  assert.equal(C.parseAmount("ten lakh").ok, false);
});
test("strips a leading currency mark", () => {
  assert.deepEqual(C.parseAmount("₹1,00,000"), { ok: true, minor: 10000000 });
});
test("refuses more than two fractional digits", () => {
  assert.equal(C.parseAmount("100.555").ok, false);
});

// ---- round-trip: every value the tool writes back must re-parse (trap 25) ----
test("formatAmount round-trips through parseAmount", () => {
  for (const minor of [0, 150000, 100000000, 2500000000, 499999999900, 100050]) {
    const s = C.formatAmount(minor);
    const back = C.parseAmount(s);
    assert.equal(back.ok, true, `"${s}" should re-parse`);
    assert.equal(back.minor, minor, `"${s}" -> ${back.minor}, expected ${minor}`);
  }
});
test("formatAmount uses Indian grouping", () => {
  assert.equal(C.formatAmount(2500000000), "2,50,00,000");
  assert.equal(C.formatAmount(10000000000), "10,00,00,000");
});

// ---- classify: both tests, exports excluded, 2025 limits ----
const P = (s) => C.parseAmount(s);

test("micro when both investment and turnover are within micro limits", () => {
  const v = C.classify({ investment: P("20,00,000"), turnover: P("50,00,000"), exports: null });
  assert.equal(v.status, "ok");
  assert.equal(v.className, "micro");
});
test("the higher test governs: micro investment but small turnover => small", () => {
  // investment 1 cr (micro), turnover 50 cr (small)
  const v = C.classify({ investment: P("1,00,00,000"), turnover: P("50,00,00,000"), exports: null });
  assert.equal(v.className, "small");
  assert.equal(v.governedBy, "turnover");
});
test("exports are excluded from turnover", () => {
  // turnover 12 cr gross, exports 3 cr => net 9 cr (<=10 cr) => micro with micro investment
  const withExports = C.classify({ investment: P("50,00,000"), turnover: P("12,00,00,000"), exports: P("3,00,00,000") });
  assert.equal(withExports.className, "micro");
  // same turnover, no exports excluded => small
  const noExports = C.classify({ investment: P("50,00,000"), turnover: P("12,00,00,000"), exports: null });
  assert.equal(noExports.className, "small");
});
test("turnover exactly at the 10 cr micro ceiling is micro (inclusive)", () => {
  const v = C.classify({ investment: P("1,00,000"), turnover: P("10,00,00,000"), exports: null });
  assert.equal(v.className, "micro");
});
test("one rupee over the 10 cr micro ceiling is small", () => {
  const v = C.classify({ investment: P("1,00,000"), turnover: P("10,00,00,001"), exports: null });
  assert.equal(v.className, "small");
});
test("above the medium limit is not an MSME, not a reassuring class", () => {
  // turnover 600 cr is above the 500 cr medium ceiling
  const v = C.classify({ investment: P("5,00,00,000"), turnover: P("6,00,00,00,000"), exports: null });
  assert.equal(v.status, "not_msme");
  assert.equal(v.className, null);
});
test("missing a required figure is incomplete, never a default class", () => {
  const v = C.classify({ investment: P("20,00,000"), turnover: null, exports: null });
  assert.equal(v.status, "incomplete");
  assert.equal(v.className, undefined);
});
test("an invalid figure is incomplete, not silently zero", () => {
  const v = C.classify({ investment: P("20,00,000"), turnover: P("80,50"), exports: null });
  assert.equal(v.status, "incomplete");
});
test("an invalid exports figure is incomplete, not silently dropped to zero", () => {
  // inv 2 cr, turnover 12 cr both valid, but exports typed as a decimal comma.
  // It must not classify on the gross 12 cr turnover (which would read Small).
  const v = C.classify({ investment: P("2,00,00,000"), turnover: P("12,00,00,000"), exports: P("80,50") });
  assert.equal(v.status, "incomplete");
  assert.equal(v.className, undefined);
});
test("classification always carries the limits and source it used", () => {
  const v = C.classify({ investment: null, turnover: null, exports: null });
  assert.ok(Array.isArray(v.limits) && v.limits.length === 3);
  assert.match(v.source, /S\.O\. 1364/);
  assert.equal(v.effective, "2025-04-01");
});

// ---- Udyam is free and points only to the official portal (the tout problem) ----
test("Udyam registration fee is zero", () => {
  assert.equal(C.RULES.udyam.fee, 0);
});
test("the only Udyam portal is the official gov.in site", () => {
  assert.match(C.RULES.udyam.portal, /^https:\/\/udyamregistration\.gov\.in\//);
});

// ---- DTI fee: base + documentary stamp, marked unverified ----
test("DTI barangay fee is base + documentary stamp", () => {
  const f = C.dtiFee("barangay");
  assert.equal(f.total, 23000); // ₱200 + ₱30 = ₱230
  assert.equal(f.verified, false);
});
test("DTI national fee is base + documentary stamp", () => {
  assert.equal(C.dtiFee("national").total, 203000); // ₱2000 + ₱30
});
test("an unknown DTI scope is rejected, not defaulted", () => {
  assert.equal(C.dtiFee("").ok, false);
});
