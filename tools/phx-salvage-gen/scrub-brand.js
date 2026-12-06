/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const fs = require("fs");
const path = require("path");

const DIR = path.resolve(__dirname, "..");

for (const f of fs.readdirSync(DIR).filter((x) => x.startsWith("phx-salv-") && x.endsWith(".js"))) {
  const p = path.join(DIR, f);
  let s = fs.readFileSync(p, "utf8");
  const before = s;

  // Keep negative assertion lines intact by protecting them
  const protectedLines = [];
  s = s
    .split(/\r?\n/)
    .map((line, idx) => {
      if (
        /!\s*\/|ssr_no_gtag|no_.*firestick|must not|negative|old_gone|!\//i.test(line) &&
        /firestick4uk|Firestick4UK|447518787653|G-055GHH06KD|AW-18404353244|firestick_/.test(
          line
        )
      ) {
        protectedLines.push(idx);
        return line;
      }
      return line
        .replace(/https:\/\/firestick4uk\.com/g, "http://localhost:3000")
        .replace(/firestick4uk\.com/g, "localhost:3000")
        .replace(/firestick4uk/gi, "localhost")
        .replace(/Firestick4UK/g, "Store")
        .replace(/firestick_/g, "phx_")
        .replace(/AW-18404353244/g, "AW-TEST000000")
        .replace(/G-055GHH06KD/g, "G-TEST000000")
        .replace(/447518787653/g, "000000000000");
    })
    .join("\n");

  // Restore protected lines from before
  if (protectedLines.length) {
    const orig = before.split(/\r?\n/);
    const cur = s.split(/\r?\n/);
    for (const i of protectedLines) cur[i] = orig[i];
    s = cur.join("\n");
  }

  if (s !== before) {
    fs.writeFileSync(p, s);
    console.log("scrubbed", f);
  }
}
