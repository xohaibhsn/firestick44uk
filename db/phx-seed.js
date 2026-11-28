/**
 * PHX-003 clean seeds for an empty DB.
 *
 * Justification for .js (not .sql):
 *   site_content defaults live in TypeScript (lib/siteContentSeed.ts +
 *   lib/siteContentDefaults.ts) and interpolate BRAND_NAME from env. JS can
 *   transpile/load those modules once; a static SQL dump would go stale.
 *
 * Semantics: INSERT IGNORE / existence checks — never overwrite existing keys.
 * ZERO rows for: products, orders, order_items, customers, customer_reviews,
 * coupons, chat_leads, contact_messages, admin_staff, admin_sessions,
 * media_assets, blog_posts.
 *
 * First admin: use existing ADMIN_PASSWORD_HASH env master login (no admin_staff row).
 */
"use strict";

const fs = require("fs");
const path = require("path");

/** Neutral FAQs — no phone / WhatsApp / Telegram / email / brand / domain. */
const NEUTRAL_FAQS = [
  [
    "How do I place an order?",
    "Browse our products, add items to your cart, fill in your delivery details, choose your payment method, and place the order. You will receive an Order ID instantly.",
    "Orders & Payment",
    1,
  ],
  [
    "What payment methods do you accept?",
    "We accept bank transfer and cash on delivery where available. Payment instructions are shown at checkout. Digital services activate after payment confirmation.",
    "Orders & Payment",
    2,
  ],
  [
    "How do I pay by bank transfer?",
    "At checkout, select Bank Transfer. Transfer the exact amount using the Order ID as your reference, then upload a screenshot of your receipt. We will verify and confirm your order shortly.",
    "Orders & Payment",
    3,
  ],
  [
    "Is cash on delivery available?",
    "Cash on delivery may be available for eligible physical products. Select this option at checkout when offered.",
    "Orders & Payment",
    4,
  ],
  [
    "Can I cancel my order?",
    "You can cancel your order before it has been dispatched. Please contact us using the details on our Contact page with your Order ID as soon as possible. Once dispatched, cancellations are not possible but you may be eligible for a return.",
    "Orders & Payment",
    5,
  ],
  [
    "How long does delivery take?",
    "Physical items are typically delivered within a few working days. Digital services activate after payment confirmation.",
    "Delivery & Shipping",
    1,
  ],
  [
    "Do you deliver across the whole UK?",
    "Yes, we deliver to mainland UK addresses. Remote locations may take an extra 1–2 days.",
    "Delivery & Shipping",
    2,
  ],
  [
    "How much does shipping cost?",
    "Shipping terms are shown at checkout for each product. Some digital products have no shipping fee.",
    "Delivery & Shipping",
    3,
  ],
  [
    "How do I track my order?",
    "Once your order is confirmed, use your Order ID on our Order Tracking page to check status.",
    "Delivery & Shipping",
    4,
  ],
  [
    "Do devices come pre-configured?",
    "Where stated on the product page, devices are prepared before dispatch. Follow the setup steps included with your order.",
    "Products & Setup",
    1,
  ],
  [
    "What is a subscription plan?",
    "Subscription plans give access to the service described on the product page. One connection is included per subscription unless otherwise stated.",
    "Products & Setup",
    2,
  ],
  [
    "Which devices are compatible?",
    "Compatibility depends on the product. Check the product page for supported devices and platforms.",
    "Products & Setup",
    3,
  ],
  [
    "What if my device stops working?",
    "Try basic troubleshooting first (restart, network change). If you still need help, contact us using the details on our Contact page.",
    "Products & Setup",
    4,
  ],
  [
    "What is your refund policy?",
    "Refund and return terms are described on our Refund Policy page. Eligibility depends on the product type and timing.",
    "Returns & Refunds",
    1,
  ],
  [
    "How do I return an item?",
    "Contact us using the details on our Contact page with your Order ID and reason for return. We will guide you through the process.",
    "Returns & Refunds",
    2,
  ],
  [
    "What if I received a faulty item?",
    "Please contact us using the details on our Contact page with photos of the fault. We will arrange a replacement or refund where eligible.",
    "Returns & Refunds",
    3,
  ],
  [
    "Do you offer free trials?",
    "Free trials are not offered. See our Refund Policy for money-back terms that may apply to eligible plans.",
    "Policies",
    1,
  ],
  [
    "How long to activate?",
    "Digital services typically activate within one hour of payment confirmation.",
    "Delivery & Shipping",
    5,
  ],
];

const INSIGHTS_SETTINGS = [
  ["enabled", "0"],
  ["kill_switch", "0"],
  ["recording_enabled", "0"],
  ["geo_city_enabled", "0"],
  ["detail_retention_days", "90"],
  ["summary_retention_days", "365"],
  ["ip_full_retention_days", "30"],
  ["cleanup_batch_size", "500"],
  ["cleanup_min_interval_sec", "300"],
  ["ingest_max_body_bytes", "16384"],
  ["exclude_bots_from_kpis", "1"],
];

function loadSiteContentSeeds() {
  const ts = require("typescript");
  const tmpDir = path.join(require("os").tmpdir(), "phx-seed-" + process.pid);
  fs.mkdirSync(tmpDir, { recursive: true });

  for (const name of ["siteContentDefaults", "siteContentSeed", "siteConfig"]) {
    const srcPath = path.join(__dirname, "..", "lib", `${name}.ts`);
    if (!fs.existsSync(srcPath)) continue;
    const src = fs.readFileSync(srcPath, "utf8");
    let { outputText } = ts.transpileModule(src, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
    });
    outputText = outputText
      .replace(/require\("\.\/([^"]+)"\)/g, 'require("./$1.js")')
      .replace(/require\("@\/lib\/([^"]+)"\)/g, 'require("./$1.js")');
    fs.writeFileSync(path.join(tmpDir, `${name}.js`), outputText);
  }

  const seedPath = path.join(tmpDir, "siteContentSeed.js");
  delete require.cache[require.resolve(seedPath)];
  return require(seedPath);
}

function getSeedPlan() {
  const seeds = loadSiteContentSeeds();
  const SITE_CONTENT_DEFAULTS = seeds.SITE_CONTENT_DEFAULTS || seeds.CORE_SITE_CONTENT_DEFAULTS || [];
  const SECTION_DEFAULTS = seeds.SECTION_DEFAULTS || [];
  return {
    site_content: SITE_CONTENT_DEFAULTS.length + SECTION_DEFAULTS.length,
    faqs: NEUTRAL_FAQS.length,
    insights_settings: INSIGHTS_SETTINGS.length,
    insights_cleanup_lease: 1,
  };
}

/**
 * Apply seeds on an open mysql2 connection. Fully idempotent.
 * @returns {{ inserted: Object, skipped: Object }}
 */
async function applySeeds(conn) {
  const seeds = loadSiteContentSeeds();
  const SITE_CONTENT_DEFAULTS = seeds.SITE_CONTENT_DEFAULTS || seeds.CORE_SITE_CONTENT_DEFAULTS || [];
  const SECTION_DEFAULTS = seeds.SECTION_DEFAULTS || [];

  const inserted = {
    site_content: 0,
    faqs: 0,
    insights_settings: 0,
    insights_cleanup_lease: 0,
  };
  const skipped = {
    site_content: 0,
    faqs: 0,
    insights_settings: 0,
    insights_cleanup_lease: 0,
  };

  for (const [key, val, type, page, label] of SITE_CONTENT_DEFAULTS) {
    const [r] = await conn.query(
      "INSERT IGNORE INTO site_content (content_key, content_value, content_type, page_name, label) VALUES (?,?,?,?,?)",
      [key, val, type, page, label]
    );
    if (r.affectedRows > 0) inserted.site_content++;
    else skipped.site_content++;
  }
  for (const [key, val, type, page, label, order, vis] of SECTION_DEFAULTS) {
    const [r] = await conn.query(
      "INSERT IGNORE INTO site_content (content_key,content_value,content_type,page_name,label,section_order,is_visible) VALUES (?,?,?,?,?,?,?)",
      [key, val, type, page, label, order, vis]
    );
    if (r.affectedRows > 0) inserted.site_content++;
    else skipped.site_content++;
  }

  for (const [q, a, cat, ord] of NEUTRAL_FAQS) {
    const [existing] = await conn.query("SELECT id FROM faqs WHERE question=? LIMIT 1", [q]);
    if (existing.length) {
      skipped.faqs++;
      continue;
    }
    await conn.query("INSERT INTO faqs (question,answer,category,sort_order) VALUES (?,?,?,?)", [
      q,
      a,
      cat,
      ord,
    ]);
    inserted.faqs++;
  }

  for (const [k, v] of INSIGHTS_SETTINGS) {
    const [r] = await conn.query(
      "INSERT IGNORE INTO insights_settings (setting_key, setting_value) VALUES (?,?)",
      [k, v]
    );
    if (r.affectedRows > 0) inserted.insights_settings++;
    else skipped.insights_settings++;
  }

  {
    const [r] = await conn.query(
      "INSERT IGNORE INTO insights_cleanup_lease (lease_name) VALUES ('insights_retention')"
    );
    if (r.affectedRows > 0) inserted.insights_cleanup_lease++;
    else skipped.insights_cleanup_lease++;
  }

  return { inserted, skipped };
}

/** Emit seed SQL for --print-sql (uses resolved brand values). */
function emitSeedSql() {
  const seeds = loadSiteContentSeeds();
  const SITE_CONTENT_DEFAULTS = seeds.SITE_CONTENT_DEFAULTS || seeds.CORE_SITE_CONTENT_DEFAULTS || [];
  const SECTION_DEFAULTS = seeds.SECTION_DEFAULTS || [];
  const lines = ["-- PHX-003 seeds (INSERT IGNORE / existence-safe)", "SET NAMES utf8mb4;"];

  function esc(s) {
    return String(s ?? "")
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "''");
  }

  for (const [key, val, type, page, label] of SITE_CONTENT_DEFAULTS) {
    lines.push(
      `INSERT IGNORE INTO site_content (content_key, content_value, content_type, page_name, label) VALUES ('${esc(key)}','${esc(val)}','${esc(type)}','${esc(page)}','${esc(label)}');`
    );
  }
  for (const [key, val, type, page, label, order, vis] of SECTION_DEFAULTS) {
    lines.push(
      `INSERT IGNORE INTO site_content (content_key,content_value,content_type,page_name,label,section_order,is_visible) VALUES ('${esc(key)}','${esc(val)}','${esc(type)}','${esc(page)}','${esc(label)}',${Number(order)},${Number(vis)});`
    );
  }
  for (const [q, a, cat, ord] of NEUTRAL_FAQS) {
    lines.push(
      `INSERT INTO faqs (question,answer,category,sort_order) SELECT '${esc(q)}','${esc(a)}','${esc(cat)}',${Number(ord)} FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM faqs WHERE question='${esc(q)}' LIMIT 1);`
    );
  }
  for (const [k, v] of INSIGHTS_SETTINGS) {
    lines.push(
      `INSERT IGNORE INTO insights_settings (setting_key, setting_value) VALUES ('${esc(k)}','${esc(v)}');`
    );
  }
  lines.push(
    "INSERT IGNORE INTO insights_cleanup_lease (lease_name) VALUES ('insights_retention');"
  );
  return lines.join("\n");
}

module.exports = {
  NEUTRAL_FAQS,
  INSIGHTS_SETTINGS,
  FORBIDDEN_SEED_TABLES: [
    "products",
    "orders",
    "order_items",
    "customers",
    "customer_reviews",
    "coupons",
    "chat_leads",
    "contact_messages",
    "admin_staff",
    "admin_sessions",
    "media_assets",
    "blog_posts",
  ],
  loadSiteContentSeeds,
  getSeedPlan,
  applySeeds,
  emitSeedSql,
};
