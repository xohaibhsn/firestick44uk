#!/usr/bin/env node
/**
 * PHX-021 — scan a directory for UTF-8 BOM (EF BB BF) and UTF-16 BOMs (FF FE / FE FF).
 * Usage: node tools/evidence/check-encoding.js <dir>
 * Exit 1 if any matching file is found.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const fs = require("fs");
const path = require("path");

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) {
    console.error("MISSING_DIR " + dir);
    process.exit(2);
  }
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else if (ent.isFile()) out.push(p);
  }
  return out;
}

function classify(buf) {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return "BOM-UTF8";
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return "UTF16-LE";
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) return "UTF16-BE";
  return null;
}

function main(argv) {
  const target = argv[2];
  if (!target) {
    console.error("Usage: node tools/evidence/check-encoding.js <dir>");
    process.exit(2);
  }
  const root = path.resolve(target);
  const files = walk(root);
  const bad = [];
  for (const f of files) {
    const fd = fs.openSync(f, "r");
    try {
      const buf = Buffer.alloc(4);
      const n = fs.readSync(fd, buf, 0, 4, 0);
      const kind = classify(buf.subarray(0, n));
      if (kind) bad.push({ file: path.relative(root, f) || path.basename(f), kind });
    } finally {
      fs.closeSync(fd);
    }
  }
  console.log("encoding-check root=" + root);
  console.log("files_scanned=" + files.length);
  console.log("bom_utf8=" + bad.filter((b) => b.kind === "BOM-UTF8").length);
  console.log("utf16=" + bad.filter((b) => b.kind === "UTF16-LE" || b.kind === "UTF16-BE").length);
  for (const b of bad) {
    console.log("BAD " + b.kind + " " + b.file.replace(/\\/g, "/"));
  }
  if (bad.length) {
    console.error("FAIL encoding: " + bad.length + " file(s)");
    process.exit(1);
  }
  console.log("OK 0 BOM / 0 UTF-16");
  process.exit(0);
}

if (require.main === module) {
  main(process.argv);
}

module.exports = { classify, walk };
