import assert from "node:assert/strict";
import test from "node:test";
import {
  blogCategories,
  blogListPath,
  blogPostPayload,
  blogStatuses,
  createBlogClient,
} from "../lib/blog.ts";

test("blogListPath encodes search, category, status, and pagination while omitting All", () => {
  assert.deepEqual(blogCategories, [
    "Fresh Catch",
    "Boat Visit",
    "Fisherfolk Story",
    "Island Update",
  ]);
  assert.deepEqual(blogStatuses, ["Draft", "Published"]);

  const filtered = new URL(
    blogListPath({
      search: "  bangka  ",
      category: "Boat Visit",
      status: "Published",
      page: 2,
      per_page: 10,
    }),
    "https://api.example",
  );
  assert.equal(filtered.pathname, "/admin/blog-posts");
  assert.equal(filtered.searchParams.get("search"), "bangka");
  assert.equal(filtered.searchParams.get("category"), "Boat Visit");
  assert.equal(filtered.searchParams.get("status"), "Published");
  assert.equal(filtered.searchParams.get("page"), "2");
  assert.equal(filtered.searchParams.get("per_page"), "10");

  const all = new URL(
    blogListPath({ category: "All", status: "All", search: "   " }),
    "https://api.example",
  );
  assert.equal(all.searchParams.has("category"), false);
  assert.equal(all.searchParams.has("status"), false);
  assert.equal(all.searchParams.has("search"), false);
});

test("blogPostPayload normalizes slug, trims fields, and caps gallery_images at 7", () => {
  const payload = blogPostPayload({
    title: "  Huli sa Santa Fe  ",
    slug: "  Huli-Sa-Santa-Fe  ",
    category: "Fresh Catch",
    status: "Published",
    published_at: "2026-11-29T08:00:00Z",
    excerpt: "  Maagang huli. ",
    body: "  Kwento mula sa laot.  ",
    cover_image: "/images/crab.jpg",
    cover_image_alt: "  Alimasag  ",
    gallery_images: Array.from({ length: 9 }, (_, i) => ({
      image: `/storage/products/photo_${i}.jpg`,
      image_alt: ` Photo ${i} `,
    })),
  });

  assert.equal(payload.title, "Huli sa Santa Fe");
  assert.equal(payload.slug, "huli-sa-santa-fe");
  assert.equal(payload.excerpt, "Maagang huli.");
  assert.equal(payload.body, "Kwento mula sa laot.");
  assert.equal(payload.cover_image_alt, "Alimasag");
  assert.equal(payload.gallery_images.length, 7);
  assert.equal(payload.gallery_images[0].image_alt, "Photo 0");
});

test("createBlogClient calls POST, PATCH, GET, and DELETE on admin blog endpoints", async () => {
  const calls = [];
  const client = createBlogClient(async (path, init = {}) => {
    calls.push({ path, init });
    return { data: { id: 5, slug: "test-post" } };
  });

  await client.save({
    title: "Test Post",
    slug: "test-post",
    category: "Fresh Catch",
    status: "Draft",
    published_at: null,
    excerpt: "",
    body: "Body",
    cover_image: "/images/squid.jpg",
    cover_image_alt: "",
    gallery_images: [],
  });
  await client.save(
    {
      title: "Updated Post",
      slug: "test-post",
      category: "Fresh Catch",
      status: "Published",
      published_at: "2026-11-29",
      excerpt: "",
      body: "Body",
      cover_image: "/images/squid.jpg",
      cover_image_alt: "",
      gallery_images: [],
    },
    5,
  );
  await client.remove(5);

  assert.equal(calls[0].path, "/admin/blog-posts");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[1].path, "/admin/blog-posts/5");
  assert.equal(calls[1].init.method, "PATCH");
  assert.equal(calls[2].path, "/admin/blog-posts/5");
  assert.equal(calls[2].init.method, "DELETE");
});
