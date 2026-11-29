"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent } from "react";
import { ApiError, apiEndpoints } from "@/lib/api";
import {
  blankBlogPost,
  blogCategories,
  blogListPath,
  blogPostPayload,
  blogStatuses,
  createBlogClient,
  type ApiBlogPost,
  type BlogCategory,
  type BlogPostDraft,
  type BlogPostPage,
  type BlogStatus,
} from "@/lib/blog";
import { shortDate } from "@/lib/data";
import {
  MAX_GALLERY_IMAGES,
  createProductsClient,
  productImages,
  slugFromName,
} from "@/lib/products";
import { useAuth } from "./auth-provider";
import { ProductImage, ProductImageUpload } from "./products/product-image";
import {
  BackLink,
  Badge,
  Button,
  ButtonLink,
  Card,
  DataTable,
  Dialog,
  EmptyState,
  Field,
  PageHeader,
  SearchFilter,
} from "./ui";
import { Icon } from "./ui/icon";
import { useApiResource } from "./use-api-resource";
import { useWorkspace } from "./workspace-provider";

function isoDateInput(iso: string | null): string {
  if (!iso) return "";
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(iso);
  if (match) return match[1];
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
}

export function BlogList() {
  const { request } = useAuth();
  const { notify } = useWorkspace();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [category, setCategory] = useState("All");
  const [status, setStatus] = useState("All");
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState<ApiBlogPost | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const { data, error, loading, retry } = useApiResource<BlogPostPage>(
    blogListPath({ search: debounced, category, status, page }),
  );
  const rows = data?.data ?? [];

  async function confirmDelete() {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    setActionError("");
    try {
      await createBlogClient(request).remove(deleting.id);
      setDeleting(null);
      notify("Blog post deleted.");
      retry();
    } catch (failure) {
      setActionError(
        failure instanceof ApiError
          ? failure.message
          : "We couldn’t delete this blog post.",
      );
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="ISLAND STORIES & BOAT VISITS"
        title="Blog"
        description="Share fresh catch photos, boat visits, and fisherfolk stories from Bantayan Island."
        actions={
          <ButtonLink href="/blog/new">
            <Icon name="plus" size={17} />
            New blog post
          </ButtonLink>
        }
      />
      <Card>
        <SearchFilter
          query={query}
          setQuery={(value) => {
            setQuery(value);
            setPage(1);
          }}
          status={category}
          setStatus={(value) => {
            setCategory(value);
            setPage(1);
          }}
          statuses={[...blogCategories]}
          placeholder="Search blog titles, categories, or slugs…"
        />
        <div className="product-list-options">
          <label>
            Publication status{" "}
            <select
              aria-label="Filter by publication status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="All">All statuses</option>
              {blogStatuses.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}
        {loading ? (
          <p className="loading-text">Loading blog posts…</p>
        ) : error ? (
          <div className="empty-state">
            <Icon name="edit" size={28} />
            <h3>Couldn’t load blog posts</h3>
            <p>{error.message}</p>
            <Button variant="secondary" onClick={retry}>
              Try again
            </Button>
          </div>
        ) : rows.length ? (
          <DataTable
            headers={["Post", "Category", "Status", "Published", "Actions"]}
          >
            {rows.map((post) => (
              <tr key={post.id}>
                <td>
                  <div className="product-cell">
                    <div className="product-thumb">
                      <ProductImage
                        path={post.cover_image}
                        alt={post.cover_image_alt || post.title}
                        width={52}
                        height={52}
                      />
                    </div>
                    <div>
                      <Link className="table-primary" href={`/blog/${post.id}`}>
                        {post.title}
                      </Link>
                      <small>/{post.slug}</small>
                    </div>
                  </div>
                </td>
                <td>{post.category}</td>
                <td>
                  <Badge>{post.status}</Badge>
                </td>
                <td>
                  {post.published_at
                    ? shortDate(post.published_at)
                    : "Unpublished draft"}
                </td>
                <td>
                  <div className="product-row-actions">
                    <ButtonLink variant="ghost" href={`/blog/${post.id}`}>
                      Edit
                    </ButtonLink>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setDeleting(post)}
                    >
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <EmptyState
            title="No blog posts yet"
            description="Post photos from your next Bantayan Island boat visit so customers can see the fresh catch firsthand."
          />
        )}
        <div className="table-footer">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Button
              variant="ghost"
              disabled={page <= 1}
              onClick={() => setPage((cur) => Math.max(1, cur - 1))}
            >
              Previous
            </Button>
            <span>
              Page {data?.meta.current_page ?? page} of{" "}
              {data?.meta.last_page ?? 1}
            </span>
            <Button
              variant="ghost"
              disabled={!data || page >= data.meta.last_page}
              onClick={() => setPage((cur) => cur + 1)}
            >
              Next
            </Button>
          </div>
          <span>Linked in Storefront Footer (/blog)</span>
        </div>
      </Card>
      {deleting && (
        <Dialog
          title="Delete blog post"
          onClose={() => !deleteBusy && setDeleting(null)}
        >
          <div className="dialog-body">
            <p>
              Permanently delete <strong>{deleting.title}</strong>? This removes
              it from `/blog` immediately.
            </p>
            <div className="dialog-actions">
              <Button
                type="button"
                variant="secondary"
                disabled={deleteBusy}
                onClick={() => setDeleting(null)}
              >
                Keep post
              </Button>
              <Button
                type="button"
                disabled={deleteBusy}
                onClick={() => void confirmDelete()}
              >
                {deleteBusy ? "Deleting…" : "Delete post"}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

export function BlogDetail({ id }: { id: string }) {
  const isNew = id === "new";
  const valid = /^[1-9][0-9]*$/.test(id);
  const { data, error, loading, retry } = useApiResource<{
    data: ApiBlogPost;
  }>(!isNew && valid ? apiEndpoints.blogPost(id) : null);

  if (isNew) return <BlogEditor key="new" />;
  if (!valid || error?.status === 404) {
    return (
      <>
        <BackLink href="/blog">All blog posts</BackLink>
        <PageHeader
          title="Blog post not found"
          description="This post may have been deleted."
        />
        <ButtonLink href="/blog">Back to blog</ButtonLink>
      </>
    );
  }
  if (loading) {
    return (
      <>
        <BackLink href="/blog">All blog posts</BackLink>
        <p className="loading-text">Loading blog post…</p>
      </>
    );
  }
  if (error || !data) {
    return (
      <>
        <BackLink href="/blog">All blog posts</BackLink>
        <Card>
          <div className="empty-state">
            <p role="alert">
              {error?.message || "We couldn’t load this blog post."}
            </p>
            <Button onClick={retry}>Try again</Button>
          </div>
        </Card>
      </>
    );
  }
  return <BlogEditor key={id} initial={data.data} />;
}

function BlogEditor({ initial }: { initial?: ApiBlogPost }) {
  const { request } = useAuth();
  const { notify } = useWorkspace();
  const router = useRouter();
  const [savedPost, setSavedPost] = useState<ApiBlogPost | null>(
    initial ?? null,
  );
  const [draft, setDraft] = useState<BlogPostDraft>(() =>
    initial
      ? {
          ...blogPostPayload(initial),
          excerpt: initial.raw_excerpt ?? "",
          published_at: isoDateInput(initial.published_at) || null,
        }
      : { ...blankBlogPost },
  );
  const [saving, setSaving] = useState(false);
  const [uploads, setUploads] = useState({ cover: false, gallery: false });
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [galleryError, setGalleryError] = useState("");
  const [isSaved, setIsSaved] = useState(false);
  const [showDelete, setShowDelete] = useState(false);

  const busy = saving || uploads.cover || uploads.gallery;

  function updateField<K extends keyof BlogPostDraft>(
    key: K,
    value: BlogPostDraft[K],
  ) {
    setDraft((cur) => {
      const next = { ...cur, [key]: value };
      if (
        key === "title" &&
        typeof value === "string" &&
        (!cur.slug || cur.slug === slugFromName(cur.title))
      ) {
        next.slug = slugFromName(value);
      }
      return next;
    });
    setIsSaved(false);
  }

  async function uploadGalleryFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!selected.length || busy) return;

    const remaining = MAX_GALLERY_IMAGES - draft.gallery_images.length;
    if (remaining <= 0) {
      setGalleryError(
        `Maximum of ${MAX_GALLERY_IMAGES} extra photos reached (8 total with cover).`,
      );
      return;
    }

    const uploader = createProductsClient(request);
    setUploads((cur) => ({ ...cur, gallery: true }));
    setGalleryError("");
    try {
      const uploadedPaths: string[] = [];
      for (const file of selected.slice(0, remaining)) {
        uploadedPaths.push(await uploader.upload(file));
      }
      setDraft((cur) => ({
        ...cur,
        gallery_images: [
          ...cur.gallery_images,
          ...uploadedPaths.map((path) => ({ image: path, image_alt: "" })),
        ].slice(0, MAX_GALLERY_IMAGES),
      }));
      setIsSaved(false);
    } catch (failure) {
      setGalleryError(
        failure instanceof Error
          ? failure.message
          : "We couldn’t upload one of the gallery photos.",
      );
    } finally {
      setUploads((cur) => ({ ...cur, gallery: false }));
    }
  }

  function moveGalleryItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= draft.gallery_images.length) return;
    setDraft((cur) => {
      const next = [...cur.gallery_images];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...cur, gallery_images: next };
    });
    setIsSaved(false);
  }

  function promoteGalleryToCover(index: number) {
    const chosen = draft.gallery_images[index];
    if (!chosen) return;
    setDraft((cur) => {
      const next = [...cur.gallery_images];
      next[index] = {
        image: cur.cover_image,
        image_alt: cur.cover_image_alt,
      };
      return {
        ...cur,
        cover_image: chosen.image,
        cover_image_alt: chosen.image_alt || cur.cover_image_alt,
        gallery_images: next,
      };
    });
    setIsSaved(false);
  }

  function removeGalleryItem(index: number) {
    setDraft((cur) => ({
      ...cur,
      gallery_images: cur.gallery_images.filter((_, idx) => idx !== index),
    }));
    setGalleryError("");
    setIsSaved(false);
  }

  async function save() {
    if (busy) return;
    setSaving(true);
    setError("");
    setErrors({});
    try {
      const saved = await createBlogClient(request).save(
        draft,
        savedPost?.id,
      );
      setSavedPost(saved);
      setDraft({
        ...blogPostPayload(saved),
        excerpt: saved.raw_excerpt ?? "",
        published_at: isoDateInput(saved.published_at) || null,
      });
      setIsSaved(true);
      notify(savedPost ? "Blog post updated." : "Blog post created.");
      if (!savedPost) {
        router.replace(`/blog/${saved.id}`);
      }
    } catch (failure) {
      if (failure instanceof ApiError) {
        setError(failure.message);
        setErrors(failure.errors);
      } else {
        setError("We couldn’t save this blog post. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!savedPost || busy) return;
    setSaving(true);
    try {
      await createBlogClient(request).remove(savedPost.id);
      notify("Blog post deleted.");
      router.replace("/blog");
    } catch (failure) {
      setSaving(false);
      setShowDelete(false);
      setError(
        failure instanceof ApiError
          ? failure.message
          : "We couldn’t delete this blog post.",
      );
    }
  }

  return (
    <>
      <BackLink href="/blog">All blog posts</BackLink>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        aria-busy={busy}
      >
        <fieldset className="product-fieldset" disabled={busy}>
          <PageHeader
            eyebrow="ISLAND BLOG EDITOR"
            title={draft.title || "New island story"}
            description="Share photos and updates straight from Bantayan Island’s fishing boats."
            actions={
              <>
                <Badge>{isSaved ? "Saved" : draft.status}</Badge>
                <Button type="submit">
                  <Icon name="check" size={16} />
                  {saving
                    ? "Saving…"
                    : savedPost
                      ? "Save changes"
                      : "Create post"}
                </Button>
              </>
            }
          />
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="detail-grid">
            <div className="detail-main">
              <Card
                title="Story & catch update"
                subtitle="Write your update cleanly — separate paragraphs with a blank line"
              >
                <div className="form-grid">
                  <Field
                    label="Post title"
                    className="full"
                    hint={errors.title?.[0]}
                  >
                    <input
                      type="text"
                      required
                      maxLength={180}
                      value={draft.title}
                      onChange={(e) => updateField("title", e.target.value)}
                      placeholder="e.g. Madaling-araw sa Bangka ng Santa Fe — Bagong Huling Alimasag"
                    />
                  </Field>
                  <Field
                    label="URL slug"
                    className="full"
                    hint={
                      errors.slug?.[0] ||
                      `Public URL: /blog/${draft.slug || "your-post-slug"}`
                    }
                  >
                    <input
                      type="text"
                      required
                      maxLength={190}
                      pattern="[a-z0-9]+(-[a-z0-9]+)*"
                      value={draft.slug}
                      onChange={(e) => updateField("slug", e.target.value)}
                    />
                  </Field>
                  <Field
                    label="Short summary / card excerpt (optional)"
                    className="full"
                    hint={
                      errors.excerpt?.[0] ||
                      "Shown on /blog cards and Google description. Leave blank to auto-use the opening lines."
                    }
                  >
                    <textarea
                      rows={2}
                      maxLength={320}
                      value={draft.excerpt}
                      onChange={(e) => updateField("excerpt", e.target.value)}
                      placeholder="Optional 1–2 sentence preview…"
                    />
                  </Field>
                  <Field
                    label="Full story content"
                    className="full"
                    hint={
                      errors.body?.[0] ||
                      "Share where you visited, what the boats brought in, and how the catch looks today."
                    }
                  >
                    <textarea
                      rows={13}
                      required
                      maxLength={50000}
                      value={draft.body}
                      onChange={(e) => updateField("body", e.target.value)}
                      placeholder="Write your story here…"
                    />
                  </Field>
                </div>
              </Card>
            </div>

            <aside className="detail-aside">
              <Card
                title="Cover photo"
                subtitle="Shown on the /blog list and first slide of the post"
              >
                <div className="product-sharing-image">
                  <ProductImage
                    path={draft.cover_image}
                    alt={draft.cover_image_alt || draft.title || "Blog cover"}
                    width={310}
                    height={190}
                    sizes="310px"
                  />
                </div>
                <div className="image-picker">
                  {productImages.map((img) => (
                    <button
                      key={img.src}
                      type="button"
                      className={draft.cover_image === img.src ? "active" : ""}
                      onClick={() => updateField("cover_image", img.src)}
                    >
                      <ProductImage
                        path={img.src}
                        alt={img.label}
                        width={62}
                        height={52}
                      />
                    </button>
                  ))}
                </div>
                <ProductImageUpload
                  label="Upload cover photo"
                  disabled={saving}
                  onChange={(path) => updateField("cover_image", path)}
                  onBusyChange={(val) =>
                    setUploads((cur) => ({ ...cur, cover: val }))
                  }
                />
                <div className="product-image-alt">
                  <Field
                    label="Cover photo caption / alt text"
                    hint={
                      errors.cover_image?.[0] ||
                      "Optional description of the cover photo."
                    }
                  >
                    <input
                      type="text"
                      maxLength={255}
                      value={draft.cover_image_alt}
                      onChange={(e) =>
                        updateField("cover_image_alt", e.target.value)
                      }
                    />
                  </Field>
                </div>
              </Card>

              <Card
                title={`Boat & catch gallery (${draft.gallery_images.length} / ${MAX_GALLERY_IMAGES})`}
                subtitle="Extra photos shown in the swipeable post carousel (8 max with cover)"
              >
                <div className="product-upload" style={{ borderTop: 0 }}>
                  <Field
                    label={
                      uploads.gallery
                        ? "Uploading gallery photos…"
                        : "Add boat / catch photos"
                    }
                    hint="Select JPG, PNG, or WebP files (up to 5 MB each)."
                  >
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={
                        busy ||
                        draft.gallery_images.length >= MAX_GALLERY_IMAGES
                      }
                      onChange={(event) => void uploadGalleryFiles(event)}
                    />
                  </Field>
                  {(galleryError || errors.gallery_images?.[0]) && (
                    <p className="form-error" role="alert">
                      {galleryError || errors.gallery_images?.[0]}
                    </p>
                  )}
                </div>
                {draft.gallery_images.length > 0 && (
                  <div className="admin-gallery-list">
                    {draft.gallery_images.map((item, index) => (
                      <div
                        key={`${item.image}-${index}`}
                        className="admin-gallery-item"
                      >
                        <div className="admin-gallery-thumb">
                          <ProductImage
                            path={item.image}
                            alt={
                              item.image_alt || draft.title || "Gallery photo"
                            }
                            width={56}
                            height={52}
                          />
                        </div>
                        <div className="admin-gallery-body">
                          <input
                            aria-label={`Gallery photo ${index + 2} caption`}
                            placeholder="Optional caption / alt text"
                            maxLength={255}
                            value={item.image_alt}
                            onChange={(event) => {
                              const value = event.target.value;
                              setDraft((cur) => {
                                const next = [...cur.gallery_images];
                                next[index] = { ...item, image_alt: value };
                                return { ...cur, gallery_images: next };
                              });
                              setIsSaved(false);
                            }}
                          />
                          <div className="admin-gallery-actions">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => moveGalleryItem(index, -1)}
                            >
                              ← Earlier
                            </button>
                            <button
                              type="button"
                              disabled={
                                index === draft.gallery_images.length - 1
                              }
                              onClick={() => moveGalleryItem(index, 1)}
                            >
                              Later →
                            </button>
                            <button
                              type="button"
                              onClick={() => promoteGalleryToCover(index)}
                            >
                              Set cover
                            </button>
                            <button
                              type="button"
                              className="danger"
                              onClick={() => removeGalleryItem(index)}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card title="Publication settings">
                <div className="product-settings">
                  <Field label="Category">
                    <select
                      value={draft.category}
                      onChange={(e) =>
                        updateField("category", e.target.value as BlogCategory)
                      }
                    >
                      {blogCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Status">
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        updateField("status", e.target.value as BlogStatus)
                      }
                    >
                      {blogStatuses.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field
                    label="Publish date"
                    hint="Leave blank to use today’s date automatically when published."
                  >
                    <input
                      type="date"
                      value={draft.published_at ?? ""}
                      onChange={(e) =>
                        updateField("published_at", e.target.value || null)
                      }
                    />
                  </Field>
                </div>
              </Card>
            </aside>
          </div>

          <div className="form-footer product-save-footer">
            <span>
              {isSaved
                ? "Blog post saved."
                : busy
                  ? "Saving your changes…"
                  : "Changes are saved when you select Save."}
            </span>
            <div className="product-row-actions">
              {savedPost && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowDelete(true)}
                >
                  Delete post
                </Button>
              )}
              <Button type="submit">
                <Icon name="check" size={16} />
                {saving ? "Saving…" : "Save blog post"}
              </Button>
            </div>
          </div>
        </fieldset>
      </form>

      {showDelete && savedPost && (
        <Dialog
          title="Delete blog post"
          onClose={() => !saving && setShowDelete(false)}
        >
          <div className="dialog-body">
            <p>
              Permanently delete <strong>{savedPost.title}</strong>?
            </p>
            <div className="dialog-actions">
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => setShowDelete(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={saving}
                onClick={() => void handleDelete()}
              >
                {saving ? "Deleting…" : "Delete post"}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
