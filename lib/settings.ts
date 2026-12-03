import { API_BASE_URL, apiEndpoints, type createApiClient } from "./api.ts";

export type TermsSection = {
  id: string;
  number: string;
  title: string;
  paragraphs: string[];
  bullets: string[];
};

export type HeroSlide = {
  image: string;
  alt: string;
  caption: string;
};

export const MAX_HERO_SLIDES = 5;

export type HomepageSettings = {
  advisory_enabled: boolean;
  advisory_text: string;
  hero_eyebrow: string;
  hero_headline: string;
  hero_subtext: string;
  hero_image: string;
  hero_image_alt: string;
  hero_caption: string;
  hero_slides?: HeroSlide[];
  story_heading: string;
  story_paragraphs: string[];
  story_image: string;
  story_image_alt: string;
};

export type AdminSiteSettings = {
  business_name: string;
  contact_email: string;
  contact_phone: string;
  business_address: string;
  island_min_kg: number;
  cebu_min_kg: number;
  default_markup_percent: string;
  default_handling_centavos: number;
  default_cebu_delivery_centavos: number;
  default_validity_hours: number;
  default_quotation_terms: string;
  ai_assistant_enabled: boolean;
  homepage: HomepageSettings;
  terms_sections: TermsSection[];
};

export function isAiAssistantEnabled(
  source?: { ai_assistant_enabled?: boolean | null } | null,
): boolean {
  return source?.ai_assistant_enabled !== false;
}

export function normalizeHeroSlides(
  homepage: Pick<
    HomepageSettings,
    "hero_image" | "hero_image_alt" | "hero_caption" | "hero_slides"
  >,
): HeroSlide[] {
  const incoming = Array.isArray(homepage.hero_slides)
    ? homepage.hero_slides
    : [];
  const valid: HeroSlide[] = [];

  for (const slide of incoming.slice(0, MAX_HERO_SLIDES)) {
    const image = (slide?.image ?? "").trim();
    if (!image) continue;
    valid.push({
      image,
      alt:
        (slide?.alt ?? "").trim() ||
        homepage.hero_image_alt ||
        "Fresh Bantayan Island seafood",
      caption: (slide?.caption ?? "").trim(),
    });
  }

  if (valid.length > 0) {
    return valid;
  }

  return [
    {
      image: homepage.hero_image || "/images/hero-seafood.jpg",
      alt: homepage.hero_image_alt || "Fresh whole fish displayed on a bed of ice",
      caption: homepage.hero_caption || "",
    },
  ];
}

export const builtInSiteImages = [
  { src: "/images/hero-seafood.jpg", label: "Fresh fish on ice (Default hero)" },
  { src: "/images/island.jpg", label: "Bantayan boardwalk (Default story)" },
  { src: "/images/squid.jpg", label: "Island squid" },
  { src: "/images/crab.jpg", label: "Blue swimmer crabs" },
  { src: "/images/scallops.jpg", label: "Island scallops" },
  { src: "/images/dried-fish.jpg", label: "Sun-dried buwad" },
] as const;

export function siteAssetSrc(
  path: string,
  apiUrl: string = API_BASE_URL,
): string {
  if (builtInSiteImages.some((item) => item.src === path)) return path;
  if (/^\/storage\/products\/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$/i.test(path)) {
    return new URL(path, new URL(apiUrl).origin).toString();
  }
  return "/images/hero-seafood.jpg";
}

type Request = ReturnType<typeof createApiClient>["request"];

export function createSettingsClient(request: Request) {
  return {
    async get(signal?: AbortSignal): Promise<AdminSiteSettings> {
      const result = await request<{ data: AdminSiteSettings }>(
        apiEndpoints.settings,
        { signal },
      );
      return result.data;
    },
    async update(payload: Partial<AdminSiteSettings>): Promise<AdminSiteSettings> {
      const result = await request<{ data: AdminSiteSettings }>(
        apiEndpoints.settings,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        },
      );
      return result.data;
    },
    async reset(): Promise<AdminSiteSettings> {
      const result = await request<{ data: AdminSiteSettings }>(
        apiEndpoints.settingsReset,
        { method: "POST" },
      );
      return result.data;
    },
  };
}
