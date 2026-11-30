"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { shortDate } from "@/lib/data";
import { orderAttachmentSrc } from "@/lib/orders";
import {
  createReviewsClient,
  reviewListPath,
  reviewStatuses,
  type ApiOrderReview,
  type ApiOrderReviewPage,
  type ReviewStatus,
} from "@/lib/reviews";
import { useAuth } from "./auth-provider";
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  PageHeader,
  SearchFilter,
} from "./ui";
import { Icon } from "./ui/icon";
import { useApiResource } from "./use-api-resource";
import { useWorkspace } from "./workspace-provider";

function stars(count: number): string {
  const n = Math.max(0, Math.min(5, Math.round(count)));
  return "★".repeat(n) + "☆".repeat(5 - n);
}

export function ReviewsList() {
  const { request } = useAuth();
  const { notify } = useWorkspace();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [actionError, setActionError] = useState("");
  const [previewPhoto, setPreviewPhoto] = useState<{
    src: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const { data, error, loading, retry } = useApiResource<ApiOrderReviewPage>(
    reviewListPath({ status, search, page, per_page: 15 }),
  );
  const rows = data?.data ?? [];
  const pendingCount = data?.meta.pending_count ?? 0;

  async function updateReview(
    review: ApiOrderReview,
    patch: { status?: ReviewStatus; admin_reply?: string },
    toastMessage: string,
  ) {
    if (busyId !== null) return;
    setBusyId(review.id);
    setActionError("");
    try {
      await createReviewsClient(request).moderate(review.id, patch);
      notify(toastMessage);
      retry();
    } catch (failure) {
      setActionError(
        failure instanceof ApiError
          ? Object.values(failure.errors).flat()[0] || failure.message
          : "We couldn’t update this review. Please try again.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="VERIFIED BUYER FEEDBACK"
        title="Customer reviews"
        description="Approve verified completed-order reviews to display star ratings and buyer comments on your seafood catalog."
        actions={
          pendingCount > 0 ? (
            <Badge>{pendingCount} pending approval</Badge>
          ) : undefined
        }
      />
      <Card>
        <SearchFilter
          query={query}
          setQuery={setQuery}
          status={status}
          setStatus={(value) => {
            setStatus(value);
            setPage(1);
          }}
          statuses={[...reviewStatuses]}
          placeholder="Search order reference, customer, or comment…"
        />
        {actionError && (
          <p
            className="form-error"
            role="alert"
            style={{ margin: "0 25px 14px" }}
          >
            {actionError}
          </p>
        )}
        {loading ? (
          <p className="loading-text">Loading customer reviews…</p>
        ) : error ? (
          <div className="empty-state">
            <Icon name="sun" size={28} />
            <h3>Couldn’t load reviews</h3>
            <p>{error.message}</p>
            <Button variant="secondary" onClick={retry}>
              Try again
            </Button>
          </div>
        ) : rows.length ? (
          <div className="admin-reviews-list">
            {rows.map((review) => {
              const photoUrl = orderAttachmentSrc(review.photo_path);
              const replyValue =
                replyDrafts[review.id] !== undefined
                  ? replyDrafts[review.id]
                  : review.admin_reply;
              const isBusy = busyId === review.id;

              return (
                <article key={review.id} className="admin-review-card">
                  <div className="admin-review-head">
                    <div>
                      <div className="admin-review-identity">
                        <strong>{review.customer_name}</strong>
                        <span className="admin-review-public-pill">
                          Public: {review.masked_author}
                        </span>
                        <Link
                          className="text-link"
                          href={`/orders/${review.order_id}`}
                        >
                          {review.order_reference}
                        </Link>
                        <span className="muted" style={{ fontSize: 11.5 }}>
                          · {shortDate(review.published_at || review.created_at)}
                        </span>
                      </div>
                      <div className="admin-review-ratings">
                        {review.items.map((item) => (
                          <span key={item.id}>
                            {item.product_name}:{" "}
                            <strong className="admin-review-stars">
                              {stars(item.rating)}
                            </strong>{" "}
                            ·
                          </span>
                        ))}
                        <span>
                          Service: <strong>{review.service_rating}★</strong>
                        </span>
                        <span>·</span>
                        <span>
                          Packing: <strong>{review.packing_rating}★</strong>
                        </span>
                      </div>
                    </div>

                    <div className="admin-review-actions">
                      <Badge>{review.status}</Badge>
                      {review.status !== "Published" && (
                        <Button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void updateReview(
                              review,
                              { status: "Published", admin_reply: replyValue },
                              "Review published to the storefront catalog.",
                            )
                          }
                        >
                          <Icon name="check" size={14} />
                          Publish
                        </Button>
                      )}
                      {review.status !== "Hidden" && (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() =>
                            void updateReview(
                              review,
                              { status: "Hidden" },
                              "Review hidden from the storefront catalog.",
                            )
                          }
                        >
                          Hide
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="admin-review-body">
                    {photoUrl && (
                      <button
                        type="button"
                        className="admin-review-thumb"
                        aria-label={`Preview buyer photo for ${review.order_reference}`}
                        onClick={() =>
                          setPreviewPhoto({
                            src: photoUrl,
                            label: `${review.customer_name} (${review.order_reference})`,
                          })
                        }
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- Runtime storage upload */}
                        <img
                          src={photoUrl}
                          alt={`Buyer review photo for ${review.order_reference}`}
                          loading="lazy"
                        />
                      </button>
                    )}
                    <p className="admin-review-comment">“{review.comment}”</p>
                  </div>

                  <div className="admin-review-reply-row">
                    <input
                      type="text"
                      aria-label={`Admin reply for ${review.order_reference}`}
                      maxLength={1000}
                      placeholder="Optional public thank-you / reply from IslaSource…"
                      value={replyValue}
                      disabled={isBusy}
                      onChange={(event) =>
                        setReplyDrafts((cur) => ({
                          ...cur,
                          [review.id]: event.target.value,
                        }))
                      }
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={isBusy}
                      onClick={() =>
                        void updateReview(
                          review,
                          { admin_reply: replyValue },
                          "Admin reply saved.",
                        )
                      }
                    >
                      Save reply
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title={
              query || status !== "All"
                ? "No matching reviews"
                : "No customer reviews yet"
            }
            description={
              query || status !== "All"
                ? "Try another status filter or search term."
                : "Once customers complete an order and rate their seafood, their reviews appear here for your approval."
            }
          />
        )}
        <div className="table-footer">
          <span>
            Page {data?.meta.current_page ?? page} of{" "}
            {data?.meta.last_page ?? 1}
          </span>
          <div className="pagination-controls">
            <Button
              variant="ghost"
              disabled={page <= 1}
              onClick={() => setPage((cur) => Math.max(1, cur - 1))}
            >
              Previous
            </Button>
            <Button
              variant="ghost"
              disabled={!data || page >= data.meta.last_page}
              onClick={() => setPage((cur) => cur + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      {previewPhoto && (
        <Dialog
          title={`Buyer photo · ${previewPhoto.label}`}
          onClose={() => setPreviewPhoto(null)}
        >
          <div className="dialog-body">
            {/* eslint-disable-next-line @next/next/no-img-element -- Runtime storage upload */}
            <img
              src={previewPhoto.src}
              alt={previewPhoto.label}
              className="admin-review-lightbox"
            />
          </div>
          <div className="dialog-footer">
            <Button
              variant="secondary"
              onClick={() => setPreviewPhoto(null)}
            >
              Close
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
