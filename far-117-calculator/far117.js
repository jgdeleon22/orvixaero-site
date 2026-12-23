/* FAR 117 unaugmented Table A / Table B lookup and rest helpers.
   Values match 14 CFR Part 117 as published on eCFR. Planning aid only. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Far117 = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Each row: start minute, end minute inclusive, 7 FDP limits for 1..7+ segments.
  var TABLE_B = [
    { start: 0, end: 3 * 60 + 59, label: "0000–0359", limits: [9, 9, 9, 9, 9, 9, 9] },
    { start: 4 * 60, end: 4 * 60 + 59, label: "0400–0459", limits: [10, 10, 10, 10, 9, 9, 9] },
    { start: 5 * 60, end: 5 * 60 + 59, label: "0500–0559", limits: [12, 12, 12, 12, 11.5, 11, 10.5] },
    { start: 6 * 60, end: 6 * 60 + 59, label: "0600–0659", limits: [13, 13, 12, 12, 11.5, 11, 10.5] },
    { start: 7 * 60, end: 11 * 60 + 59, label: "0700–1159", limits: [14, 14, 13, 13, 12.5, 12, 11.5] },
    { start: 12 * 60, end: 12 * 60 + 59, label: "1200–1259", limits: [13, 13, 13, 13, 12.5, 12, 11.5] },
    { start: 13 * 60, end: 16 * 60 + 59, label: "1300–1659", limits: [12, 12, 12, 12, 11.5, 11, 10.5] },
    { start: 17 * 60, end: 21 * 60 + 59, label: "1700–2159", limits: [12, 12, 11, 11, 10, 9, 9] },
    { start: 22 * 60, end: 22 * 60 + 59, label: "2200–2259", limits: [11, 11, 10, 10, 9, 9, 9] },
    { start: 23 * 60, end: 23 * 60 + 59, label: "2300–2359", limits: [10, 10, 10, 9, 9, 9, 9] }
  ];

  var TABLE_A = [
    { start: 0, end: 4 * 60 + 59, label: "0000–0459", hours: 8 },
    { start: 5 * 60, end: 19 * 60 + 59, label: "0500–1959", hours: 9 },
    { start: 20 * 60, end: 23 * 60 + 59, label: "2000–2359", hours: 8 }
  ];

  function clampSegments(n) {
    n = Number(n);
    if (!isFinite(n) || n < 1) return 1;
    if (n >= 7) return 7;
    return Math.floor(n);
  }

  function parseTime(value) {
    if (value == null) return null;
    var s = String(value).trim();
    var m = s.match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    var h = Number(m[1]);
    var min = Number(m[2]);
    if (h > 23 || min > 59) return null;
    return h * 60 + min;
  }

  function formatClock(totalMinutes) {
    var m = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
    var h = Math.floor(m / 60);
    var min = m % 60;
    return String(h).padStart(2, "0") + String(min).padStart(2, "0");
  }

  function formatHours(hours) {
    var whole = Math.floor(hours);
    var mins = Math.round((hours - whole) * 60);
    if (mins === 60) { whole += 1; mins = 0; }
    if (mins === 0) return whole + (whole === 1 ? " hour" : " hours");
    return whole + " hr " + mins + " min";
  }

  function findBand(table, minutes) {
    for (var i = 0; i < table.length; i++) {
      if (minutes >= table[i].start && minutes <= table[i].end) return table[i];
    }
    return null;
  }

  function tableB(reportMinutes, segments) {
    var band = findBand(TABLE_B, reportMinutes);
    if (!band) return null;
    var col = clampSegments(segments) - 1;
    return {
      band: band.label,
      segments: clampSegments(segments),
      hours: band.limits[col],
      limits: band.limits.slice()
    };
  }

  function tableA(reportMinutes) {
    var band = findBand(TABLE_A, reportMinutes);
    if (!band) return null;
    return { band: band.label, hours: band.hours };
  }

  function lookup(opts) {
    var report = typeof opts.reportMinutes === "number" ? opts.reportMinutes : parseTime(opts.reportTime);
    if (report == null) return { ok: false, error: "Enter a report time in 24-hour local acclimated time." };
    var segs = clampSegments(opts.segments);
    var b = tableB(report, segs);
    var a = tableA(report);
    var fdp = b.hours;
    if (opts.unacclimated) fdp = Math.max(0, fdp - 0.5);
    var extended = fdp;
    if (opts.extension) extended = fdp + 2;
    var result = {
      ok: true,
      reportMinutes: report,
      reportClock: formatClock(report),
      segments: segs,
      tableBBand: b.band,
      tableBHours: b.hours,
      tableBLimits: b.limits,
      unacclimated: !!opts.unacclimated,
      scheduledFdpHours: fdp,
      extension: !!opts.extension,
      extendedFdpHours: extended,
      tableABand: a.band,
      tableAHours: a.hours,
      restHours: 10,
      sleepOpportunityHours: 8,
      weeklyRestHours: 30,
      weeklyRestWindowHours: 168
    };
    if (opts.plannedFdpHours != null && opts.plannedFdpHours !== "") {
      var planned = Number(opts.plannedFdpHours);
      if (isFinite(planned) && planned >= 0) {
        result.plannedFdpHours = planned;
        result.plannedFdpOk = planned <= fdp + 1e-9;
        result.plannedFdpOkWithExtension = planned <= extended + 1e-9;
      }
    }
    if (opts.plannedFlightHours != null && opts.plannedFlightHours !== "") {
      var flight = Number(opts.plannedFlightHours);
      if (isFinite(flight) && flight >= 0) {
        result.plannedFlightHours = flight;
        result.plannedFlightOk = flight <= a.hours + 1e-9;
      }
    }
    var release = typeof opts.releaseMinutes === "number" ? opts.releaseMinutes : parseTime(opts.releaseTime);
    if (release != null) {
      result.releaseMinutes = release;
      result.releaseClock = formatClock(release);
      result.earliestReportMinutes = (release + 10 * 60) % 1440;
      result.earliestReportClock = formatClock(result.earliestReportMinutes);
      result.dutyHours = ((release - report) + 1440) % 1440 / 60;
      if (result.dutyHours === 0 && release !== report) result.dutyHours = 24;
      result.dutyWithinTableB = result.dutyHours <= fdp + 1e-9;
    }
    if (opts.weeklyRest === "yes" || opts.weeklyRest === true) result.weeklyRestMet = true;
    if (opts.weeklyRest === "no" || opts.weeklyRest === false) result.weeklyRestMet = false;
    return result;
  }

  return {
    TABLE_B: TABLE_B,
    TABLE_A: TABLE_A,
    parseTime: parseTime,
    formatClock: formatClock,
    formatHours: formatHours,
    clampSegments: clampSegments,
    tableB: tableB,
    tableA: tableA,
    lookup: lookup
  };
});
