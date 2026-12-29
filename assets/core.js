/* Register Me — core logic for MSME registration wizard. Pure, no DOM, no network.
   Works as a browser global (window.RegisterMe) and as a CommonJS module (node --test). */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RegisterMe = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---- Statutory values, each annotated with its source and effective date. ----
  // ONE place for every rate/threshold. Udyam limits are law_check-confirmed (S.O. 1364(E),
  // in force 2025-04-01). PH fees are NOT government-confirmed here — shown as editable + unverified.
  var RULES = {
    udyam: {
      // Investment and turnover ceilings per class, in RUPEES. A unit must be within BOTH
      // ceilings for a class; crossing EITHER ceiling moves it up a class.
      classes: [
        { key: "micro", label: "Micro", investment: 25000000, turnover: 100000000 },     // 2.5 cr / 10 cr
        { key: "small", label: "Small", investment: 250000000, turnover: 1000000000 },    // 25 cr / 100 cr
        { key: "medium", label: "Medium", investment: 1250000000, turnover: 5000000000 }  // 125 cr / 500 cr
      ],
      effective: "2025-04-01",
      source: "S.O. 1364(E), 21 March 2025 · https://udyamregistration.gov.in/",
      verified: true,
      fee: 0,
      portal: "https://udyamregistration.gov.in/",
      assistPortal: "https://udyamregistration.gov.in/Udyam_Assist.aspx"
    },
    dti: {
      // Base fee in CENTAVOS by territorial scope + a documentary stamp tax (centavos).
      // Not government-confirmed in this build: treat as a starting point and verify on the portal.
      scopes: [
        { key: "barangay", label: "Barangay", fee: 20000 },
        { key: "city", label: "City / Municipality", fee: 50000 },
        { key: "regional", label: "Regional", fee: 100000 },
        { key: "national", label: "National", fee: 200000 }
      ],
      documentaryStamp: 3000, // ₱30
      validityYears: 5,
      effective: "2026-06 (as reported)",
      source: "bnrs.dti.gov.ph FAQ (fees reported by third-party guides, June 2026) · https://bnrs.dti.gov.ph/faq",
      verified: false,
      portal: "https://bnrs.dti.gov.ph/"
    }
  };

  // ---- Money: integer minor units (paise / centavos). Never binary floats for currency. ----
  // Accept a comma ONLY as a well-formed thousands separator, Indian (1,00,000) or
  // international (100,000). Refuse a decimal comma or a misplaced group, naming what was typed.
  var INTL = /^\d{1,3}(,\d{3})+$/;       // 100,000  1,000,000
  var INDIAN = /^\d{1,2}(,\d{2})*,\d{3}$/; // 1,00,000  12,34,567  1,00,00,000

  // parseAmount(raw) -> {ok:true, minor:<int>} | {ok:false, empty:true} | {ok:false, reason, typed}
  function parseAmount(raw) {
    var typed = String(raw == null ? "" : raw);
    var s = typed.trim();
    if (s === "") return { ok: false, empty: true };
    // Strip a leading currency mark; nothing else non-numeric is allowed.
    s = s.replace(/^(₹|₱|Rs\.?|P)\s*/i, "").trim();

    var dot = s.indexOf(".");
    var intPart = s, fracPart = "";
    if (dot !== -1) {
      intPart = s.slice(0, dot);
      fracPart = s.slice(dot + 1);
      if (s.indexOf(".", dot + 1) !== -1) return bad(typed); // more than one dot
      if (!/^\d{1,2}$/.test(fracPart)) return bad(typed);     // 1-2 fractional digits only
    }
    if (intPart === "") return bad(typed);

    var digits;
    if (intPart.indexOf(",") !== -1) {
      if (!INTL.test(intPart) && !INDIAN.test(intPart)) return bad(typed);
      digits = intPart.replace(/,/g, "");
    } else {
      if (!/^\d+$/.test(intPart)) return bad(typed);
      digits = intPart;
    }

    var frac = (fracPart + "00").slice(0, 2);
    var minor = Number(digits) * 100 + Number(frac);
    if (!Number.isSafeInteger(minor)) return { ok: false, reason: "that number is too large", typed: typed };
    return { ok: true, minor: minor };
  }

  function bad(typed) {
    return { ok: false, reason: 'could not read "' + typed + '" as an amount — use digits, an optional decimal point, and commas only as thousands separators (1,00,000 or 100,000)', typed: typed };
  }

  // formatAmount(minor) -> Indian-grouped string that re-parses to the same value (round-trip).
  function formatAmount(minor) {
    if (!Number.isFinite(minor)) minor = 0;
    minor = Math.round(minor);
    var rupees = Math.floor(minor / 100);
    var paise = minor % 100;
    var r = groupIndian(String(rupees));
    return paise ? r + "." + String(paise).padStart(2, "0") : r;
  }

  function groupIndian(d) {
    if (d.length <= 3) return d;
    var last3 = d.slice(-3);
    var rest = d.slice(0, -3);
    return rest.replace(/\B(?=(\d\d)+(?!\d))/g, ",") + "," + last3;
  }

  // ---- Udyam classification. Both tests; exports excluded; above medium is not an MSME. ----
  // input: { investment, turnover, exports } each either {ok,minor} from parseAmount, or null.
  // Returns a verdict object; status "incomplete" when either required figure is missing/invalid.
  function classify(input) {
    var inv = input.investment, tov = input.turnover, exp = input.exports;
    var u = RULES.udyam;
    var base = {
      limits: u.classes, effective: u.effective, source: u.source, verified: u.verified
    };
    if (!inv || !inv.ok || !tov || !tov.ok) {
      return Object.assign({ status: "incomplete" }, base);
    }
    // An exports figure that was typed but will not parse must not be silently
    // dropped to zero — that would classify on the gross turnover and show too
    // high a class. Treat it like any other invalid figure: incomplete.
    if (exp && !exp.ok && !exp.empty) {
      return Object.assign({ status: "incomplete" }, base);
    }
    var investment = inv.minor;
    var turnoverGross = tov.minor;
    var exportsMinor = exp && exp.ok ? exp.minor : 0;
    // Exports are left out of turnover (cannot push the net below zero).
    var turnoverNet = Math.max(0, turnoverGross - exportsMinor);

    var invClass = rankFor(investment, "investment");
    var tovClass = rankFor(turnoverNet, "turnover");
    // The worse (higher) of the two tests governs. -1 means above all limits.
    var over = invClass === -1 || tovClass === -1;
    var govRank = over ? -1 : Math.max(invClass, tovClass);

    return Object.assign({
      status: over ? "not_msme" : "ok",
      className: over ? null : u.classes[govRank].key,
      classLabel: over ? "Above the medium limit — not an MSME" : u.classes[govRank].label,
      governedBy: over ? "investment/turnover" : (invClass === govRank && tovClass === govRank ? "both tests" : (invClass > tovClass ? "investment" : "turnover")),
      investment: investment, turnoverGross: turnoverGross, exports: exportsMinor, turnoverNet: turnoverNet,
      investmentClass: invClass === -1 ? "over" : u.classes[invClass].key,
      turnoverClass: tovClass === -1 ? "over" : u.classes[tovClass].key
    }, base);
  }

  // Smallest class whose ceiling (for the given test) still holds; -1 if above every class.
  function rankFor(minorRupees, test) {
    var cls = RULES.udyam.classes;
    for (var i = 0; i < cls.length; i++) {
      var ceil = cls[i][test] * 100; // ceiling in minor units
      if (minorRupees <= ceil) return i;
    }
    return -1;
  }

  // ---- PH DTI fee for a scope: base + documentary stamp (centavos). ----
  function dtiFee(scopeKey) {
    var d = RULES.dti;
    var sc = null;
    for (var i = 0; i < d.scopes.length; i++) if (d.scopes[i].key === scopeKey) sc = d.scopes[i];
    if (!sc) return { ok: false, reason: "unknown scope: " + scopeKey };
    return {
      ok: true, scope: sc.label, base: sc.fee, documentaryStamp: d.documentaryStamp,
      total: sc.fee + d.documentaryStamp, verified: d.verified, source: d.source
    };
  }

  return {
    RULES: RULES,
    parseAmount: parseAmount,
    formatAmount: formatAmount,
    groupIndian: groupIndian,
    classify: classify,
    dtiFee: dtiFee
  };
});
