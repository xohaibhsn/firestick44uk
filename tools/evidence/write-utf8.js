#!/usr/bin/env node
/**
 * PHX-021 — write stdin to <outFile> as UTF-8 WITHOUT BOM.
 * Usage:  cmd 2>&1 | node tools/evidence/write-utf8.js out.log
 */
/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const fs = require("fs");
const path = require("path");

function writeUtf8NoBom(outFile, data) {
  const abs = path.resolve(outFile);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), "utf8");
  // Guard: strip a leading UTF-8 BOM if present in the payload.
  const payload =
    buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf
      ? buf.subarray(3)
      : buf;
  fs.writeFileSync(abs, payload);
  return abs;
}

function main(argv) {
  const outFile = argv[2];
  if (!outFile) {
    console.error("Usage: node tools/evidence/write-utf8.js <outFile>");
    process.exit(2);
  }
  const chunks = [];
  process.stdin.on("data", (c) => chunks.push(Buffer.from(c)));
  process.stdin.on("end", () => {
    const abs = writeUtf8NoBom(outFile, Buffer.concat(chunks));
    process.stderr.write("wrote " + abs + " (utf8-no-bom)\n");
  });
  process.stdin.on("error", (err) => {
    console.error(String(err && err.message ? err.message : err));
    process.exit(1);
  });
}

if (require.main === module) {
  main(process.argv);
}

module.exports = { writeUtf8NoBom };
