import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  evaluateMetaDescription,
  evaluateMetaTitle,
  formatGoogleBreadcrumb,
  formatGoogleDescriptionPreview,
  formatGoogleTitlePreview,
  hasRedundantBrandSuffix,
  stripBrandSuffix,
} from "../lib/seo-preview.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("stripBrandSuffix removes single or doubled IslaSource brand suffixes", () => {
  assert.equal(
    stripBrandSuffix("Bantayan Danggit Buwad | IslaSource Seafoods"),
    "Bantayan Danggit Buwad",
  );
  assert.equal(
    stripBrandSuffix(
      "Bantayan Danggit Buwad | IslaSource Seafoods | IslaSource Seafoods",
    ),
    "Bantayan Danggit Buwad",
  );
  assert.equal(
    stripBrandSuffix("Fresh Alimasag - IslaSource"),
    "Fresh Alimasag",
  );
  assert.equal(hasRedundantBrandSuffix("Danggit | IslaSource Seafoods"), true);
  assert.equal(hasRedundantBrandSuffix("Bantayan Danggit Buwad Supplier Cebu"), false);
});

test("formatGoogleTitlePreview appends brand suffix once and flags long titles", () => {
  const shortTitle = formatGoogleTitlePreview(
    "Bantayan Danggit Buwad | IslaSource Seafoods",
    "Danggit",
  );
  assert.equal(shortTitle.full, "Bantayan Danggit Buwad | IslaSource Seafoods");
  assert.equal(shortTitle.truncated, false);

  const longTitle = formatGoogleTitlePreview(
    "Fresh Bantayan Island Alimasag Lambay Blue Swimmer Crabs Delivered to Cebu City",
    "Alimasag",
  );
  assert.equal(longTitle.truncated, true);
  assert.equal(longTitle.display.endsWith("…"), true);
});

test("formatGoogleBreadcrumb uses canonical override when provided or storefront slug path", () => {
  assert.equal(
    formatGoogleBreadcrumb("danggit-buwad"),
    "islasource.shop › seafood › danggit-buwad",
  );
  assert.equal(
    formatGoogleBreadcrumb(
      "danggit-buwad",
      "https://islasource.com/seafood/danggit-buwad",
    ),
    "islasource.com › seafood › danggit-buwad",
  );
});

test("evaluateMetaTitle and evaluateMetaDescription classify empty, short, ideal, and long", () => {
  assert.equal(evaluateMetaTitle("").tone, "empty");
  assert.equal(evaluateMetaTitle("Dried Pusit").tone, "short");
  assert.equal(
    evaluateMetaTitle("Bantayan Danggit Buwad Supplier Cebu (Sun-Dried)").tone,
    "good",
  );
  assert.equal(
    evaluateMetaTitle(
      "Bantayan Danggit Buwad Wholesale and Retail Supplier Delivered Direct to Cebu",
    ).tone,
    "long",
  );

  assert.equal(evaluateMetaDescription("").tone, "empty");
  assert.equal(evaluateMetaDescription("Fresh Bantayan shells.").tone, "short");
  assert.equal(
    evaluateMetaDescription(
      "Sun-dried Bantayan danggit buwad sourced direct from island producers for Cebu homes & resellers. Request a free quote; ships via trucking or bus (5 kg+).",
    ).tone,
    "good",
  );
  assert.equal(
    evaluateMetaDescription("A".repeat(160)).tone,
    "long",
  );
});

test("formatGoogleDescriptionPreview truncates overly long snippets cleanly", () => {
  const preview = formatGoogleDescriptionPreview("Bantayan ".repeat(30));
  assert.equal(preview.truncated, true);
  assert.equal(preview.display.endsWith("…"), true);
});

test("Cloudflare Workers config and GitHub Actions deploy workflow are wired for admin.islasource.shop", () => {
  const cfConfig = fs.readFileSync(
    path.join(__dirname, "../cloudflare.config.ts"),
    "utf8",
  );
  assert.equal(cfConfig.includes('name: "islasource-admin"'), true);
  assert.equal(cfConfig.includes('"admin.islasource.shop"'), true);
  assert.equal(cfConfig.includes("traces: { enabled: true }"), true);
  assert.equal(
    fs.existsSync(
      path.join(__dirname, "../.github/workflows/deploy-cloudflare.yml"),
    ),
    true,
  );
});
