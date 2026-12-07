export const SEO_BRAND_NAME = "IslaSource Seafoods";
export const SEO_BRAND_SUFFIX = ` | ${SEO_BRAND_NAME}`;
export const SEO_TITLE_MAX_IDEAL = 60;
export const SEO_TITLE_MIN_IDEAL = 30;
export const SEO_DESCRIPTION_MIN_IDEAL = 110;
export const SEO_DESCRIPTION_MAX_IDEAL = 155;
export const SERP_TITLE_DISPLAY_LIMIT = 65;
export const SERP_DESCRIPTION_DISPLAY_LIMIT = 158;

export type SeoLengthTone = "empty" | "short" | "good" | "long";

export type SeoMeter = {
  length: number;
  minIdeal: number;
  maxIdeal: number;
  maxField: number;
  percent: number;
  tone: SeoLengthTone;
  label: string;
};

const TRAILING_BRAND_PATTERN =
  /(?:\s*(?:\||-|–|—|·)\s*IslaSource(?:\s+Seafoods)?)+$/i;

export function hasRedundantBrandSuffix(rawTitle: string): boolean {
  const trimmed = rawTitle.trim();
  if (!trimmed) return false;
  const stripped = trimmed.replace(TRAILING_BRAND_PATTERN, "").trim();
  return Boolean(stripped) && stripped !== trimmed;
}

export function stripBrandSuffix(rawTitle: string): string {
  const trimmed = rawTitle.trim();
  if (!trimmed) return "";
  const stripped = trimmed.replace(TRAILING_BRAND_PATTERN, "").trim();
  return stripped || trimmed;
}

export function truncateSerpText(text: string, limit: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= limit) return normalized;
  const sliced = normalized.slice(0, Math.max(1, limit - 1)).trimEnd();
  return `${sliced}…`;
}

export function formatGoogleBreadcrumb(
  slug: string,
  canonicalUrl?: string,
  siteOrigin = "https://islasource.shop",
): string {
  const rawCanonical = (canonicalUrl || "").trim();
  if (rawCanonical) {
    try {
      const parsed = new URL(rawCanonical);
      const segments = parsed.pathname.split("/").filter(Boolean);
      return segments.length
        ? `${parsed.host} › ${segments.join(" › ")}`
        : parsed.host;
    } catch {
      return rawCanonical;
    }
  }

  let host = "islasource.shop";
  try {
    host = new URL(siteOrigin).host || host;
  } catch {
    host = "islasource.ph";
  }
  const cleanSlug = slug.trim() || "your-product";
  return `${host} › seafood › ${cleanSlug}`;
}

export function formatGoogleTitlePreview(
  metaTitle: string,
  fallbackName: string,
): { full: string; display: string; truncated: boolean } {
  const base = stripBrandSuffix(metaTitle || fallbackName);
  const full = base ? `${base}${SEO_BRAND_SUFFIX}` : `Your product title${SEO_BRAND_SUFFIX}`;
  const display = truncateSerpText(full, SERP_TITLE_DISPLAY_LIMIT);
  return {
    full,
    display,
    truncated: full.length > SERP_TITLE_DISPLAY_LIMIT,
  };
}

export function formatGoogleDescriptionPreview(
  metaDescription: string,
): { full: string; display: string; truncated: boolean } {
  const full =
    metaDescription.replace(/\s+/g, " ").trim() ||
    "Your search description will appear here.";
  const display = truncateSerpText(full, SERP_DESCRIPTION_DISPLAY_LIMIT);
  return {
    full,
    display,
    truncated:
      metaDescription.trim().length > 0 &&
      full.length > SERP_DESCRIPTION_DISPLAY_LIMIT,
  };
}

export function evaluateSeoLength(
  value: string,
  minIdeal: number,
  maxIdeal: number,
  maxField: number,
): SeoMeter {
  const length = value.trim().length;
  const percent = Math.min(100, Math.round((length / maxField) * 100));

  if (length === 0) {
    return {
      length,
      minIdeal,
      maxIdeal,
      maxField,
      percent: 0,
      tone: "empty",
      label: `Empty · aim for ${minIdeal}–${maxIdeal} chars`,
    };
  }
  if (length < minIdeal) {
    return {
      length,
      minIdeal,
      maxIdeal,
      maxField,
      percent,
      tone: "short",
      label: `Short (${length}/${maxIdeal}) · add local Cebu/Bantayan terms`,
    };
  }
  if (length <= maxIdeal) {
    return {
      length,
      minIdeal,
      maxIdeal,
      maxField,
      percent,
      tone: "good",
      label: `Ideal length (${length}/${maxIdeal})`,
    };
  }
  return {
    length,
    minIdeal,
    maxIdeal,
    maxField,
    percent,
    tone: "long",
    label: `May truncate in Google (${length}/${maxIdeal})`,
  };
}

export function evaluateMetaTitle(metaTitle: string): SeoMeter {
  return evaluateSeoLength(
    stripBrandSuffix(metaTitle),
    SEO_TITLE_MIN_IDEAL,
    SEO_TITLE_MAX_IDEAL,
    70,
  );
}

export function evaluateMetaDescription(metaDescription: string): SeoMeter {
  return evaluateSeoLength(
    metaDescription,
    SEO_DESCRIPTION_MIN_IDEAL,
    SEO_DESCRIPTION_MAX_IDEAL,
    160,
  );
}
