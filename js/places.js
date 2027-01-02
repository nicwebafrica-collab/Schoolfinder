// places.js — smarter location search.
// Knows the rough centre of the suburbs and towns we cover, so typing "Waterfall" finds schools
// NEAR Waterfall (sorted by distance), not only schools with "Waterfall" in their address.
// Also suggests a spelling when nothing matches ("Hilcrest" → "Hillcrest").
// Kept in its own file so it doesn't clash with cost-maths edits in logic.js.

(function (root) {
  var L = (typeof module !== "undefined" && module.exports) ? require("./logic.js") : root.SchoolLogic;

  // Approximate centre points (lat, lng). Good enough to sort schools by distance, not for directions.
  // Add more places here as we add schools in new areas.
  var PLACES = [
    // KwaZulu-Natal: Upper Highway and nearby
    { name: "Waterfall", region: "KZN", lat: -29.7525, lng: 30.7930 },
    { name: "Hillcrest", region: "KZN", lat: -29.7790, lng: 30.7630 },
    { name: "Kloof", region: "KZN", lat: -29.7900, lng: 30.8330 },
    { name: "Gillitts", region: "KZN", lat: -29.7960, lng: 30.7930 },
    { name: "Winston Park", region: "KZN", lat: -29.7880, lng: 30.7800 },
    { name: "Forest Hills", region: "KZN", lat: -29.7640, lng: 30.8150 },
    { name: "Botha's Hill", region: "KZN", lat: -29.7560, lng: 30.7380, aliases: ["bothas hill"] },
    { name: "Assagay", region: "KZN", lat: -29.7720, lng: 30.7220 },
    { name: "Alverstone", region: "KZN", lat: -29.7780, lng: 30.7340 },
    { name: "Hilldene", region: "KZN", lat: -29.7700, lng: 30.7700 },
    { name: "KwaNgcolosi", region: "KZN", lat: -29.7130, lng: 30.8190, aliases: ["ngcolosi", "kwa ngcolosi"] },
    { name: "Embo", region: "KZN", lat: -29.7650, lng: 30.7000 },
    { name: "KwaNyuswa", region: "KZN", lat: -29.7000, lng: 30.7450, aliases: ["nyuswa", "kwa nyuswa"] },
    { name: "Everton", region: "KZN", lat: -29.8000, lng: 30.8100 },
    { name: "Pinetown", region: "KZN", lat: -29.8170, lng: 30.8570 },
    { name: "Westville", region: "KZN", lat: -29.8330, lng: 30.9300 },
    { name: "Ashwood", region: "KZN", lat: -29.8290, lng: 30.8800, note: "Pinetown" },
    { name: "Queensburgh", region: "KZN", lat: -29.8670, lng: 30.8850, aliases: ["queensburg", "queensborough"] },
    { name: "Malvern", region: "KZN", lat: -29.8750, lng: 30.9150, note: "Queensburgh" },
    { name: "Durban", region: "KZN", lat: -29.8580, lng: 31.0290, aliases: ["dbn"] },
    { name: "Umhlanga", region: "KZN", lat: -29.7270, lng: 31.0850 },
    { name: "Durban North", region: "KZN", lat: -29.7830, lng: 31.0300, aliases: ["durban nth", "dbn north"] },
    { name: "Umbilo", region: "KZN", lat: -29.8790, lng: 30.9880, note: "Durban" },
    { name: "Pietermaritzburg", region: "KZN", lat: -29.6000, lng: 30.3790, aliases: ["pmb"] },
    { name: "Hilton", region: "KZN", lat: -29.5530, lng: 30.2970, aliases: ["hilton kzn"] },
    { name: "Scottsville", region: "KZN", lat: -29.6200, lng: 30.4000, note: "Pietermaritzburg" },
    { name: "Pelham", region: "KZN", lat: -29.6250, lng: 30.3800, note: "Pietermaritzburg" },
    { name: "Kokstad", region: "KZN", lat: -30.5470, lng: 29.4220 },
    { name: "Margate", region: "KZN", lat: -30.8640, lng: 30.3700 },
    { name: "Glenwood", region: "KZN", lat: -29.8640, lng: 30.9930, note: "Durban" },
    { name: "Morningside", region: "KZN", lat: -29.8270, lng: 31.0150, note: "Durban" },
    { name: "Musgrave", region: "KZN", lat: -29.8400, lng: 31.0060, note: "Durban" },
    { name: "Hillary", region: "KZN", lat: -29.8880, lng: 30.9300, note: "Durban" },
    { name: "Chatsworth", region: "KZN", lat: -29.9120, lng: 30.8850, note: "Durban" },
    { name: "Ballito", region: "KZN", lat: -29.5390, lng: 31.2140 },
    { name: "Richards Bay", region: "KZN", lat: -28.7807, lng: 32.0383 },
    { name: "Empangeni", region: "KZN", lat: -28.7480, lng: 31.8930 },
    // South and North Coast towns (town centres, by hand: the long list put these 5-9 km inland, V74).
    { name: "Port Shepstone", region: "KZN", lat: -30.7410, lng: 30.4550 },
    { name: "Shelly Beach", region: "KZN", lat: -30.7960, lng: 30.4090 },
    { name: "Uvongo", region: "KZN", lat: -30.8330, lng: 30.3930 },
    { name: "Port Edward", region: "KZN", lat: -31.0510, lng: 30.2270 },
    { name: "Hibberdene", region: "KZN", lat: -30.5760, lng: 30.5710 },
    { name: "Scottburgh", region: "KZN", lat: -30.2860, lng: 30.7530 },
    { name: "Umkomaas", region: "KZN", lat: -30.2070, lng: 30.7980 },
    { name: "Amanzimtoti", region: "KZN", lat: -30.0560, lng: 30.8800 },
    { name: "Umdloti", region: "KZN", lat: -29.6720, lng: 31.1170 },
    { name: "Mooi River", region: "KZN", lat: -29.2100, lng: 29.9940 },
    { name: "Estcourt", region: "KZN", lat: -29.0100, lng: 29.8700 },
    { name: "Ladysmith", region: "KZN", lat: -28.5539, lng: 29.7784 },
    { name: "Nongoma", region: "KZN", lat: -27.9000, lng: 31.6500 },
    { name: "Ingwavuma", region: "KZN", lat: -27.1340, lng: 32.0000 },
    { name: "Ixopo", region: "KZN", lat: -30.1550, lng: 30.0600 },
    // Gauteng
    { name: "Pretoria", region: "Gauteng", lat: -25.7460, lng: 28.1880, aliases: ["pta", "tshwane"] },
    { name: "East Lynne", region: "Gauteng", lat: -25.7000, lng: 28.2800 },
    { name: "Centurion", region: "Gauteng", lat: -25.8600, lng: 28.1900 },
    { name: "Soshanguve", region: "Gauteng", lat: -25.5500, lng: 28.0950 },
    { name: "Hillcrest", region: "Gauteng", lat: -25.7570, lng: 28.2360, note: "Pretoria" },
    { name: "Waterfall", region: "Gauteng", lat: -26.0050, lng: 28.1050, note: "Midrand", aliases: ["waterfall midrand", "waterfall city"] },
    { name: "Midrand", region: "Gauteng", lat: -25.9890, lng: 28.1280 },
    { name: "Malvern", region: "Gauteng", lat: -26.2000, lng: 28.1030, note: "Johannesburg" },
    { name: "Johannesburg", region: "Gauteng", lat: -26.2040, lng: 28.0470, aliases: ["joburg", "jozi", "jhb", "johannesberg"] },
    { name: "Fourways", region: "Gauteng", lat: -26.0160, lng: 28.0060 },
    { name: "Sandton", region: "Gauteng", lat: -26.1070, lng: 28.0560 },
    { name: "Randburg", region: "Gauteng", lat: -26.0940, lng: 28.0060 },
    { name: "Houghton", region: "Gauteng", lat: -26.1700, lng: 28.0600 },
    { name: "Parktown", region: "Gauteng", lat: -26.1800, lng: 28.0350 },
    { name: "Alberton", region: "Gauteng", lat: -26.2680, lng: 28.1220 },
    { name: "Germiston", region: "Gauteng", lat: -26.2310, lng: 28.1770 },
    { name: "Boksburg", region: "Gauteng", lat: -26.2120, lng: 28.2600 },
    { name: "Brakpan", region: "Gauteng", lat: -26.2370, lng: 28.3690 },
    { name: "Nigel", region: "Gauteng", lat: -26.4310, lng: 28.4770 },
    { name: "Vanderbijlpark", region: "Gauteng", lat: -26.7110, lng: 27.8380 },
    { name: "Vereeniging", region: "Gauteng", lat: -26.6736, lng: 27.9319 },
    { name: "Krugersdorp", region: "Gauteng", lat: -26.0857, lng: 27.7750 },
    { name: "Roodepoort", region: "Gauteng", lat: -26.1625, lng: 27.8725 },
    { name: "Ruimsig", region: "Gauteng", lat: -26.0980, lng: 27.8720, note: "Roodepoort" },
    { name: "Lenasia", region: "Gauteng", lat: -26.3167, lng: 27.8333 },
    { name: "Edenvale", region: "Gauteng", lat: -26.1408, lng: 28.1525 },
    { name: "Benoni", region: "Gauteng", lat: -26.1885, lng: 28.3208 },
    { name: "Kempton Park", region: "Gauteng", lat: -26.1000, lng: 28.2300, aliases: ["kemptonpark"] },
    { name: "Meyerton", region: "Gauteng", lat: -26.5582, lng: 28.0150 },
    { name: "Savanna City", region: "Gauteng", lat: -26.4760, lng: 27.9090, note: "Vereeniging" },
    { name: "Ormonde", region: "Gauteng", lat: -26.2430, lng: 28.0000, note: "Johannesburg" },
    { name: "Ivory Park", region: "Gauteng", lat: -25.9850, lng: 28.2000, note: "Midrand" },
    { name: "Sharpeville", region: "Gauteng", lat: -26.6840, lng: 27.8720, note: "Vereeniging" },
    // Western Cape (centres from the DBE school list's own locations, 2025 Q3)
    { name: "Cape Town", region: "Western Cape", lat: -33.9249, lng: 18.4241, aliases: ["kaapstad", "cpt"] },
    { name: "Bergvliet", region: "Western Cape", lat: -34.0522, lng: 18.4587, note: "Cape Town" },
    { name: "Fish Hoek", region: "Western Cape", lat: -34.1318, lng: 18.4233, aliases: ["fishhoek", "vishoek"] },
    { name: "Durbanville", region: "Western Cape", lat: -33.8347, lng: 18.6502 },
    { name: "Kenilworth", region: "Western Cape", lat: -33.9985, lng: 18.4731, note: "Cape Town" },
    { name: "Table View", region: "Western Cape", lat: -33.8309, lng: 18.5092, aliases: ["tableview"] },
    { name: "Bloubergstrand", region: "Western Cape", lat: -33.8000, lng: 18.4630, aliases: ["blouberg"] },
    { name: "Somerset West", region: "Western Cape", lat: -34.0849, lng: 18.8441 },
    { name: "Franschhoek", region: "Western Cape", lat: -33.8943, lng: 19.1069, aliases: ["franshoek"] },
    { name: "Edgemead", region: "Western Cape", lat: -33.8727, lng: 18.5491, note: "Cape Town" },
    { name: "Pinelands", region: "Western Cape", lat: -33.9384, lng: 18.5098, note: "Cape Town" },
    { name: "Grabouw", region: "Western Cape", lat: -34.1532, lng: 19.0153 },
    { name: "Paarl", region: "Western Cape", lat: -33.7342, lng: 18.9621 },
    { name: "George", region: "Western Cape", lat: -33.9630, lng: 22.4617 },
    { name: "Blanco", region: "Western Cape", lat: -33.9458, lng: 22.4140, note: "George" },
    { name: "Brackenfell", region: "Western Cape", lat: -33.8730, lng: 18.6900, note: "Cape Town" },
    { name: "Milnerton", region: "Western Cape", lat: -33.8715, lng: 18.4975, note: "Cape Town" },
    { name: "Stellenbosch", region: "Western Cape", lat: -33.9321, lng: 18.8602 },
    { name: "Bellville", region: "Western Cape", lat: -33.9007, lng: 18.6290, note: "Cape Town" },
    { name: "Rondebosch", region: "Western Cape", lat: -33.9631, lng: 18.4767, note: "Cape Town" },
    { name: "Lansdowne", region: "Western Cape", lat: -33.9833, lng: 18.5000, note: "Cape Town" },
    { name: "Knysna", region: "Western Cape", lat: -34.0363, lng: 23.0471, aliases: ["knysna"] },
    { name: "Plettenberg Bay", region: "Western Cape", lat: -34.0527, lng: 23.3716, aliases: ["plett", "plettenbergbaai"] },
    { name: "Vanrhynsdorp", region: "Western Cape", lat: -31.6089, lng: 18.7398 },
    { name: "Hermanus", region: "Western Cape", lat: -34.4187, lng: 19.2345 },
    { name: "Mossel Bay", region: "Western Cape", lat: -34.1831, lng: 22.1460, aliases: ["mosselbaai", "mosselbay"] },
    // Eastern Cape
    { name: "Gqeberha", region: "Eastern Cape", lat: -33.9608, lng: 25.6022, aliases: ["port elizabeth", "pe", "nelson mandela bay"] },
    { name: "East London", region: "Eastern Cape", lat: -33.0153, lng: 27.9116, aliases: ["buffalo city", "eastlondon"] },
    { name: "Bedford", region: "Eastern Cape", lat: -32.6797, lng: 26.0856 },
    { name: "Gonubie", region: "Eastern Cape", lat: -32.9370, lng: 28.0150, note: "East London" },
    { name: "Humansdorp", region: "Eastern Cape", lat: -34.0330, lng: 24.7700 },
    { name: "Sterkspruit", region: "Eastern Cape", lat: -30.5260, lng: 27.3680 },
    { name: "Mthatha", region: "Eastern Cape", lat: -31.5890, lng: 28.7840, aliases: ["umtata"] },
    { name: "Kimberley", region: "Northern Cape", lat: -28.7280, lng: 24.7500 },
    { name: "Mtubatuba", region: "KZN", lat: -28.4170, lng: 32.1830 },
    { name: "Park Rynie", region: "KZN", lat: -30.3170, lng: 30.7330, note: "Scottburgh" },
    { name: "Greytown", region: "KZN", lat: -29.0740, lng: 30.6020 },
    { name: "Modimolle", region: "Limpopo", lat: -24.6996, lng: 28.4062, aliases: ["nylstroom"] },
    { name: "Settlers", region: "Limpopo", lat: -24.9500, lng: 28.5330, note: "Bela-Bela" },
    { name: "Polokwane", region: "Limpopo", lat: -23.9045, lng: 29.4689, aliases: ["pietersburg"] },
    { name: "Mokopane", region: "Limpopo", lat: -24.1944, lng: 29.0097, aliases: ["potgietersrus"] },
    { name: "Hoedspruit", region: "Limpopo", lat: -24.3550, lng: 30.9600 },
    { name: "Makhado", region: "Limpopo", lat: -23.0450, lng: 29.9050, aliases: ["louis trichardt"] },
    { name: "Groblersdal", region: "Limpopo", lat: -25.1700, lng: 29.3970 },
    { name: "Howick", region: "KZN", lat: -29.4780, lng: 30.2300 },
    { name: "Strand", region: "Western Cape", lat: -34.1100, lng: 18.8270, note: "Somerset West" },
    { name: "Carletonville", region: "Gauteng", lat: -26.3600, lng: 27.3980 },
    { name: "Cullinan", region: "Gauteng", lat: -25.6720, lng: 28.5210 },
    { name: "Malmesbury", region: "Western Cape", lat: -33.4608, lng: 18.7271 },
    { name: "Jeffreys Bay", region: "Eastern Cape", lat: -34.0500, lng: 24.9150, aliases: ["j-bay", "jbay"] },
    { name: "Queenstown", region: "Eastern Cape", lat: -31.8976, lng: 26.8753, aliases: ["komani"] }
  ];

  var RADII = [2, 5, 10, 20]; // km choices offered on the search screen

  // How many single-letter edits turn a into b (Levenshtein distance). Used for spelling suggestions.
  function editDistance(a, b) {
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i];
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }

  function key(text) { return L.normalise(text).replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim(); }

  // Words for each region, so "Hillcrest, KZN" or "Waterfall Gauteng" can pick the right one.
  var REGION_WORDS = {
    KZN: ["kzn", "kwazulu natal", "kwazulunatal", "natal"],
    Gauteng: ["gauteng", "gp", "gt"],
    "Western Cape": ["western cape", "wc", "w cape"],
    "Eastern Cape": ["eastern cape", "ec", "e cape"],
    "Free State": ["free state", "fs"], Limpopo: ["limpopo", "lp"], Mpumalanga: ["mpumalanga", "mp"],
    "North West": ["north west", "nw"], "Northern Cape": ["northern cape", "nc"]
  };

  // "Hillcrest, KZN 3610" -> { text: "hillcrest", region: "KZN" }. Strips commas, postcodes and a trailing province.
  function splitQuery(query) {
    var q = key(String(query == null ? "" : query).replace(/,/g, " ")).replace(/\b\d{4}\b/g, "").replace(/\s+/g, " ").trim();
    var region = null;
    Object.keys(REGION_WORDS).forEach(function (r) {
      REGION_WORDS[r].forEach(function (w) {
        if (!region && q.length > w.length && q.slice(-w.length - 1) === " " + w) { region = r; q = q.slice(0, -w.length - 1).trim(); }
      });
    });
    return { text: q, region: region };
  }

  // Every known place whose name or nickname is exactly what was typed (two when a name exists in two provinces).
  function findPlaces(query) {
    var sq = splitQuery(query);
    if (!sq.text) return [];
    return PLACES.filter(function (p) {
      var hit = key(p.name) === sq.text || (p.aliases || []).some(function (a) { return key(a) === sq.text; });
      return hit && (!sq.region || p.region === sq.region);
    });
  }

  // Is the whole search a place we know? "waterfall", "Botha's Hill", "jhb", "Hillcrest, KZN" → that place.
  // When a name is in two provinces and the parent didn't say which, the first listed (the area we cover best) wins,
  // and the app offers the other one ("Looking for Waterfall, Midrand, Gauteng?").
  function findPlace(query) {
    return findPlaces(query)[0] || null;
  }

  // Other places with the same name in another province.
  function namesakes(place) {
    // From our own list, only our own namesakes (not every small "Hillcrest" in the long list).
    return place ? PLACES.filter(function (p) { return p !== place && p.name === place.name && (place.extra || !p.extra); }) : [];
  }

  // "Waterfall, KZN" style label, used wherever a place is shown so same-name places can't be mixed up.
  function placeLabel(p) { return p ? p.name + ", " + (p.note ? p.note + ", " : "") + p.region : ""; }

  // Closest-spelled known place or school area, for "Did you mean …?". Only offered when close enough.
  function suggest(query, schools) {
    var q = key(query);
    if (q.length < 3) return null;
    var names = PLACES.map(function (p) { return p.name; })
      .concat((schools || []).map(function (s) { return s.area; }), (schools || []).map(function (s) { return s.city; }))
      .filter(Boolean);
    var best = null, bestScore = Infinity;
    names.forEach(function (n) {
      var d = editDistance(q, key(n));
      if (d < bestScore) { best = n; bestScore = d; }
    });
    var allowed = q.length <= 5 ? 1 : 2; // short words need a closer match
    return best && bestScore > 0 && bestScore <= allowed ? best : null;
  }

  // Schools near a point, within radiusKm, closest first.
  // Schools with no published location are returned separately when their address names the chosen place,
  // or (for "near me") any known place within the radius, so GPS users still see them.
  function schoolsNear(schools, point, radiusKm, placeName) {
    var near = [], unknown = [];
    var names = placeName ? [placeName] : PLACES.filter(function (p) {
      if (p.extra) return false; // the long list (data/places-za.json) has too many small names to match addresses on
      // +3 km because place centres are rough: a school "in Forest Hills" can sit nearer than the suburb's middle.
      return L.distanceKm(point.lat, point.lng, p.lat, p.lng) <= Math.max(radiusKm, 5) + 3;
    }).map(function (p) { return p.name; });
    schools.forEach(function (s) {
      if (typeof s.lat === "number" && typeof s.lng === "number") {
        var d = L.distanceKm(point.lat, point.lng, s.lat, s.lng);
        if (d <= radiusKm) near.push(Object.assign({}, s, { distanceKm: d }));
      } else if (names.some(function (n) { return L.matchesQuery(s, n); })) {
        unknown.push(Object.assign({}, s, { distanceKm: null }));
      }
    });
    near.sort(function (a, b) { return a.distanceKm - b.distanceKm; });
    return { near: near, unknownLocation: unknown };
  }

  // Places whose name starts with (or contains) what the parent has typed so far, for the suggestion list.
  function matchPlaces(text, limit) {
    var q = splitQuery(text).text;
    if (!q) return [];
    var starts = [], contains = [];
    PLACES.forEach(function (p) {
      var names = [p.name].concat(p.aliases || []).map(key);
      if (names.some(function (n) { return n.indexOf(q) === 0; })) starts.push(p);
      else if (names.some(function (n) { return n.indexOf(q) !== -1; })) contains.push(p);
    });
    // Our own list first (in its order), then the long list's places, bigger towns (more schools) first.
    function rank(a, b) { return (a.extra ? 1 : 0) - (b.extra ? 1 : 0) || (b.size || 0) - (a.size || 0); }
    return starts.sort(rank).concat(contains.sort(rank)).slice(0, limit || 6);
  }

  // The long list of South African suburbs and towns (data/places-za.json, rows of [name, province, lat, lng, size]),
  // added after our own list when the parent starts typing. A name our list already has in that province is skipped,
  // so our hand-checked points always win. Bigger places go first, so "Port Edward" finds the bigger one first.
  // Each long-list point is ROUGH: the middle of the schools that use the name, so a town whose rural schools carry
  // its name can sit a few km inland. Good enough to sort schools by distance; add a place above when it isn't.
  var moreAdded = false;
  function addPlaces(rows) {
    if (moreAdded || !Array.isArray(rows)) return 0;
    moreAdded = true;
    var have = {};
    PLACES.forEach(function (p) { [p.name].concat(p.aliases || []).forEach(function (n) { have[key(n) + "|" + p.region] = true; }); });
    var added = 0;
    function coord(n) { return typeof n === "number" && isFinite(n); } // L.isNum is for money and rejects negatives
    rows.filter(function (r) { return Array.isArray(r) && typeof r[0] === "string" && typeof r[1] === "string" && coord(r[2]) && coord(r[3]); })
      .sort(function (a, b) { return (b[4] || 0) - (a[4] || 0); })
      .forEach(function (r) {
        var k = key(r[0]) + "|" + r[1];
        if (!key(r[0]) || have[k]) return;
        have[k] = true;
        PLACES.push({ name: r[0].slice(0, 40), region: r[1].slice(0, 20), lat: r[2], lng: r[3], size: L.isNum(r[4]) ? r[4] : 0, extra: true });
        added++;
      });
    return added;
  }

  // "Waterfall" or "Waterfall|Gauteng" (how the last place is remembered) -> that place. Plain names mean the first one.
  function placeByName(name) {
    var parts = String(name || "").split("|");
    return PLACES.filter(function (p) { return p.name === parts[0] && (!parts[1] || p.region === parts[1]); })[0] || null;
  }

  // A full address ("12 Old Main Road, Hillcrest, 3610") -> the known suburb inside it, so typing your
  // address works too. Skips names used as street names ("Kloof Road"), and prefers a suburb over a big city.
  var ROAD_WORDS = /^(road|rd|street|st|avenue|ave|drive|dr|lane|ln|crescent|cres|way|close|place|pl|boulevard|blvd|terrace|highway|hwy|park|grove)$/;
  var CITIES = ["Durban", "Pietermaritzburg", "Johannesburg", "Pretoria", "Cape Town", "Gqeberha"];
  function placeInText(text) {
    var sq = splitQuery(text);
    var words = sq.text.split(" ").filter(Boolean);
    if (words.length < 2) return null; // one word is handled by the normal search
    var found = [];
    PLACES.forEach(function (p) {
      [p.name].concat(p.aliases || []).forEach(function (n) {
        var nw = key(n).split(" ");
        for (var i = 0; i + nw.length <= words.length; i++) {
          if (words.slice(i, i + nw.length).join(" ") !== nw.join(" ")) continue;
          if (ROAD_WORDS.test(words[i + nw.length] || "")) continue; // "Kloof Road" is a street, not Kloof
          found.push({ place: p, i: i });
        }
      });
    });
    // Which province does the rest of the address point to? A province word ("Gauteng"), a city we know
    // ("Pretoria"), or the postcode (KZN postcodes are 3000-4999). Used to pick the right Hillcrest or Waterfall (B-v13).
    var region = sq.region;
    found.forEach(function (f) { if (!region && CITIES.indexOf(f.place.name) !== -1) region = f.place.region; });
    // Rough postcode ranges: KZN 3000-4999; Gauteng 0001-0299 (Pretoria) and 1400-2199 (Johannesburg, East Rand, Midrand);
    // Eastern Cape 5000-6499 (East London, Gqeberha); Western Cape 6500-8299 (George to Cape Town and the West Coast).
    var code = Number((/\b(\d{4})\b/.exec(String(text)) || [])[1]);
    if (!region && code > 0) region = code >= 3000 && code <= 4999 ? "KZN" : (code <= 299 || (code >= 1400 && code <= 2199)) ? "Gauteng"
      : code >= 5000 && code <= 6499 ? "Eastern Cape" : code >= 6500 && code <= 8299 ? "Western Cape" : "elsewhere";
    var best = null;
    found.forEach(function (f) {
      if (region && f.place.region !== region) return;
      // Suburbs beat cities; then the first place named wins, because an address goes from the suburb to the bigger
      // area ("Inanda Road, Waterfall, Hillcrest" is in Waterfall).
      var score = (CITIES.indexOf(f.place.name) === -1 ? 1000 : 0) - f.i - (f.place.extra ? 1500 : 0); // our own list beats the long list
      // "Waterfall, Midrand": the place whose note names another word in the address wins.
      if (f.place.note && words.indexOf(key(f.place.note)) !== -1) score += 2000;
      if (!best || score > best.score) best = { place: f.place, score: score };
    });
    // A name we know, but in a province the address says we don't cover: better "not covered" than the wrong place.
    return best ? best.place : null;
  }

  L.placeInText = placeInText;
  L.PLACES = PLACES;
  L.matchPlaces = matchPlaces;
  L.addPlaces = addPlaces;
  L.placeByName = placeByName;
  L.RADII = RADII;
  L.editDistance = editDistance;
  L.findPlace = findPlace;
  L.findPlaces = findPlaces;
  L.namesakes = namesakes;
  L.placeLabel = placeLabel;
  L.splitQuery = splitQuery;
  L.suggestPlace = suggest;
  L.schoolsNear = schoolsNear;
  if (typeof module !== "undefined" && module.exports) module.exports = L;
})(this);
