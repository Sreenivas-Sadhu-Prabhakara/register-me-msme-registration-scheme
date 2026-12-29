/* Register Me — UI wiring. Pure logic lives in core.js (window.RegisterMe). No network. */
(function () {
  "use strict";
  var R = window.RegisterMe;
  var $ = function (id) { return document.getElementById(id); };

  // ---- country tabs ----
  var tabBtns = document.querySelectorAll("[data-tab]");
  var panels = { in: $("panel-in"), ph: $("panel-ph") };
  function showTab(which) {
    for (var i = 0; i < tabBtns.length; i++) {
      var on = tabBtns[i].getAttribute("data-tab") === which;
      tabBtns[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
    panels.in.hidden = which !== "in";
    panels.ph.hidden = which !== "ph";
  }
  for (var t = 0; t < tabBtns.length; t++) {
    tabBtns[t].addEventListener("click", (function (w) {
      return function () { showTab(w); };
    })(tabBtns[t].getAttribute("data-tab")));
  }

  // ---- money display ----
  function money(minor, sym) { return sym + " " + R.formatAmount(minor); }
  function crore(rupees) {
    var c = rupees / 10000000;
    return "₹" + (c % 1 === 0 ? c : c.toFixed(1)) + " cr";
  }

  // ---- India: classify ----
  var inFields = ["in-investment", "in-turnover", "in-exports"];

  // Read one amount field: returns parse result and paints its own error line.
  function readAmount(id) {
    var node = $(id), err = $(id + "-err");
    var res = R.parseAmount(node.value);
    if (res.ok || res.empty) err.textContent = "";
    else err.textContent = res.reason;
    return res;
  }

  function computeIN() {
    var inv = readAmount("in-investment");
    var tov = readAmount("in-turnover");
    var exp = readAmount("in-exports");
    var v = R.classify({ investment: inv, turnover: tov, exports: exp });

    // limits table + source (always shown, so a verdict never stands without its rule)
    var body = $("in-limits");
    body.textContent = "";
    v.limits.forEach(function (c) {
      var tr = document.createElement("tr");
      var td1 = document.createElement("td"); td1.textContent = c.label;
      var td2 = document.createElement("td"); td2.className = "num"; td2.textContent = crore(c.investment);
      var td3 = document.createElement("td"); td3.className = "num"; td3.textContent = crore(c.turnover);
      tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3);
      body.appendChild(tr);
    });
    $("in-limits-note").textContent = v.verified ? "(confirmed)" : "(check current rules)";
    $("in-source").textContent = "Source: " + v.source + ". Effective " + v.effective + ".";

    var classEl = $("in-class"), subEl = $("in-class-sub");
    var tInv = $("in-t-inv"), tTov = $("in-t-tov"), tGov = $("in-t-gov");

    if (v.status === "incomplete") {
      classEl.textContent = "—";
      subEl.textContent = "Enter investment and turnover to classify.";
      tInv.textContent = "—"; tTov.textContent = "—"; tGov.textContent = "—";
      return;
    }
    if (v.status === "not_msme") {
      classEl.textContent = "Not an MSME";
      subEl.textContent = v.classLabel + ".";
    } else {
      classEl.textContent = v.classLabel;
      subEl.textContent = "Within the " + v.classLabel + " limits on both tests.";
    }
    tInv.textContent = money(v.investment, "₹") + "  →  " + capital(v.investmentClass);
    var net = money(v.turnoverNet, "₹");
    if (v.exports > 0) net += "  (₹" + R.formatAmount(v.turnoverGross) + " − ₹" + R.formatAmount(v.exports) + " exports)";
    tTov.textContent = net + "  →  " + capital(v.turnoverClass);
    tGov.textContent = v.governedBy;
  }

  function capital(k) {
    if (k === "over") return "over Medium";
    return k.charAt(0).toUpperCase() + k.slice(1);
  }

  inFields.forEach(function (id) {
    var node = $(id);
    node.addEventListener("input", computeIN);
    // normalise on blur so the value the tool shows re-parses through the same parser (round-trip)
    node.addEventListener("blur", function () {
      var res = R.parseAmount(node.value);
      if (res.ok) node.value = R.formatAmount(res.minor);
      computeIN();
    });
  });

  // ---- Philippines: fee ----
  function computePH() {
    var scope = $("ph-scope").value;
    var base = $("ph-base"), dst = $("ph-dst"), totRow = $("ph-total-row"),
      tot = $("ph-total"), sub = $("ph-total-sub"), val = $("ph-validity");
    var f = R.dtiFee(scope);
    if (!f.ok) {
      tot.textContent = "—"; sub.textContent = "Choose a territorial scope.";
      base.textContent = "—"; dst.textContent = "—"; totRow.textContent = "—"; val.textContent = "—";
      return;
    }
    base.textContent = money(f.base, "₱");
    dst.textContent = money(f.documentaryStamp, "₱");
    totRow.textContent = money(f.total, "₱");
    tot.textContent = money(f.total, "₱");
    sub.textContent = f.scope + " scope" + (f.verified ? "" : " · unverified, check the portal");
    val.textContent = R.RULES.dti.validityYears + " years";
  }
  $("ph-scope").addEventListener("change", computePH);

  // ---- checklists ----
  var CHECKLISTS = {
    in: [
      ["Aadhaar number of the proprietor / authorised signatory", "verified by OTP on the portal"],
      ["PAN of the enterprise (or proprietor)", "for firms and companies, the firm's PAN"],
      ["GSTIN", "only if you are registered under GST law"],
      ["Bank account number and IFSC", ""],
      ["Main business activity and NIC code", "manufacturing / service / trade"],
      ["Number of persons employed", ""],
      ["Investment and annual turnover figures", "the amounts you entered above"],
      ["Date the business started", ""]
    ],
    ph: [
      ["A valid government ID of the owner", ""],
      ["Proposed business name(s) in order of preference", ""],
      ["Business address", ""],
      ["Email address and mobile number", "the certificate is emailed to you"],
      ["Chosen territorial scope", "barangay / city / regional / national"]
    ]
  };

  function buildChecklist(which) {
    var host = $(which + "-checklist");
    var items = CHECKLISTS[which];
    items.forEach(function (it, i) {
      var row = document.createElement("div"); row.className = "checkitem";
      var cb = document.createElement("input");
      cb.type = "checkbox"; cb.id = which + "-ck-" + i;
      var lab = document.createElement("label"); lab.setAttribute("for", cb.id);
      lab.textContent = it[0];
      if (it[1]) { var s = document.createElement("span"); s.className = "sub"; s.textContent = it[1]; lab.appendChild(s); }
      cb.addEventListener("change", function () { updateReady(which); });
      row.appendChild(cb); row.appendChild(lab); host.appendChild(row);
    });
    updateReady(which);
  }
  function updateReady(which) {
    var boxes = document.querySelectorAll("#" + which + "-checklist input[type=checkbox]");
    var done = 0;
    for (var i = 0; i < boxes.length; i++) if (boxes[i].checked) done++;
    $(which + "-ready").textContent = done + " of " + boxes.length + " ready";
  }
  buildChecklist("in");
  buildChecklist("ph");

  // ---- print / reset ----
  var printBtns = document.querySelectorAll("[data-print]");
  for (var p = 0; p < printBtns.length; p++) printBtns[p].addEventListener("click", function () { window.print(); });

  var resetBtns = document.querySelectorAll("[data-reset]");
  for (var r = 0; r < resetBtns.length; r++) {
    resetBtns[r].addEventListener("click", (function (which) {
      return function () {
        if (which === "in") {
          inFields.forEach(function (id) { $(id).value = ""; $(id + "-err").textContent = ""; });
          computeIN();
        } else {
          $("ph-name").value = ""; $("ph-scope").value = ""; computePH();
        }
        var boxes = document.querySelectorAll("#" + which + "-checklist input[type=checkbox]");
        for (var i = 0; i < boxes.length; i++) boxes[i].checked = false;
        updateReady(which);
      };
    })(resetBtns[r].getAttribute("data-reset")));
  }

  // initial paint
  computeIN();
  computePH();
})();
