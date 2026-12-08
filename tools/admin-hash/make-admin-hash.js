#!/usr/bin/env node
/**
 * PHX-021 — generate ADMIN_PASSWORD_HASH (bcrypt cost 12).
 * NEVER prints the hash. Copies to clipboard via clip.exe stdin only, then clears.
 */
"use strict";

const { spawn } = require("child_process");
const bcrypt = require("bcryptjs");

const BCRYPT_COST = 12;
const MIN_LEN = 14;
const MAX_ATTEMPTS = 3;
const CLIP_CLEAR_SECS = 120;

/**
 * @param {string} pw
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
function validatePassword(pw) {
  const s = String(pw || "");
  if (s.length < MIN_LEN) {
    return { ok: false, reason: "Password must be at least " + MIN_LEN + " characters" };
  }
  if (s.toLowerCase() === "admin") {
    return { ok: false, reason: 'Password must not equal "admin"' };
  }
  if (/password/i.test(s)) {
    return { ok: false, reason: 'Password must not contain "password"' };
  }
  return { ok: true };
}

/**
 * @param {string} pw
 * @param {{ hashSync?: Function, compareSync?: Function }} [bc]
 * @returns {string} bcrypt hash
 */
function makeHash(pw, bc) {
  const impl = bc || bcrypt;
  const hash = impl.hashSync(String(pw), BCRYPT_COST);
  if (!impl.compareSync(String(pw), hash)) {
    throw new Error("bcrypt self-check failed");
  }
  return hash;
}

/**
 * Copy text to Windows clipboard via clip.exe stdin (no argv interpolation).
 * @param {string} text
 * @param {typeof spawn} [spawner]
 * @returns {Promise<void>}
 */
function copyToClipboard(text, spawner) {
  const spawnFn = spawner || spawn;
  return new Promise((resolve, reject) => {
    const child = spawnFn("clip.exe", [], {
      stdio: ["pipe", "ignore", "ignore"],
      windowsHide: true,
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error("clip.exe exited " + code));
    });
    child.stdin.write(String(text), "utf8");
    child.stdin.end();
  });
}

function promptHidden(question) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    if (!stdin.isTTY) {
      reject(new Error("stdin is not a TTY"));
      return;
    }
    stdout.write(question);
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let buf = "";
    function cleanup() {
      stdin.removeListener("data", onData);
      try {
        stdin.setRawMode(!!wasRaw);
      } catch {
        /* ignore */
      }
    }
    function onData(ch) {
      if (ch === "\u0003") {
        cleanup();
        stdout.write("\n");
        reject(new Error("aborted"));
        return;
      }
      if (ch === "\r" || ch === "\n") {
        cleanup();
        stdout.write("\n");
        resolve(buf);
        return;
      }
      if (ch === "\u0008" || ch === "\u007f") {
        if (buf.length) buf = buf.slice(0, -1);
        return;
      }
      if (ch === "\u0015") {
        buf = "";
        return;
      }
      // Ignore other control chars; never echo.
      if (ch.length === 1 && ch >= " ") {
        buf += ch;
      } else if (ch.length > 1) {
        for (const c of ch) {
          if (c >= " ") buf += c;
        }
      }
    }
    stdin.on("data", onData);
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function clearClipboardSoon(spawner) {
  await copyToClipboard("", spawner);
}

async function runInteractive() {
  let attempts = 0;
  let password = "";
  while (attempts < MAX_ATTEMPTS) {
    attempts++;
    let a = "";
    let b = "";
    try {
      a = await promptHidden("New admin password: ");
      b = await promptHidden("Confirm: ");
    } catch (err) {
      if (String(err && err.message) === "aborted") {
        process.stderr.write("Aborted.\n");
        process.exit(130);
      }
      throw err;
    }
    if (a !== b) {
      process.stderr.write("Passwords do not match. Try again.\n");
      a = "";
      b = "";
      continue;
    }
    const v = validatePassword(a);
    if (!v.ok) {
      process.stderr.write(v.reason + ". Try again.\n");
      a = "";
      b = "";
      continue;
    }
    password = a;
    a = "";
    b = "";
    break;
  }
  if (!password) {
    process.stderr.write("Too many failed attempts.\n");
    process.exit(1);
  }

  let hash = "";
  try {
    hash = makeHash(password);
  } finally {
    password = "";
  }

  await copyToClipboard(hash);
  // Drop local reference as far as JS allows.
  hash = "";

  console.log(
    "Hash copied to clipboard. Paste it into hPanel → Environment variables → ADMIN_PASSWORD_HASH. Username is: admin"
  );

  let cleared = false;
  const clearNow = async () => {
    if (cleared) return;
    cleared = true;
    try {
      await clearClipboardSoon();
      console.log("Clipboard cleared.");
    } catch {
      console.log("Clipboard clear attempted.");
    }
  };

  console.log(
    "Clipboard will clear in " + CLIP_CLEAR_SECS + "s (press Enter to clear now)..."
  );

  await new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      try {
        process.stdin.setRawMode(false);
      } catch {
        /* ignore */
      }
      process.stdin.pause();
      resolve();
    };
    const timer = setTimeout(finish, CLIP_CLEAR_SECS * 1000);
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
      process.stdin.once("data", (ch) => {
        if (ch === "\u0003") {
          clearTimeout(timer);
          finish();
          return;
        }
        if (ch === "\r" || ch === "\n") {
          clearTimeout(timer);
          finish();
        }
      });
    }
  });

  await clearNow();
}

if (require.main === module) {
  runInteractive().catch((err) => {
    process.stderr.write(String(err && err.message ? err.message : err) + "\n");
    process.exit(1);
  });
}

module.exports = {
  validatePassword,
  makeHash,
  copyToClipboard,
  BCRYPT_COST,
  MIN_LEN,
  MAX_ATTEMPTS,
};
