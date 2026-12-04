import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  MAX_HERO_SLIDES,
  createSettingsClient,
  isAiAssistantEnabled,
  normalizeHeroSlides,
  normalizeManualPayments,
  qrAssetSrc,
  siteAssetSrc,
} from "../lib/settings.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("siteAssetSrc resolves built-in images and API storage uploads while rejecting untrusted URLs", () => {
  assert.equal(
    siteAssetSrc("/images/hero-seafood.jpg", "http://127.0.0.1:8000"),
    "/images/hero-seafood.jpg",
  );
  assert.equal(
    siteAssetSrc("/images/island.jpg", "http://127.0.0.1:8000"),
    "/images/island.jpg",
  );
  assert.equal(
    siteAssetSrc("/storage/products/hero_123.webp", "http://127.0.0.1:8000"),
    "http://127.0.0.1:8000/storage/products/hero_123.webp",
  );
  assert.equal(
    siteAssetSrc("https://evil.example/a.jpg", "http://127.0.0.1:8000"),
    "/images/hero-seafood.jpg",
  );
});

test("createSettingsClient calls GET, PUT, and POST reset endpoints", async () => {
  const calls = [];
  const client = createSettingsClient(async (url, init = {}) => {
    calls.push({ url, method: init.method ?? "GET", body: init.body });
    return { data: { business_name: "IslaSource Seafoods" } };
  });

  await client.get();
  await client.update({ business_name: "Updated" });
  await client.reset();

  assert.deepEqual(
    calls.map((c) => ({ url: c.url, method: c.method })),
    [
      { url: "/admin/settings", method: "GET" },
      { url: "/admin/settings", method: "PUT" },
      { url: "/admin/settings/reset", method: "POST" },
    ],
  );
});

test("workspace-provider no longer stores settings in browser localStorage", () => {
  const providerSource = fs.readFileSync(
    path.join(__dirname, "../components/workspace-provider.tsx"),
    "utf8",
  );
  assert.equal(providerSource.includes("islasource-admin-settings"), false);
  assert.equal(providerSource.includes("localStorage"), false);
});

test("isAiAssistantEnabled defaults to true and respects explicit false kill-switch", () => {
  assert.equal(isAiAssistantEnabled(undefined), true);
  assert.equal(isAiAssistantEnabled({}), true);
  assert.equal(isAiAssistantEnabled({ ai_assistant_enabled: true }), true);
  assert.equal(isAiAssistantEnabled({ ai_assistant_enabled: false }), false);
});

test("normalizeHeroSlides caps at 5 slides, falls back to legacy hero_image, and settings UI manages hero_slides", () => {
  assert.equal(MAX_HERO_SLIDES, 5);

  const fallback = normalizeHeroSlides({
    hero_image: "/storage/products/legacy_hero.jpg",
    hero_image_alt: "Legacy hero",
    hero_caption: "Bantayan Island",
    hero_slides: [],
  });
  assert.deepEqual(fallback, [
    {
      image: "/storage/products/legacy_hero.jpg",
      alt: "Legacy hero",
      caption: "Bantayan Island",
    },
  ]);

  const capped = normalizeHeroSlides({
    hero_image: "/images/hero-seafood.jpg",
    hero_image_alt: "Default",
    hero_caption: "",
    hero_slides: Array.from({ length: 7 }, (_, i) => ({
      image: "/images/crab.jpg",
      alt: `Slide ${i + 1}`,
      caption: `Cap ${i + 1}`,
    })),
  });
  assert.equal(capped.length, 5);

  const settingsSource = fs.readFileSync(
    path.join(__dirname, "../components/settings.tsx"),
    "utf8",
  );
  assert.equal(settingsSource.includes("hero_slides"), true);
  assert.equal(settingsSource.includes("Add banner slide"), true);
});

test("normalizeManualPayments and qrAssetSrc support GCash/Maya toggles and validate QR paths", () => {
  const defaults = normalizeManualPayments(undefined);
  assert.equal(defaults.gcash.enabled, true);
  assert.equal(defaults.maya.enabled, true);

  const customized = normalizeManualPayments({
    gcash: {
      enabled: true,
      account_name: "Juan",
      account_number: "0917 000 1111",
      qr_image: "/storage/products/gcash_qr.png",
      instructions: "Send exact total",
    },
    maya: {
      enabled: false,
      account_name: "Juan",
      account_number: "",
      qr_image: "",
      instructions: "",
    },
  });
  assert.equal(customized.gcash.enabled, true);
  assert.equal(customized.maya.enabled, false);
  assert.equal(
    qrAssetSrc("/storage/products/gcash_qr.png", "http://127.0.0.1:8000"),
    "http://127.0.0.1:8000/storage/products/gcash_qr.png",
  );
  assert.equal(qrAssetSrc("https://evil.example/qr.png", "http://127.0.0.1:8000"), "");
});
