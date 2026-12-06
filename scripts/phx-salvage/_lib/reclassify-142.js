/**
 * PHX-017 canonical reclassification of the 142 formerly-listed KNOWN_GAPS.
 * status: PROMOTED | REBASED | SKIP_HISTORY | SKIP_BRAND | SKIP_SUPERSEDED | KNOWN_GAP
 */
"use strict";

/** @type {Array<{suite:string, assert:string, status:string, reason:string, evidence:string, phx?:string}>} */
const ROWS = [
  // ab7b — was dual-listed in SKIP_HISTORY + KNOWN_GAPS (silent)
  { suite: "ab7b-r3-grounded-research-route", assert: "I_repo_refs_only_r3", status: "SKIP_HISTORY", reason: "repo-ref inventory vs archived phase path", evidence: "phx-salv-ab7b-r3-grounded-research-route-tests.js" },

  // ads-conv-70 — 10 promoted, 5 rebased
  { suite: "ads-conv-70", assert: "purchase_ads_only_fires_conversion", status: "PROMOTED", reason: "passes on current adsConversions", evidence: "lib/adsConversions.ts" },
  { suite: "ads-conv-70", assert: "purchase_value_currency_txn", status: "PROMOTED", reason: "passes on current adsConversions", evidence: "lib/adsConversions.ts" },
  { suite: "ads-conv-70", assert: "ga_purchase_only_with_analytics", status: "PROMOTED", reason: "passes on current adsConversions", evidence: "lib/adsConversions.ts" },
  { suite: "ads-conv-70", assert: "ga_purchase_payload_shape", status: "PROMOTED", reason: "passes on current adsConversions", evidence: "lib/adsConversions.ts" },
  { suite: "ads-conv-70", assert: "empty_label_no_ads_conversion", status: "PROMOTED", reason: "passes on current adsConversions", evidence: "lib/adsConversions.ts" },
  { suite: "ads-conv-70", assert: "once_per_order_guard", status: "PROMOTED", reason: "passes on current adsConversions", evidence: "lib/adsConversions.ts" },
  { suite: "ads-conv-70", assert: "ga4_first_without_label_sets_ga4_guard_only", status: "PROMOTED", reason: "passes on current adsConversions", evidence: "lib/adsConversions.ts" },
  { suite: "ads-conv-70", assert: "ads_fires_once_when_label_arrives_later", status: "PROMOTED", reason: "passes on current adsConversions", evidence: "lib/adsConversions.ts" },
  { suite: "ads-conv-70", assert: "no_double_fire_after_both_channels", status: "PROMOTED", reason: "passes on current adsConversions", evidence: "lib/adsConversions.ts" },
  { suite: "ads-conv-70", assert: "wa_generate_lead", status: "PROMOTED", reason: "passes on current adsConversions", evidence: "lib/adsConversions.ts" },
  { suite: "ads-conv-70", assert: "purchase_send_to_format", status: "REBASED", reason: "send_to uses env GOOGLE_ADS_ID; test sets NEXT_PUBLIC_GOOGLE_ADS_ID=AW-TEST000000", evidence: "lib/adsConversions.ts:206" },
  { suite: "ads-conv-70", assert: "wa_ads_conversion_beacon", status: "REBASED", reason: "beacon send_to uses env GOOGLE_ADS_ID", evidence: "lib/adsConversions.ts:245" },
  { suite: "ads-conv-70", assert: "sidhu_tracking_group_helper", status: "REBASED", reason: "placeholder is AW-XXXXXXXXXX/ not AW-TEST000000/", evidence: "app/sidhu/page.tsx:9536" },
  { suite: "ads-conv-70", assert: "ids_unchanged", status: "REBASED", reason: "IDs moved to siteConfig env (PHX-002); assert env-backed exports", evidence: "lib/siteConfig.ts:39" },
  { suite: "ads-conv-70", assert: "layout_keeps_verification_meta", status: "REBASED", reason: "verification meta is env-gated GOOGLE_SITE_VERIFICATION ?", evidence: "app/layout.tsx:211" },

  // cart-visibility
  { suite: "cart-visibility-47", assert: "main_navbar_blob_readable", status: "SKIP_HISTORY", reason: "history-show of dead F4UK SHA for Navbar blob", evidence: "phx-salv-cart-visibility-47-tests.js" },

  // city-cleanup — all 3 rebased per task D2
  { suite: "city-cleanup-64", assert: "optout_key_constant", status: "REBASED", reason: "assert INSIGHTS_OPTOUT_KEY === STORAGE_PREFIX + insights_optout_v1", evidence: "lib/insightsClient.ts:111" },
  { suite: "city-cleanup-64", assert: "optout_set_only_after_authenticated_session", status: "REBASED", reason: "sidhu sets INSIGHTS_OPTOUT_KEY inside authenticated branch", evidence: "app/sidhu/page.tsx:1186" },
  { suite: "city-cleanup-64", assert: "optout_not_set_on_unauthenticated", status: "REBASED", reason: "unauthenticated branch must not set INSIGHTS_OPTOUT_KEY", evidence: "app/sidhu/page.tsx:1186" },

  // cod-restore
  { suite: "cod-restore-54", assert: "original_default_is_bank", status: "SKIP_HISTORY", reason: "compares against dead F4UK paymentMethod baseline", evidence: "phx-salv-cod-restore-54-tests.js" },
  { suite: "cod-restore-54", assert: "original_bank_details_only_when_bank", status: "SKIP_HISTORY", reason: "compares against dead F4UK paymentMethod baseline", evidence: "phx-salv-cod-restore-54-tests.js" },

  // insights-live
  { suite: "insights-live-63", assert: "storage_key_unchanged", status: "SKIP_HISTORY", reason: "byte/key identity vs dead SHA", evidence: "phx-salv-insights-live-63-tests.js" },
  { suite: "insights-live-63", assert: "git_inventory", status: "SKIP_HISTORY", reason: "git inventory of archived commit range", evidence: "phx-salv-insights-live-63-tests.js" },

  // insights-slim
  { suite: "insights-slim-67", assert: "rbac_permissions_file_unchanged", status: "SKIP_HISTORY", reason: "file identity vs dead SHA", evidence: "phx-salv-insights-slim-67-tests.js" },
  { suite: "insights-slim-67", assert: "seo_nav_layout_retention_ddl_unchanged", status: "SKIP_HISTORY", reason: "retention vs dead SHA / archived paths", evidence: "phx-salv-insights-slim-67-tests.js" },

  // multi-116 — retention runner needs backup module / mysql2 fixture history
  { suite: "multi-116", assert: "wrong_db_exit_3", status: "SKIP_HISTORY", reason: "offsite backup runner path archived; needs mysql2 fixture", evidence: "phx-salv-multi-116-tests.js" },
  { suite: "multi-116", assert: "retention_matched_15", status: "SKIP_HISTORY", reason: "retention script vs archived backup module", evidence: "phx-salv-multi-116-tests.js" },
  { suite: "multi-116", assert: "retention_keep_12", status: "SKIP_HISTORY", reason: "retention script vs archived backup module", evidence: "phx-salv-multi-116-tests.js" },
  { suite: "multi-116", assert: "retention_delete_3", status: "SKIP_HISTORY", reason: "retention script vs archived backup module", evidence: "phx-salv-multi-116-tests.js" },
  { suite: "multi-116", assert: "retention_deletes_oldest", status: "SKIP_HISTORY", reason: "retention script vs archived backup module", evidence: "phx-salv-multi-116-tests.js" },
  { suite: "multi-116", assert: "retention_enc_suffix_matched_15", status: "SKIP_HISTORY", reason: "retention script vs archived backup module", evidence: "phx-salv-multi-116-tests.js" },
  { suite: "multi-116", assert: "retention_enc_suffix_keep_12", status: "SKIP_HISTORY", reason: "retention script vs archived backup module", evidence: "phx-salv-multi-116-tests.js" },
  { suite: "multi-116", assert: "retention_enc_suffix_delete_3", status: "SKIP_HISTORY", reason: "retention script vs archived backup module", evidence: "phx-salv-multi-116-tests.js" },
  { suite: "multi-116", assert: "parse_stamp_with_enc", status: "SKIP_HISTORY", reason: "retention script vs archived backup module", evidence: "phx-salv-multi-116-tests.js" },

  // multi-125/126 identical vs dead SHA
  { suite: "multi-125", assert: "src_admin_orders_get_identical", status: "SKIP_HISTORY", reason: "src identical vs dead F4UK SHA", evidence: "phx-salv-multi-125-tests.js" },
  { suite: "multi-125", assert: "src_admin_orders_delete_identical", status: "SKIP_HISTORY", reason: "src identical vs dead F4UK SHA", evidence: "phx-salv-multi-125-tests.js" },
  { suite: "multi-125", assert: "src_site_content_post_identical", status: "SKIP_HISTORY", reason: "src identical vs dead F4UK SHA", evidence: "phx-salv-multi-125-tests.js" },
  { suite: "multi-125", assert: "src_site_content_put_identical", status: "SKIP_HISTORY", reason: "src identical vs dead F4UK SHA", evidence: "phx-salv-multi-125-tests.js" },
  { suite: "multi-125", assert: "src_blog_get_identical", status: "SKIP_HISTORY", reason: "src identical vs dead F4UK SHA", evidence: "phx-salv-multi-125-tests.js" },
  { suite: "multi-125", assert: "src_blog_post_identical", status: "SKIP_HISTORY", reason: "src identical vs dead F4UK SHA", evidence: "phx-salv-multi-125-tests.js" },
  { suite: "multi-125", assert: "src_blog_put_identical", status: "SKIP_HISTORY", reason: "src identical vs dead F4UK SHA", evidence: "phx-salv-multi-125-tests.js" },

  { suite: "multi-126", assert: "src_staff_get_identical", status: "SKIP_HISTORY", reason: "src identical vs dead F4UK SHA", evidence: "phx-salv-multi-126-tests.js" },
  { suite: "multi-126", assert: "src_staff_post_identical", status: "SKIP_HISTORY", reason: "src identical vs dead F4UK SHA", evidence: "phx-salv-multi-126-tests.js" },
  { suite: "multi-126", assert: "src_redirects_get_identical", status: "SKIP_HISTORY", reason: "src identical vs dead F4UK SHA", evidence: "phx-salv-multi-126-tests.js" },
  { suite: "multi-126", assert: "src_leads_non_delete_identical", status: "SKIP_HISTORY", reason: "src identical vs dead F4UK SHA", evidence: "phx-salv-multi-126-tests.js" },
  { suite: "multi-126", assert: "src_coupons_delete_identical", status: "SKIP_HISTORY", reason: "src identical vs dead F4UK SHA", evidence: "phx-salv-multi-126-tests.js" },

  { suite: "multi-128", assert: "phase_multi_127_still_passes", status: "SKIP_HISTORY", reason: "runs archived phase-multi-126/127 suite path", evidence: "phx-salv-multi-128-tests.js" },

  { suite: "multi-132", assert: "phase_tests_exist", status: "SKIP_HISTORY", reason: "phase_tests_exist / archived phase path", evidence: "phx-salv-multi-132-tests.js" },
  { suite: "multi-132", assert: "working_tree_approved_only", status: "SKIP_HISTORY", reason: "working_tree_approved_only vs dead baseline", evidence: "phx-salv-multi-132-tests.js" },
  { suite: "multi-133", assert: "phase_tests_exist", status: "SKIP_HISTORY", reason: "phase_tests_exist / archived phase path", evidence: "phx-salv-multi-133-tests.js" },
  { suite: "multi-133", assert: "working_tree_approved_only", status: "SKIP_HISTORY", reason: "working_tree_approved_only vs dead baseline", evidence: "phx-salv-multi-133-tests.js" },
  { suite: "multi-136", assert: "phase_tests_exist", status: "SKIP_HISTORY", reason: "phase_tests_exist / archived phase path", evidence: "phx-salv-multi-136-tests.js" },
  { suite: "multi-136", assert: "working_tree_approved_only", status: "SKIP_HISTORY", reason: "working_tree_approved_only vs dead baseline", evidence: "phx-salv-multi-136-tests.js" },

  // multi-137
  { suite: "multi-137", assert: "coupon_validate_slice_extracted", status: "SKIP_HISTORY", reason: "slice/diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_sidhu_saveFaqOrder_found", status: "SKIP_HISTORY", reason: "diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_sidhu_saveFaqOrder_changed", status: "SKIP_HISTORY", reason: "diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_sidhu_diff_hunks_inside_saveFaqOrder", status: "SKIP_HISTORY", reason: "diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_reviews_diff_limited", status: "SKIP_HISTORY", reason: "diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_reviews_function_headers_unchanged_except_patchAction", status: "SKIP_HISTORY", reason: "diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_zero_diff_lib_faqBaseHash_ts", status: "SKIP_HISTORY", reason: "zero-diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_zero_diff_lib_couponValidation_ts", status: "SKIP_HISTORY", reason: "zero-diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_zero_diff_lib_orderPricing_ts", status: "SKIP_HISTORY", reason: "zero-diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_zero_diff_lib_customerReviews_ts", status: "SKIP_HISTORY", reason: "zero-diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_zero_diff_lib_customerReviewsHash_ts", status: "SKIP_HISTORY", reason: "zero-diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_zero_diff_lib_customerReviewsServer_ts", status: "SKIP_HISTORY", reason: "zero-diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_pages_api_diff_limited", status: "SKIP_HISTORY", reason: "diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },
  { suite: "multi-137", assert: "src_pages_api_expected_files_changed", status: "SKIP_HISTORY", reason: "diff vs dead SHA", evidence: "phx-salv-multi-137-tests.js" },

  // multi-140 SUPERSEDED by PHX-003
  { suite: "multi-140", assert: "preflight_hard_schema", status: "SKIP_SUPERSEDED", reason: "PHX-003 switched migrate to DATABASE()", evidence: "scripts/migrate-content-drafts.js", phx: "PHX-003" },
  { suite: "multi-140", assert: "verify_hard_schema", status: "SKIP_SUPERSEDED", reason: "PHX-003 switched migrate to DATABASE()", evidence: "scripts/migrate-content-drafts.js", phx: "PHX-003" },
  { suite: "multi-140", assert: "preflight_no_database_filter", status: "SKIP_SUPERSEDED", reason: "assert forbids DATABASE() which PHX-003 requires", evidence: "scripts/migrate-content-drafts.js", phx: "PHX-003" },
  { suite: "multi-140", assert: "verify_no_database_filter", status: "SKIP_SUPERSEDED", reason: "assert forbids DATABASE() which PHX-003 requires", evidence: "scripts/migrate-content-drafts.js", phx: "PHX-003" },
  { suite: "multi-140", assert: "exports_rollback_text", status: "SKIP_SUPERSEDED", reason: "rollback text tied to pre-PHX-003 schema probe", evidence: "scripts/migrate-content-drafts.js", phx: "PHX-003" },

  // multi-143
  { suite: "multi-143", assert: "saveContent_found", status: "SKIP_HISTORY", reason: "base/cur compare via dead SHA", evidence: "phx-salv-multi-143-tests.js" },
  { suite: "multi-143", assert: "page_diff_cms_plus_product_draft_wiring", status: "SKIP_HISTORY", reason: "page diff vs dead SHA", evidence: "phx-salv-multi-143-tests.js" },
  { suite: "multi-143", assert: "phase_multi_142_exit_0", status: "SKIP_HISTORY", reason: "runs archived phase suite", evidence: "phx-salv-multi-143-tests.js" },

  // multi-145 REBASED
  { suite: "multi-145", assert: "login_insert_cols_match_createAdminSession", status: "REBASED", reason: "current-file parity adminAuth.ts vs adminStaffPasswordTx.ts INSERT cols", evidence: "lib/adminAuth.ts:274" },

  // multi-146 — Berlin 17/7: 10 attrs/behavioural rebased to src-only; 7 history
  { suite: "multi-146", assert: "productsClient_diff_small", status: "SKIP_HISTORY", reason: "git numstat vs dead SHA", evidence: "phx-salv-multi-146-tests.js" },
  { suite: "multi-146", assert: "base_had_duplicate_pattern", status: "SKIP_HISTORY", reason: "requires base file from dead SHA", evidence: "phx-salv-multi-146-tests.js" },
  { suite: "multi-146", assert: "req_star_count_unchanged", status: "REBASED", reason: "assert current cart has exactly 2 req-star markers", evidence: "app/cart/page.tsx" },
  { suite: "multi-146", assert: "validateCheckoutContact_call_count", status: "REBASED", reason: "assert validateCheckoutContact present in current cart", evidence: "app/cart/page.tsx" },
  { suite: "multi-146", assert: 'attrs_key:"name",', status: "REBASED", reason: "checkout autocomplete attrs on current cart source", evidence: "app/cart/page.tsx" },
  { suite: "multi-146", assert: 'attrs_key:"email",', status: "REBASED", reason: "checkout autocomplete attrs on current cart source", evidence: "app/cart/page.tsx" },
  { suite: "multi-146", assert: 'attrs_key:"address",', status: "REBASED", reason: "checkout autocomplete attrs on current cart source", evidence: "app/cart/page.tsx" },
  { suite: "multi-146", assert: 'attrs_name="tel"', status: "REBASED", reason: "checkout autocomplete attrs on current cart source", evidence: "app/cart/page.tsx" },
  { suite: "multi-146", assert: 'attrs_autoComplete="tel-national"', status: "REBASED", reason: "checkout autocomplete attrs on current cart source", evidence: "app/cart/page.tsx" },
  { suite: "multi-146", assert: 'attrs_name="address-level2"', status: "REBASED", reason: "checkout autocomplete attrs on current cart source", evidence: "app/cart/page.tsx" },
  { suite: "multi-146", assert: 'attrs_autoComplete="address-level2"', status: "REBASED", reason: "checkout autocomplete attrs on current cart source", evidence: "app/cart/page.tsx" },
  { suite: "multi-146", assert: 'attrs_name="postal-code"', status: "REBASED", reason: "checkout autocomplete attrs on current cart source", evidence: "app/cart/page.tsx" },
  { suite: "multi-146", assert: 'attrs_autoComplete="postal-code"', status: "REBASED", reason: "checkout autocomplete attrs on current cart source", evidence: "app/cart/page.tsx" },
  { suite: "multi-146", assert: 'attrs_name="order-notes"', status: "REBASED", reason: "checkout autocomplete attrs on current cart source", evidence: "app/cart/page.tsx" },
  { suite: "multi-146", assert: "admin_fields_rest_unchanged", status: "SKIP_HISTORY", reason: "admin fields diff vs dead SHA", evidence: "phx-salv-multi-146-tests.js" },
  { suite: "multi-146", assert: "admin_fields_key_count_plus_one", status: "SKIP_HISTORY", reason: "admin fields count vs dead SHA", evidence: "phx-salv-multi-146-tests.js" },
  { suite: "multi-146", assert: "globals_css_untouched", status: "SKIP_HISTORY", reason: "globals.css identity vs dead SHA", evidence: "phx-salv-multi-146-tests.js" },

  // multi-147 — all 14 rebased to current-source (Berlin 14/0 behaviour)
  { suite: "multi-147", assert: "req_star_count_unchanged", status: "REBASED", reason: "current cart req-star count without base SHA", evidence: "app/cart/page.tsx" },
  { suite: "multi-147", assert: "validateCheckoutContact_call_count", status: "REBASED", reason: "validateCheckoutContact present without base SHA", evidence: "app/cart/page.tsx" },
  { suite: "multi-147", assert: "attr_unchanged_key_name_type_text_", status: "REBASED", reason: "src-only autocomplete attr check", evidence: "app/cart/page.tsx" },
  { suite: "multi-147", assert: "attr_unchanged_key_email_type_email", status: "REBASED", reason: "src-only autocomplete attr check", evidence: "app/cart/page.tsx" },
  { suite: "multi-147", assert: "attr_unchanged_key_address_type_tex", status: "REBASED", reason: "src-only autocomplete attr check", evidence: "app/cart/page.tsx" },
  { suite: "multi-147", assert: "attr_unchanged_name_tel_", status: "REBASED", reason: "src-only autocomplete attr check", evidence: "app/cart/page.tsx" },
  { suite: "multi-147", assert: "attr_unchanged_autoComplete_tel_nation", status: "REBASED", reason: "src-only autocomplete attr check", evidence: "app/cart/page.tsx" },
  { suite: "multi-147", assert: "attr_unchanged_name_address_level2_", status: "REBASED", reason: "src-only autocomplete attr check", evidence: "app/cart/page.tsx" },
  { suite: "multi-147", assert: "attr_unchanged_name_postal_code_", status: "REBASED", reason: "src-only autocomplete attr check", evidence: "app/cart/page.tsx" },
  { suite: "multi-147", assert: "attr_unchanged_name_order_notes_", status: "REBASED", reason: "src-only autocomplete attr check", evidence: "app/cart/page.tsx" },
  { suite: "multi-147", assert: "tucked_css_inside_mobile_block", status: "REBASED", reason: "normalize CRLF before sticky CSS region scan", evidence: "app/products/[slug]/ProductDetail.tsx" },
  { suite: "multi-147", assert: "transition_css_inside_mobile_block", status: "REBASED", reason: "normalize CRLF before sticky CSS region scan", evidence: "app/products/[slug]/ProductDetail.tsx" },
  { suite: "multi-147", assert: "prefers_reduced_motion_inside_mobile", status: "REBASED", reason: "normalize CRLF before sticky CSS region scan", evidence: "app/products/[slug]/ProductDetail.tsx" },
  { suite: "multi-147", assert: "no_display_none_for_sticky_on_mobile", status: "REBASED", reason: "normalize CRLF before sticky CSS region scan", evidence: "app/products/[slug]/ProductDetail.tsx" },

  // multi-148/149/150
  { suite: "multi-148", assert: "ticker_untouched_hash", status: "SKIP_HISTORY", reason: "sha256 vs dead SHA", evidence: "phx-salv-multi-148-tests.js" },
  { suite: "multi-148", assert: "blog_numstat_small", status: "SKIP_HISTORY", reason: "git numstat vs dead SHA", evidence: "phx-salv-multi-148-tests.js" },
  { suite: "multi-148", assert: "product_detail_only_tuck_region", status: "SKIP_HISTORY", reason: "diff region vs dead SHA", evidence: "phx-salv-multi-148-tests.js" },

  { suite: "multi-149", assert: "long_copy_matches_base_banner_text", status: "SKIP_HISTORY", reason: "base banner text via dead SHA", evidence: "phx-salv-multi-149-tests.js" },
  { suite: "multi-149", assert: "style_present", status: "SKIP_HISTORY", reason: "tied to base/media region history compare", evidence: "phx-salv-multi-149-tests.js" },
  { suite: "multi-149", assert: "outside_media_only_short_hide_rule", status: "SKIP_HISTORY", reason: "outside region identity vs dead SHA", evidence: "phx-salv-multi-149-tests.js" },
  { suite: "multi-149", assert: "dialog_hash_identical", status: "SKIP_HISTORY", reason: "dialog hash vs dead SHA", evidence: "phx-salv-multi-149-tests.js" },
  { suite: "multi-149", assert: "outside_approved_regions_identical", status: "SKIP_HISTORY", reason: "region identity vs dead SHA", evidence: "phx-salv-multi-149-tests.js" },
  { suite: "multi-149", assert: "suite_phase-ads-conv-70-tests", status: "SKIP_HISTORY", reason: "runs archived phase suite", evidence: "phx-salv-multi-149-tests.js" },
  { suite: "multi-149", assert: "suite_phase-insights-slim-67-tests", status: "SKIP_HISTORY", reason: "runs archived phase suite", evidence: "phx-salv-multi-149-tests.js" },
  { suite: "multi-149", assert: "suite_phase-insights-live-63-tests", status: "SKIP_HISTORY", reason: "runs archived phase suite", evidence: "phx-salv-multi-149-tests.js" },
  { suite: "multi-149", assert: "suite_phase-multi-133-tests", status: "SKIP_HISTORY", reason: "runs archived phase suite", evidence: "phx-salv-multi-149-tests.js" },
  { suite: "multi-149", assert: "suite_phase-multi-136-tests", status: "SKIP_HISTORY", reason: "runs archived phase suite", evidence: "phx-salv-multi-149-tests.js" },

  { suite: "multi-150", assert: "base_contentDrafts_readable", status: "SKIP_HISTORY", reason: "history-show dead SHA contentDrafts", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "validateDraftChangesEarly_extracted", status: "SKIP_HISTORY", reason: "extract/sha vs dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "validateDraftChangesEarly_sha256_identical", status: "SKIP_HISTORY", reason: "sha256 vs dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "validateDraftChanges_extracted", status: "SKIP_HISTORY", reason: "extract/sha vs dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "validateDraftChanges_sha256_identical", status: "SKIP_HISTORY", reason: "sha256 vs dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "parseDraftJson_extracted", status: "SKIP_HISTORY", reason: "extract/sha vs dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "parseDraftJson_sha256_identical", status: "SKIP_HISTORY", reason: "sha256 vs dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "loadKnownKeys_extracted", status: "SKIP_HISTORY", reason: "extract/sha vs dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "loadKnownKeys_sha256_identical", status: "SKIP_HISTORY", reason: "sha256 vs dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "saveProduct_found_cur_and_base", status: "SKIP_HISTORY", reason: "cur+base via dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "base_saveProduct_has_no_publish_draft", status: "SKIP_HISTORY", reason: "base saveProduct via dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "saveProduct_unchanged_minus_publish_draft_spread", status: "SKIP_HISTORY", reason: "diff vs dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "page_diff_additions_only", status: "SKIP_HISTORY", reason: "page diff vs dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "page_diff_small", status: "SKIP_HISTORY", reason: "page diff vs dead SHA", evidence: "phx-salv-multi-150-tests.js" },
  { suite: "multi-150", assert: "page_diff_contains_approved_wiring", status: "SKIP_HISTORY", reason: "page diff vs dead SHA", evidence: "phx-salv-multi-150-tests.js" },

  // seasonal / windup brand+history
  { suite: "seasonal-rebase-38", assert: "paymentMethod_file_byte_identical_f65f984", status: "SKIP_HISTORY", reason: "byte identical to dead SHA f65f984…", evidence: "phx-salv-seasonal-rebase-38-tests.js" },
  { suite: "seasonal-ux-72", assert: "seo_home_canonical_unchanged", status: "SKIP_BRAND", reason: "canonical origin is env-driven brand", evidence: "phx-salv-seasonal-ux-72-tests.js" },
  { suite: "seasonal-ux-72", assert: "seo_pdp_canonical_pattern_unchanged", status: "SKIP_BRAND", reason: "canonical origin is env-driven brand", evidence: "phx-salv-seasonal-ux-72-tests.js" },
  { suite: "windup-59", assert: "s1_subjects_unchanged", status: "SKIP_BRAND", reason: "email subjects are brand/env-driven", evidence: "phx-salv-windup-59-tests.js" },
  { suite: "windup-59", assert: "bank_digital_subjects", status: "SKIP_BRAND", reason: "email subjects are brand/env-driven", evidence: "phx-salv-windup-59-tests.js" },
  { suite: "windup-59", assert: "cod_digital_subjects_unchanged", status: "SKIP_BRAND", reason: "email subjects are brand/env-driven", evidence: "phx-salv-windup-59-tests.js" },
];

function summarize() {
  const counts = {};
  for (const r of ROWS) counts[r.status] = (counts[r.status] || 0) + 1;
  return { total: ROWS.length, counts };
}

function bySuite() {
  const m = new Map();
  for (const r of ROWS) {
    if (!m.has(r.suite)) m.set(r.suite, []);
    m.get(r.suite).push(r);
  }
  return m;
}

module.exports = { ROWS, summarize, bySuite };
