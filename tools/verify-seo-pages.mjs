#!/usr/bin/env node
/* Verify FAR 117 Table B lookups, JSON-LD, and SEO tag lengths. */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const Far117 = require(join(root, "far-117-calculator/far117.js"));

const OFFICIAL_B = [
  ["0000-0359", [9, 9, 9, 9, 9, 9, 9]],
  ["0400-0459", [10, 10, 10, 10, 9, 9, 9]],
  ["0500-0559", [12, 12, 12, 12, 11.5, 11, 10.5]],
  ["0600-0659", [13, 13, 12, 12, 11.5, 11, 10.5]],
  ["0700-1159", [14, 14, 13, 13, 12.5, 12, 11.5]],
  ["1200-1259", [13, 13, 13, 13, 12.5, 12, 11.5]],
  ["1300-1659", [12, 12, 12, 12, 11.5, 11, 10.5]],
  ["1700-2159", [12, 12, 11, 11, 10, 9, 9]],
  ["2200-2259", [11, 11, 10, 10, 9, 9, 9]],
  ["2300-2359", [10, 10, 10, 9, 9, 9, 9]]
];

const OFFICIAL_A = [
  ["0000-0459", 8],
  ["0500-1959", 9],
  ["2000-2359", 8]
];

function parseBand(label) {
  const [a, b] = label.split("-");
  const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2));
  return [toMin(a), toMin(b)];
}

let failures = 0;
function fail(msg) {
  failures += 1;
  console.error("FAIL:", msg);
}

let lookups = 0;
for (const [label, limits] of OFFICIAL_B) {
  const [start, end] = parseBand(label);
  for (let minute = start; minute <= end; minute++) {
    for (let seg = 1; seg <= 8; seg++) {
      const got = Far117.tableB(minute, seg);
      const expected = limits[Math.min(seg, 7) - 1];
      lookups += 1;
      if (!got || got.hours !== expected) {
        fail(`Table B ${label} minute ${minute} segs ${seg}: expected ${expected}, got ${got && got.hours}`);
      }
    }
  }
}

for (const [label, hours] of OFFICIAL_A) {
  const [start, end] = parseBand(label);
  for (let minute = start; minute <= end; minute++) {
    const got = Far117.tableA(minute);
    if (!got || got.hours !== hours) fail(`Table A ${label} minute ${minute}: expected ${hours}, got ${got && got.hours}`);
  }
}

const sample = Far117.lookup({ reportTime: "07:30", segments: 2, unacclimated: true, extension: true });
if (sample.tableBHours !== 14) fail("07:30 / 2 segs should be 14");
if (sample.scheduledFdpHours !== 13.5) fail("unacclimated should subtract 0.5");
if (sample.extendedFdpHours !== 15.5) fail("extension should add 2 after unacclimated reduction");

const rest = Far117.lookup({ reportTime: "06:00", segments: 4, releaseTime: "18:15" });
if (rest.earliestReportClock !== "0415") fail(`rest earliest report expected 0415, got ${rest.earliestReportClock}`);

function extract(html, re) {
  const m = html.match(re);
  return m ? m[1] : null;
}

const pages = [
  "far-117-calculator/index.html",
  "logten-pro-alternative/index.html"
];

for (const page of pages) {
  const html = readFileSync(join(root, page), "utf8");
  const title = extract(html, /<title>([^<]*)<\/title>/);
  const desc = extract(html, /<meta name="description" content="([^"]*)"/);
  if (!title) fail(`${page} missing title`);
  else if (title.length < 30 || title.length > 60) fail(`${page} title length ${title.length}: ${title}`);
  if (!desc) fail(`${page} missing description`);
  else if (desc.length < 110 || desc.length > 160) fail(`${page} description length ${desc.length}: ${desc}`);
  if (!html.includes('rel="canonical"')) fail(`${page} missing canonical`);
  if (!html.includes('property="og:title"')) fail(`${page} missing og:title`);
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (!blocks.length) fail(`${page} missing JSON-LD`);
  let sawOrg = false;
  for (const block of blocks) {
    try {
      const data = JSON.parse(block[1]);
      const types = [].concat(data["@type"] || []);
      if (types.includes("Organization")) {
        sawOrg = true;
        const same = data.sameAs || [];
        for (const url of ["https://x.com/OrvixTeam", "https://www.facebook.com/profile.php?id=61595560295276", "https://www.reddit.com/user/OrvixTeam/"]) {
          if (!same.includes(url)) fail(`${page} Organization sameAs missing ${url}`);
        }
      }
    } catch (err) {
      fail(`${page} invalid JSON-LD: ${err.message}`);
    }
  }
  if (!sawOrg) fail(`${page} missing Organization JSON-LD`);
}

const banned = [
  new RegExp(["Jor", "ge"].join(""), "i"),
  new RegExp(["made by ", "pilots"].join(""), "i"),
  new RegExp("\\b" + ["in", "die"].join("") + "\\b", "i")
];
const diffFiles = [
  "far-117-calculator/index.html",
  "far-117-calculator/far117.js",
  "logten-pro-alternative/index.html",
  "index.html",
  "sitemap.xml",
  "llms.txt",
  "404.html"
];
for (const file of diffFiles) {
  const text = readFileSync(join(root, file), "utf8");
  for (const re of banned) {
    if (re.test(text)) fail(`${file} contains banned phrase ${re}`);
  }
}

if (failures) {
  console.error(`${failures} failure(s)`);
  process.exit(1);
}
console.log(`OK: ${lookups} Table B lookups, Table A minutes, JSON-LD, titles, descriptions, brand checks.`);
