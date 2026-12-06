/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * PHX-018: emit reclassification.csv with RFC4180 quoting
 * (double embedded quotes; quote fields with comma/quote/newline).
 *
 * Usage: node tools/phx-salvage-gen/write-reclassification-csv.js [outPath]
 * Default out: tools/phx-salvage-gen/reclassification.csv
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "../..");
const { ROWS } = require(path.join(
  ROOT,
  "scripts/phx-salvage/_lib/reclassify-142.js"
));

/** RFC4180 field quoting */
function csvField(value) {
  const s = String(value ?? "");
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function buildCsv(rows = ROWS) {
  const header = "suite,assert,old_status,new_status,reason,evidence";
  const lines = rows.map((r) =>
    [
      csvField(r.suite),
      csvField(r.assert),
      csvField("KNOWN_GAP"),
      csvField(r.status),
      csvField(r.reason),
      csvField(r.evidence + (r.phx ? ";phx=" + r.phx : "")),
    ].join(",")
  );
  return header + "\n" + lines.join("\n") + "\n";
}

function writeCsv(outPath) {
  const dest =
    outPath || path.join(__dirname, "reclassification.csv");
  fs.writeFileSync(dest, buildCsv(), "utf8");
  return dest;
}

if (require.main === module) {
  const dest = writeCsv(process.argv[2]);
  console.log("wrote", dest, "rows", ROWS.length);
}

module.exports = { csvField, buildCsv, writeCsv, ROWS };
