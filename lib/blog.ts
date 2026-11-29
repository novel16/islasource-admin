import { apiEndpoints, type createApiClient } from "./api.ts";
import { MAX_GALLERY_IMAGES, type ProductGalleryImage } from "./products.ts";

export const blogCategories = [
  "Fresh Catch",
  "Boat Visit",
  "Fisherfolk Story",
  "Island Update",
] as const;

export const blogStatuses = ["Draft", "Published"] as const;

export type BlogCategory = (typeof blogCategories)[number];
export type BlogStatus = (typeof blogStatuses)[number];

export type BlogPostDraft = {
  title: string;
  slug: string;
  category: BlogCategory;
  status: BlogStatus;
  published_at: string | null;
  excerpt: string;
  body: string;
  cover_image: string;
  cover_image_alt: string;
  gallery_images: ProductGalleryImage[];
};

export type ApiBlogPost = BlogPostDraft & {
  id: number;
  raw_excerpt?: string;
  author_name: string;
  created_at: string;
  updated_at: string;
};

export type BlogPostPage = {
  data: ApiBlogPost[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
};

export type BlogPostFilters = {
  search?: string;
  category?: string;
  status?: string;
  page?: number;
  per_page?: number;
};

export const blankBlogPost: BlogPostDraft = {
  title: "",
  slug: "",
  category: "Fresh Catch",
  status: "Draft",
  published_at: null,
  excerpt: "",
  body: "",
  cover_image: "/images/crab.jpg",
  cover_image_alt: "",
  gallery_images: [],
};

export function blogListPath(filters: BlogPostFilters = {}): string {
  const query = new URLSearchParams({
    page: String(filters.page ?? 1),
    per_page: String(filters.per_page ?? 15),
  });
  if (filters.search?.trim()) query.set("search", filters.search.trim());
  if (filters.category && filters.category !== "All")
    query.set("category", filters.category);
  if (filters.status && filters.status !== "All")
    query.set("status", filters.status);
  return `${apiEndpoints.blogPosts}?${query}`;
}

export function blogPostPayload(
  input: Omit<BlogPostDraft, "gallery_images"> & {
    gallery_images?: ProductGalleryImage[];
  },
): BlogPostDraft {
  const cleanDate = input.published_at?.trim() || null;
  return {
    title: input.title.trim(),
    slug: input.slug.trim().toLowerCase(),
    category: input.category,
    status: input.status,
    published_at: cleanDate,
    excerpt: input.excerpt.trim(),
    body: input.body.trim(),
    cover_image: input.cover_image.trim(),
    cover_image_alt: input.cover_image_alt.trim(),
    gallery_images: (input.gallery_images ?? [])
      .filter((entry) => Boolean(entry?.image?.trim()))
      .slice(0, MAX_GALLERY_IMAGES)
      .map((entry) => ({
        image: entry.image.trim(),
        image_alt: (entry.image_alt ?? "").trim(),
      })),
  };
}

type Request = ReturnType<typeof createApiClient>["request"];

export function createBlogClient(request: Request) {
  return {
    list: (filters: BlogPostFilters = {}, signal?: AbortSignal) =>
      request<BlogPostPage>(blogListPath(filters), { signal }),
    async show(id: number | string, signal?: AbortSignal): Promise<ApiBlogPost> {
      const result = await request<{ data: ApiBlogPost }>(
        apiEndpoints.blogPost(id),
        { signal },
      );
      return result.data;
    },
    async save(draft: BlogPostDraft, id?: number): Promise<ApiBlogPost> {
      const result = await request<{ data: ApiBlogPost }>(
        id ? apiEndpoints.blogPost(id) : apiEndpoints.blogPosts,
        {
          method: id ? "PATCH" : "POST",
          body: JSON.stringify(blogPostPayload(draft)),
        },
      );
      return result.data;
    },
    remove: (id: number) =>
      request<void>(apiEndpoints.blogPost(id), { method: "DELETE" }),
  };
}
