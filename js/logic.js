// logic.js — the "brain" of the app: searching, filtering and cost maths.
// It has no screen code in it, so it can be tested on its own in Node.

(function (root) {
  // How many times a year each kind of cost is paid.
  var TIMES_PER_YEAR = { once: 0, yearly: 1, "per term": 4, monthly: 12 };
  // Country settings (currency symbol, terms per year, ...). Loaded from data/countries/<code>.json by setCountry().
  var COUNTRY = { symbol: "R", termsPerYear: 4, budgetFilter: 3000 };
  var SCHOOL_MONTHS = 12; // used only when a school doesn't say how many instalments it bills

  // Other ways schools write the same frequency. Anything not in here is "unknown" and gets flagged.
  var FREQUENCY_NAMES = {
    once: "once", "once off": "once", "once-off": "once", "one off": "once", "one-off": "once", "on acceptance": "once",
    yearly: "yearly", annually: "yearly", annual: "yearly", "per year": "yearly", "a year": "yearly", "per annum": "yearly", "each year": "yearly",
    "per term": "per term", termly: "per term", "each term": "per term", "a term": "per term", quarterly: "per term",
    monthly: "monthly", "per month": "monthly", "a month": "monthly", "each month": "monthly"
  };

  // Who pays a hidden cost. Only "everyone" goes into the totals; the rest are listed as "might also apply".
  // Other words the data might use for the same thing.
  var APPLIES_NAMES = {
    everyone: "everyone", all: "everyone", "all learners": "everyone", "all pupils": "everyone", "all students": "everyone",
    compulsory: "everyone", mandatory: "everyone", required: "everyone",
    optional: "optional", "if chosen": "optional", subject: "subject", boarders: "boarders", boarder: "boarders", boarding: "boarders",
    penalty: "penalty", penalties: "penalty", some: "some"
  };

  var APPLIES_LABELS = {
    optional: "Optional", subject: "Only if your child takes the subject", boarders: "Boarders only",
    penalty: "Penalty, only if it applies to you", some: "Only some learners"
  };

  function isNum(n) {
    return typeof n === "number" && isFinite(n) && n >= 0;
  }

  // "Monthly", "termly", "per term " -> "monthly", "per term". Unknown -> null.
  function normaliseFrequency(freq) {
    var key = String(freq == null ? "" : freq).toLowerCase().replace(/[_\s]+/g, " ").trim();
    return FREQUENCY_NAMES[key] || null;
  }

  // "everyone" (the default, also "all", "compulsory"...), "optional", "boarders", ... or a grade like "Gr 12"
  // (also accepts "grade:12", "Grade 12", "Gr 10-12"). Words we don't know are returned as-is and flagged by isKnownApplies.
  function normaliseApplies(applies) {
    var a = String(applies == null ? "" : applies).trim();
    if (!a) return "everyone";
    var g = a.match(/^(?:grade\s*:?\s*|gr\.?\s*)(.+)$/i);
    if (g) return "Gr " + g[1].trim().replace(/\s*(?:-|–|to)\s*/i, "-");
    var key = a.toLowerCase().replace(/\s+/g, " ");
    return APPLIES_NAMES[key] || key;
  }

  function isGradeOnly(c) { return /^Gr /.test(normaliseApplies(c.applies)); }
  function isKnownApplies(a) { a = normaliseApplies(a); return /^Gr /.test(a) || a === "everyone" || !!APPLIES_LABELS[a]; }

  // The grades in a label: "Gr 10-12" -> ["10","11","12"], "Gr R" -> ["R"], "Gr 1-2" -> ["1","2"].
  function gradeSet(label) {
    var m = String(label || "").replace(/^(?:grade\s*:?\s*|gr\.?\s*)/i, "").trim();
    var r = m.match(/^(R|\d+)\s*(?:-|–|to)\s*(\d+)$/i);
    if (!r) return [m.toUpperCase()];
    var from = /^r$/i.test(r[1]) ? 0 : Number(r[1]), to = Number(r[2]), out = [];
    for (var i = from; i <= to && out.length < 20; i++) out.push(i === 0 ? "R" : String(i));
    return out;
  }

  // Is every grade in the picked band covered by the cost's grades? ("Gr 12" cost, picked "Gr 12" -> yes;
  // picked "Gr 10-12" -> no, it's only one of those years, so it's listed under "might also apply".)
  function gradeCovers(costLabel, picked) {
    if (!picked) return false;
    var cost = gradeSet(costLabel);
    return gradeSet(picked).every(function (g) { return cost.indexOf(g) !== -1; });
  }

  // The grade a new child starts in: the lowest grade the school lists ("Gr 8-12 (boys)" -> "Gr 8").
  // null when the school starts before Gr R ("Pre-school to Gr 12") or doesn't say.
  function entryGrade(school) {
    var m = /^\s*gr(?:ade)?\.?\s*(R|\d+)\b/i.exec(String((school && school.grades) || ""));
    return m ? "Gr " + m[1].toUpperCase() : null;
  }

  // Which grade's own costs to count. No grade picked ("Entry grade" view) means the entry grade, so a compulsory
  // Gr 8 item counts in the default view and in the once-off-to-start figure, as on the Gr 8 chip (B62).
  // The grade the headline fee is for: the fee-by-grade row with the same fee as the headline. St Nicholas starts at
  // pre-school but its headline is the Gr 1-2 fee ("Grade 1 shown"), so its Gr 1-3 levy counts there (V36-1).
  function headlineGrade(school) {
    var f = (school && school.fees) || {};
    var rows = Array.isArray(f.byGrade) ? f.byGrade : [];
    var key = isNum(f.yearly) ? "yearly" : isNum(f.monthly) ? "monthly" : null;
    if (!key) return null;
    var row = rows.filter(function (g) { return g && g.grade && g[key] === f[key]; })[0];
    return row ? row.grade : null;
  }

  // The grade the default view stands for: the headline fee's grade, otherwise the entry grade.
  function defaultGrade(school) { return headlineGrade(school) || entryGrade(school); }

  function costGrade(school, grade) { return grade || defaultGrade(school); }

  // Does this cost go into the totals for this grade? Everyone-items (not already inside the fee) always do;
  // grade-only items (e.g. "Gr 12" exam fee) only when the picked grade falls inside them.
  function countsInTotal(c, grade) {
    if (c.included === true) return false;
    var a = normaliseApplies(c.applies);
    if (a === "everyone") return !c.per; // "per day" style prices can't be added up
    return isGradeOnly(c) && gradeCovers(a, grade);
  }

  // Why a cost isn't in the total, in plain words ("Boarders only", "Gr 12 only", ...).
  function appliesLabel(c) {
    var a = normaliseApplies(c.applies);
    if (c.included === true) return "Already part of the school fees";
    if (isGradeOnly(c)) return a + " only";
    if (a === "everyone" && c.per) return "Charged per " + c.per;
    return APPLIES_LABELS[a] || "Check with the school who pays this";
  }

  // Strict money parsing for data cleaning: 1500, "1500", "R1,500", "R 1 500", "R 45 000,00". Anything else -> null.
  function parseAmount(v) {
    if (isNum(v)) return v;
    if (typeof v !== "string") return null;
    var t = v.replace(/^\s*R\s*/i, "").replace(/\s+/g, "");
    // "1.500" or "1.500,00": dots as thousand separators (rand cents always have 2 digits, never 3).
    if (/^\d{1,3}(\.\d{3})+(,\d{2})?$/.test(t)) t = t.replace(/\./g, "");
    if (/^\d+,\d{2}$/.test(t) || /^\d{1,3}(,\d{3})+,\d{2}$/.test(t)) t = t.replace(/,(\d{2})$/, ".$1");
    if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(t)) return null;
    var n = Number(t.replace(/,/g, ""));
    return isNum(n) ? n : null;
  }

  // Lowercase, trim, squash spaces, drop accents, so "  Cape   TOWN " matches "Cape Town".
  function normalise(text) {
    return String(text == null ? "" : text)
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase().replace(/\s+/g, " ").trim();
  }

  // Fees for one grade if the school lists fees per grade, otherwise the headline fees.
  function feeRow(school, grade) {
    var f = school.fees || {};
    if (grade && Array.isArray(f.byGrade)) {
      var row = f.byGrade.filter(function (g) { return g && g.grade === grade; })[0];
      if (row) return row;
    }
    return f;
  }

  // How many instalments the school bills fees over (10, 11 or 12). A grade row can override the school's number
  // (Waterfall College Gr 12 pays over 10 months). null when the school doesn't say.
  function instalments(school, grade) {
    var row = feeRow(school, grade), f = school.fees || {};
    var n = isNum(row.instalments) ? row.instalments : f.instalments;
    return isNum(n) && n >= 1 && n <= 12 ? n : null;
  }

  // Yearly tuition: use the stated yearly figure, otherwise monthly x number of instalments.
  function yearlyFees(school, grade) {
    var f = feeRow(school, grade);
    if (isNum(f.yearly)) return f.yearly;
    // Monthly x payments only when the school says how many payments (V43-1: Penzance Gr 4-7 is R3,570 a month but
    // its year isn't confirmed, so 12 x R3,570 = "R42,840 a year" would be our number, not the school's).
    var n = instalments(school, grade);
    if (isNum(f.monthly) && n) return f.monthly * n;
    return null;
  }

  // Registration and deposit for a grade: the grade's own row when it has one (Charlton: Gr 1-7 R6,500, Gr 8-10
  // R8,500 deposit, V43-2), otherwise the school's headline figure. A row that says null on purpose means the
  // school prints none for that grade, so the headline must not fill it in (V75-15: Southern Cross Gr 12 and
  // Poplar Academy Gr R were shown the pre-school's R4,000 enrolment fee).
  function onceFee(school, grade, key) {
    var f = school.fees || {}, row = feeRow(school, grade);
    if (isNum(row[key])) return row[key];
    if (row !== f && row.noneOnSheet && row.noneOnSheet.indexOf(key) !== -1) return null;
    return isNum(f[key]) ? f[key] : null;
  }
  function depositFor(school, grade) { return onceFee(school, grade, "deposit"); }
  function registrationFor(school, grade) { return onceFee(school, grade, "registration"); }

  // Monthly tuition: the stated monthly figure, otherwise yearly / the school's instalments.
  // This is a real instalment (e.g. 10 x R7,950), not a 12-month average.
  function monthlyFees(school, grade) {
    var f = feeRow(school, grade);
    if (isNum(f.monthly)) return f.monthly;
    // Only when the school says how many payments: otherwise R25,200 / 12 = "R2,100 a month" is our guess, not
    // the school's figure (it may bill 10 times). Show the unknown label instead (V36-2).
    var n = instalments(school, grade);
    if (isNum(f.yearly) && n) return Math.round(f.yearly / n);
    return null;
  }

  // When the monthly figure is ours (yearly fee ÷ the school's number of payments, no monthly printed) and doesn't
  // divide exactly: { yearly, payments }, so the app says "About R5,664 (our calculation: R56,637 ÷ 10 payments)"
  // instead of a rounded amount the school never charges (V75-6, Camps Bay 2027). Null when the school prints the
  // monthly amount, or the split is exact to the rand, or there's nothing to split.
  function monthlySplit(school, grade) {
    var f = feeRow(school, grade);
    if (isNum(f.monthly)) return null;
    var n = instalments(school, grade);
    if (!isNum(f.yearly) || !n || f.yearly % n === 0) return null;
    return { yearly: f.yearly, payments: n };
  }

  // When the school doesn't publish a monthly amount or its number of payments: the yearly fee spread over
  // 12 months, shown clearly as our own calculation next to the unknown label (Nicholas, 5 Nov).
  function monthlyEstimate(school, grade) {
    if (monthlyFees(school, grade) !== null) return null;
    var y = yearlyFees(school, grade);
    return isNum(y) && y > 0 ? Math.round(y / 12) : null;
  }

  // Amount per year for one hidden cost, or null if it can't be worked out.
  function perYear(c) {
    var times = TIMES_PER_YEAR[normaliseFrequency(c.frequency)];
    if (!isNum(c.amount) || !times) return null;
    return c.amount * times;
  }

  // Recurring hidden costs that every child pays, turned into a per-year amount.
  // Grade-only costs (e.g. the Gr 12 exam fee) are added when that grade is picked; once-off ones count in that year.
  function yearlyHiddenCosts(school, grade) {
    grade = costGrade(school, grade);
    return (school.hiddenCosts || []).reduce(function (sum, c) {
      if (!countsInTotal(c, grade)) return sum;
      if (isGradeOnly(c) && normaliseFrequency(c.frequency) === "once") {
        // A once-off for the entry grade (Gr 8 backpack) is paid when starting: it goes in "Once-off to start" only,
        // never in the yearly total too (Fact Checker, B62). A later grade's once-off (Gr 12 exam) stays in that year.
        if (gradeCovers(normaliseApplies(c.applies), defaultGrade(school))) return sum;
        return isNum(c.amount) ? sum + c.amount : sum;
      }
      var y = perYear(c);
      return y === null ? sum : sum + y;
    }, 0);
  }

  // Once-off costs every new child pays when they start (registration, deposit, "once" items for everyone).
  // Boarder-only, optional, penalty and later-grade costs are left out; so are items already inside the fees.
  function startUpCosts(school, grade) {
    // Registration and deposit follow the picked grade (or the default view's grade); once-off items keep the
    // entry-grade rule (B62).
    var g = costGrade(school, grade);
    var amounts = [registrationFor(school, g), depositFor(school, g)];
    (school.hiddenCosts || []).forEach(function (c) {
      if (normaliseFrequency(c.frequency) === "once" && countsInTotal(c, defaultGrade(school))) amounts.push(c.amount);
    });
    var known = amounts.filter(isNum);
    // null (unknown) rather than R 0 when the school hasn't published any of these.
    return known.length ? known.reduce(function (a, b) { return a + b; }, 0) : null;
  }

  // Costs every child pays that the school doesn't price (e.g. uniform "not priced"),
  // or whose frequency we couldn't understand, so the app can warn rather than show a too-low total.
  function unpricedCosts(school) {
    return (school.hiddenCosts || []).filter(function (c) {
      return countsInTotal(c, defaultGrade(school)) && (!isNum(c.amount) || !normaliseFrequency(c.frequency));
    }).concat((school.outings || []).filter(function (o) { return !isNum(o.cost) && outingCounts(school, o, defaultGrade(school)); }));
  }

  // Costs that are NOT in the totals because they only apply to some families:
  // optional, subject-only, boarders, penalties, other grades, or already inside the fees.
  function mightAlsoApply(school, grade) {
    grade = costGrade(school, grade);
    return (school.hiddenCosts || []).filter(function (c) { return !countsInTotal(c, grade); });
  }

  // Everything not on the fee sheet, per year: recurring hidden costs + outings.
  function yearlyExtras(school, grade) {
    return yearlyHiddenCosts(school, grade) + yearlyOutings(school, grade);
  }

  // Who goes on an outing, like a hidden cost's `applies`. If the data doesn't say, work it out:
  // "Gr 8" / "Gr 9-12" -> those grades only, "voluntary"/"optional" -> optional, other groups ("Team players") -> some.
  function outingApplies(o) {
    if (o.applies) return normaliseApplies(o.applies);
    var words = ((o.note || "") + " " + (o.name || "")).toLowerCase();
    // Read "not/non-" phrases first, because they flip the meaning: "not optional" = must pay,
    // "non-compulsory" / "not required" = optional. Then look at the plain words that are left.
    var OPT = "optional|voluntary", MUST = "compulsory|mandatory|required";
    var neg = new RegExp("\\b(?:not|non)[\\s-]*(" + OPT + "|" + MUST + ")\\b", "g");
    var saysOptional = false, saysMust = false, m;
    while ((m = neg.exec(words))) { if (new RegExp(OPT).test(m[1])) saysMust = true; else saysOptional = true; }
    var rest = words.replace(neg, " ");
    if (new RegExp("\\b(" + OPT + "|if chosen)\\b").test(rest)) saysOptional = true;
    if (new RegExp("\\b(" + MUST + ")\\b").test(rest)) saysMust = true;
    if (saysOptional && saysMust) return "some"; // mixed signals: list it, don't add it, ask the school
    if (saysOptional) return "optional";
    // "compulsory" still only means the grades the trip is for, so carry on to the grade check.
    var g = String(o.grades || "").trim();
    if (!g || /^all\b/i.test(g)) return "everyone";
    return /^(gr|grade)\b/i.test(g) ? normaliseApplies(g) : "some";
  }

  // Is this outing already listed as a hidden cost? Then it's counted there, not twice (Westville Boys).
  function duplicateOfCost(school, o) {
    var n = normalise(o.name);
    return (school.hiddenCosts || []).some(function (c) { return normalise(c.item) === n; });
  }

  function outingCounts(school, o, grade) {
    return !duplicateOfCost(school, o) && countsInTotal({ applies: outingApplies(o) }, grade);
  }

  // Outings every child goes on (plus that grade's own) per year. Optional tours, e.g. an R85,000 overseas trip,
  // and trips for some learners only are listed but never added to the total.
  function yearlyOutings(school, grade) {
    grade = costGrade(school, grade);
    return (school.outings || []).reduce(function (sum, o) {
      return isNum(o.cost) && outingCounts(school, o, grade) ? sum + o.cost : sum;
    }, 0);
  }

  // The headline number: what a year at this school really costs.
  // Tuition + hidden costs every child pays (plus that grade's own costs) + outings.
  // Optional, boarder-only, subject-only and penalty costs, and aftercare/transport, are not included.
  function trueYearlyCost(school, grade) {
    var fees = yearlyFees(school, grade);
    if (fees === null) return null;
    return fees + yearlyExtras(school, grade);
  }

  // Distance in km between two lat/lng points (haversine formula).
  function distanceKm(lat1, lng1, lat2, lng2) {
    var R = 6371, toRad = Math.PI / 180;
    var dLat = (lat2 - lat1) * toRad, dLng = (lng2 - lng1) * toRad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Nicknames parents type for places. Each word is swapped for the full name before matching.
  var NICKNAMES = {
    joburg: "johannesburg", johannesberg: "johannesburg", jozi: "johannesburg", jhb: "johannesburg", jnb: "johannesburg",
    pta: "pretoria", dbn: "durban", pmb: "pietermaritzburg", cpt: "cape town", kzn: "kwazulu-natal"
  };

  // Does this school match the words the parent typed? Every word must appear somewhere
  // (in its name, place, or the other names it's known by, e.g. "German school").
  function matchesQuery(school, query) {
    var q = normalise(query).slice(0, 100);
    if (!q) return true;
    var haystack = normalise([school.name, school.area, school.city, school.province,
      school.postcode, school.address].concat(school.aliases || []).join(" "));
    return q.split(" ").every(function (word) {
      return haystack.indexOf(NICKNAMES[word] || word) !== -1 || haystack.indexOf(word) !== -1;
    });
  }

  // For the "Teaches in Afrikaans" filter: the school's own source says it teaches in Afrikaans, alone or as one of
  // two languages ("Dual medium (Afrikaans and English)"). A dual or parallel medium school whose two languages
  // aren't named doesn't count (it could be English and isiZulu). Unknown language = false, never a guess.
  function offersAfrikaans(s) {
    return !!(s && typeof s.language === "string" && /afrikaans/i.test(s.language));
  }

  // filters: { query, type, phase, afrikaans, maxMonthly, near: {lat, lng} }
  function searchSchools(schools, filters) {
    filters = filters || {};
    var results = (schools || []).filter(function (s) {
      if (!s || !s.name) return false;
      if (!matchesQuery(s, filters.query)) return false;
      if (filters.type && s.type !== filters.type) return false;
      if (filters.phase && s.phase !== filters.phase && s.phase !== "Combined") return false;
      if (filters.afrikaans && !offersAfrikaans(s)) return false;
      if (isNum(filters.maxMonthly)) {
        var m = monthlyFees(s);
        if (m === null || m > filters.maxMonthly) return false;
      }
      return true;
    });

    var near = filters.near;
    // typeof check first: Math.abs(null) is 0, which would put the parent at 0,0 in the sea.
    if (near && typeof near.lat === "number" && typeof near.lng === "number" &&
        isNum(Math.abs(near.lat)) && isNum(Math.abs(near.lng))) {
      results = results.map(function (s) {
        var d = (typeof s.lat === "number" && typeof s.lng === "number")
          ? distanceKm(near.lat, near.lng, s.lat, s.lng) : null;
        return Object.assign({}, s, { distanceKm: d });
      }).sort(function (a, b) {
        if (a.distanceKm === null) return 1;
        if (b.distanceKm === null) return -1;
        return a.distanceKm - b.distanceKm;
      });
    } else {
      results.sort(function (a, b) { return a.name.localeCompare(b.name); });
    }
    return results;
  }

  // Unknown amounts. We can't know a school "doesn't publish" something (it may be in a letter we haven't seen), so
  // say what we know (Fact Checker, 19 Nov, V73-1): not on the fee sheet we have, or no fees found online at all.
  var UNKNOWN = "Not on the school's fee sheet";
  var NOT_FOUND = "Not found online yet";
  // Do we have any fee figure for this school (or is it a no-fee school)? If not, every unknown is "Not found online yet".
  function feesFound(s) {
    var f = (s && s.fees) || {};
    if (s && s.noFee) return true;
    if (isNum(f.yearly) || isNum(f.monthly)) return true;
    return (Array.isArray(f.byGrade) ? f.byGrade : []).some(function (g) { return g && (isNum(g.yearly) || isNum(g.monthly)); });
  }
  function unknownFor(s) { return feesFound(s) ? UNKNOWN : NOT_FOUND; }

  // R34,800 (the site's money format). Unknown amounts never show as R0.
  function formatRand(amount) {
    if (!isNum(amount)) return UNKNOWN;
    // Whole rands as before. An amount the school printed with cents keeps them (Linpark 10 x R2,373.50, V46-2), so we
    // never print a rounded figure the school didn't. Our own divisions (R32,500 / 11 = 2954.5454...) still round to the rand.
    var exactCents = Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6;
    var cents = exactCents ? Math.round(amount * 100) : Math.round(amount) * 100;
    var whole = Math.trunc(cents / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    var part = Math.abs(cents % 100);
    return COUNTRY.symbol + (cents < 0 && whole.charAt(0) !== "-" ? "-" : "") + whole + (part ? "." + (part < 10 ? "0" : "") + part : "");
  }

  // Only allow real web links, so a bad data file can't sneak in a "javascript:" link.
  function safeUrl(url) {
    try {
      var u = new URL(String(url));
      return (u.protocol === "https:" || u.protocol === "http:") ? u.href : null;
    } catch (e) {
      return null;
    }
  }

  // ---------- Data cleaning ----------
  // School data comes from scraped websites, so check every field's type before the app uses it.
  // Wrong types become null / empty lists, so one bad value can't break the whole app.

  // Text is capped so a huge scraped value can't swamp the page. A cut never stops mid-word: it ends at the
  // last full sentence (or else the last whole word) and adds "…", so a note can't end in a half-sentence.
  function capText(v, max) {
    if (v.length <= max) return v;
    var head = v.slice(0, max - 1);
    var stop = Math.max(head.lastIndexOf(". "), head.lastIndexOf("! "), head.lastIndexOf("? "));
    if (stop >= max / 2) return head.slice(0, stop + 1) + " \u2026";
    var space = head.lastIndexOf(" ");
    return (space >= max / 2 ? head.slice(0, space) : head).replace(/[\s,;:(\-]+$/, "") + "\u2026";
  }
  function text(v, max) { return typeof v === "string" ? capText(v, max) : (typeof v === "number" && isFinite(v) ? String(v) : null); }
  // One argument only: str and longStr are also passed to .map(), which hands over the index as a second argument.
  function str(v) { return text(v, 500); }
  // Notes and other sentences parents read in full (fees.notes is up to ~700 characters).
  function longStr(v) { return text(v, 1000); }
  function num(v) { return isNum(v) ? v : null; }
  function coord(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  function list(v, fn) { return Array.isArray(v) ? v.map(fn).filter(Boolean) : []; }
  function obj(v) { return v && typeof v === "object" && !Array.isArray(v) ? v : null; }
  // "Academics and conduct" (school-facts/plan.md section 3). Each part keeps its own source and checked date.
  // null means not published: never guessed. Shown as text only, never used for sorting, filters or totals.
  function cleanFacts(v) {
    v = obj(v);
    if (!v) return null;
    function src(o) { return { source: str(o.source), checked: str(o.checked) }; }
    function pct(x) { return isNum(x) && x >= 0 && x <= 100 ? x : null; }
    var m = obj(v.matric), c = obj(v.classSize), l = obj(v.learners), sub = obj(v.subjects), co = obj(v.conduct);
    return {
      // Each figure keeps its own year: a school can state "100% pass" with no year and "99% bachelor 2025" (Fact Checker).
      // passRateYear / bachelorRateYear: a year, or null for "no year given"; when left out, the matric year applies.
      matric: m ? Object.assign({ year: num(m.year), exam: str(m.exam), candidates: num(m.candidates), passRate: pct(m.passRate),
        passRateYear: "passRateYear" in m ? num(m.passRateYear) : num(m.year), bachelorRate: pct(m.bachelorRate),
        bachelorRateYear: "bachelorRateYear" in m ? num(m.bachelorRateYear) : num(m.year),
        by: m.by === "dbe" || m.by === "school" ? m.by : null }, src(m)) : null,
      classSize: c ? Object.assign({ text: str(c.text), min: num(c.min), max: num(c.max), kind: str(c.kind) }, src(c)) : null,
      learners: l ? Object.assign({ count: num(l.count), year: num(l.year), note: str(l.note) }, src(l)) : null,
      subjects: sub ? Object.assign({ grades: str(sub.grades), list: list(sub.list, str).slice(0, 40), note: longStr(sub.note) }, src(sub)) : null,
      conduct: co ? Object.assign({ doc: str(co.doc), docKind: str(co.docKind), points: list(co.points, str).slice(0, 3), note: str(co.note) }, src(co)) : null,
      // Items the Fact Checker looked for and confirmed the school doesn't publish. Anything else missing is "not checked yet".
      notPublished: list(v.notPublished, str).filter(function (k) { return ["matric", "classSize", "learners", "subjects", "conduct"].indexOf(k) >= 0; })
    };
  }
  // available is true (offered), false (not offered) or null (the school doesn't say). Never guess "not offered".
  function option(v) { v = obj(v); return v ? Object.assign({ available: v.available === true ? true : v.available === false ? false : null, monthly: num(v.monthly) }, evidence(v)) : null; }

  // Optional note fields named "evidence" or ending in "Evidence" are kept as plain text (capped like other text).
  // Not shown in the app, and not in the public data.
  // Once-off fees a grade row sets to null on purpose ("registration": null): the school prints none for that grade
  // (V75-15). A missing key still falls back to the school's headline figure; text we can't read does not count.
  function noneOnSheet(g) {
    var keys = ["registration", "deposit"].filter(function (k) { return Object.prototype.hasOwnProperty.call(g, k) && g[k] === null; });
    return keys.length ? { noneOnSheet: keys } : {};
  }

  function evidence(v) {
    var out = {};
    Object.keys(v || {}).forEach(function (k) { if (/(^e|E)vidence$/.test(k) && str(v[k]) !== null) out[k] = longStr(v[k]); });
    return out;
  }

  // A hidden cost from the data file. Text amounts ("1500", "R1,500") become numbers; frequencies are normalised
  // ("Monthly", "termly" -> "monthly", "per term"). Anything we can't understand is kept but flagged in
  // `problem`, so it's shown as unpriced (never silently dropped) and our checks can see it.
  var MAX_COST = 1000000;

  function cleanCost(c) {
    c = obj(c);
    if (!c || !str(c.item)) return null;
    var amount = parseAmount(c.amount);
    var frequency = normaliseFrequency(c.frequency);
    var problems = [];
    if (c.amount != null && amount === null) problems.push("amount '" + str(c.amount) + "' is not a number");
    // A typo like 450000 for a R450 item would blow up the total, so huge amounts are held back until checked.
    if (amount !== null && amount > MAX_COST) { problems.push("amount R" + amount + " is over R1,000,000, check it"); amount = null; }
    if (!frequency) problems.push("frequency '" + str(c.frequency) + "' is not one we know");
    if (!isKnownApplies(str(c.applies))) problems.push("applies '" + str(c.applies) + "' is not one we know");
    return Object.assign({
      item: str(c.item), amount: amount, frequency: frequency || str(c.frequency), note: longStr(c.note),
      applies: normaliseApplies(str(c.applies)), included: c.included === true,
      priceFor: str(c.priceFor), per: str(c.per),
      problem: problems.length ? problems.join("; ") : null
    }, evidence(c));
  }

  function cleanSchool(raw) {
    var s = obj(raw);
    if (!s || !str(s.id) || !str(s.name)) return null;
    var f = obj(s.fees) || {};
    var a = obj(s.admissions);
    var zone = a && obj(a.feederZone);
    // Fee text we can't read ("about R45k") becomes null, but is noted so dataProblems() can report it.
    var feeProblems = [];
    function fee(v, label) {
      var n = parseAmount(v);
      if (v != null && v !== "" && n === null) feeProblems.push(label + " '" + str(v) + "' is not a number");
      return n;
    }
    var fc = obj(s.factCheck);
    return Object.assign({
      id: str(s.id), name: str(s.name), sample: s.sample === true,
      type: str(s.type), phase: str(s.phase), grades: str(s.grades), language: str(s.language),
      // Where the teaching language was read (the school's own page) and when. Shown on the school page.
      languageInfo: obj(s.languageInfo) ? { source: str(s.languageInfo.source), checked: str(s.languageInfo.checked) } : null,
      area: str(s.area), city: str(s.city), province: str(s.province), postcode: str(s.postcode), address: str(s.address),
      lat: coord(s.lat), lng: coord(s.lng),
      website: str(s.website), phone: str(s.phone), email: str(s.email),
      // Official government school number (EMIS in South Africa) and country code, used to match data from other sources.
      emis: str(s.emis), country: str(s.country) || "ZA",
      aliases: list(s.aliases, str),
      specialNeeds: s.specialNeeds === true, // a school for learners with special needs (admission by assessment)
      // No-fee public schools (quintiles 1-3) charge R0 by law, so a 0 fee there is real, not missing.
      quintile: num(s.quintile), noFee: s.noFee === true,
      fees: Object.assign({
        year: num(f.year), yearly: fee(f.yearly, "yearly fee"), monthly: fee(f.monthly, "monthly fee"),
        registration: fee(f.registration, "registration"), deposit: fee(f.deposit, "deposit"), notes: longStr(f.notes),
        instalments: num(f.instalments), instalmentsNote: longStr(f.instalmentsNote),
        // Fees not from the school itself (e.g. a news survey) get a visible warning.
        unofficial: f.unofficial === true || f.sourceIsSchool === false, sourceNote: longStr(f.sourceNote),
        // What kind of document the main fee was checked against, e.g. "the school's own 2026 fee schedule".
        sourceKind: str(f.sourceKind),
        problems: feeProblems,
        byGrade: list(f.byGrade, function (g) { g = obj(g); return g && str(g.grade) ? Object.assign({ grade: str(g.grade), yearly: fee(g.yearly, str(g.grade) + " yearly fee"), monthly: fee(g.monthly, str(g.grade) + " monthly fee"), instalments: num(g.instalments),
          deposit: fee(g.deposit, str(g.grade) + " deposit"), registration: fee(g.registration, str(g.grade) + " registration"), note: longStr(g.note) },
          noneOnSheet(g), evidence(g)) : null; })
      }, evidence(f)),
      hiddenCosts: list(s.hiddenCosts, cleanCost),
      outings: list(s.outings, function (o) { o = obj(o); return o && str(o.name) ? Object.assign({ name: str(o.name), grades: str(o.grades), cost: parseAmount(o.cost), when: str(o.when), note: longStr(o.note) },
        o.applies == null ? {} : { applies: normaliseApplies(str(o.applies)) }, evidence(o)) : null; }),
      aftercare: option(s.aftercare), transport: option(s.transport),
      sports: list(s.sports, str),
      facts: cleanFacts(s.facts),
      admissions: a ? {
        feederZone: zone ? { radiusKm: num(zone.radiusKm), description: longStr(zone.description) } : null,
        rules: list(a.rules, longStr), applyBy: str(a.applyBy), applyUrl: str(a.applyUrl), source: str(a.source)
      } : null,
      lastChecked: str(s.lastChecked), sources: list(s.sources, str),
      // Our check result for the whole school, e.g. { status: "verified", date: "2026-10-27" }.
      factCheck: fc ? { status: str(fc.status), date: str(fc.date) } : null
    }, evidence(s));
  }

  function cleanSchools(data) {
    var seen = {};
    return (Array.isArray(data) ? data : []).map(cleanSchool).filter(function (s) {
      if (!s || seen[s.id]) return false; // skip broken records and duplicate ids
      seen[s.id] = true;
      return true;
    });
  }

  // Every fee and hidden cost the cleaner couldn't understand, so they can be fixed in the data file.
  function dataProblems(schools) {
    var out = [];
    (schools || []).forEach(function (s) {
      ((s.fees || {}).problems || []).forEach(function (p) { out.push(s.id + ": " + p); });
      (s.hiddenCosts || []).forEach(function (c) { if (c.problem) out.push(s.id + ": " + c.item + ": " + c.problem); });
    });
    return out;
  }

  // Switch to a country's settings, e.g. setCountry({ symbol: "R", termsPerYear: 4, budgetFilter: 3000 }).
  function setCountry(cfg) {
    if (!cfg || typeof cfg !== "object") return COUNTRY;
    if (typeof cfg.symbol === "string") COUNTRY.symbol = cfg.symbol.slice(0, 5);
    if (isNum(cfg.termsPerYear) && cfg.termsPerYear > 0) COUNTRY.termsPerYear = TIMES_PER_YEAR["per term"] = cfg.termsPerYear;
    if (isNum(cfg.budgetFilter)) COUNTRY.budgetFilter = cfg.budgetFilter;
    if (Array.isArray(cfg.grades)) COUNTRY.grades = cfg.grades.filter(function (g) { return typeof g === "string"; });
    return COUNTRY;
  }

  var api = {
    setCountry: setCountry, COUNTRY: COUNTRY,
    cleanSchool: cleanSchool, cleanSchools: cleanSchools,
    UNKNOWN: UNKNOWN, NOT_FOUND: NOT_FOUND, feesFound: feesFound, unknownFor: unknownFor, isNum: isNum, feeRow: feeRow, depositFor: depositFor, registrationFor: registrationFor, unpricedCosts: unpricedCosts, yearlyExtras: yearlyExtras,
    normaliseFrequency: normaliseFrequency, normaliseApplies: normaliseApplies, parseAmount: parseAmount,
    countsInTotal: countsInTotal, entryGrade: entryGrade, headlineGrade: headlineGrade, defaultGrade: defaultGrade, costGrade: costGrade, outingApplies: outingApplies, outingCounts: outingCounts, gradeSet: gradeSet, appliesLabel: appliesLabel, mightAlsoApply: mightAlsoApply, perYear: perYear,
    instalments: instalments, dataProblems: dataProblems,
    normalise: normalise, yearlyFees: yearlyFees, monthlyFees: monthlyFees, monthlyEstimate: monthlyEstimate, monthlySplit: monthlySplit,
    yearlyHiddenCosts: yearlyHiddenCosts, startUpCosts: startUpCosts, yearlyOutings: yearlyOutings,
    trueYearlyCost: trueYearlyCost, distanceKm: distanceKm, matchesQuery: matchesQuery,
    searchSchools: searchSchools, offersAfrikaans: offersAfrikaans, formatRand: formatRand, safeUrl: safeUrl,
    TIMES_PER_YEAR: TIMES_PER_YEAR
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SchoolLogic = api;
})(this);
