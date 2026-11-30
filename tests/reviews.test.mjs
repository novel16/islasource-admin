import assert from "node:assert/strict";
import test from "node:test";
import { shortDate } from "../lib/data.ts";
import { orderAttachmentSrc } from "../lib/orders.ts";
import {
  createReviewsClient,
  reviewListPath,
  reviewStatuses,
} from "../lib/reviews.ts";

test("reviewListPath encodes status, search, and page while omitting All", () => {
  assert.deepEqual(reviewStatuses, ["Pending", "Published", "Hidden"]);

  const filtered = new URL(
    reviewListPath({ status: "Pending", search: "  ORD-2026  ", page: 2 }),
    "https://api.example",
  );
  assert.equal(filtered.pathname, "/admin/reviews");
  assert.equal(filtered.searchParams.get("status"), "Pending");
  assert.equal(filtered.searchParams.get("search"), "ORD-2026");
  assert.equal(filtered.searchParams.get("page"), "2");

  const all = new URL(
    reviewListPath({ status: "All", search: "  " }),
    "https://api.example",
  );
  assert.equal(all.searchParams.has("status"), false);
  assert.equal(all.searchParams.has("search"), false);
});

test("orderAttachmentSrc resolves /storage/order-reviews/ photos and createReviewsClient moderates via PATCH", async () => {
  assert.equal(
    orderAttachmentSrc(
      "/storage/order-reviews/abcd1234abcd1234abcd1234abcd1234abcd1234.png",
      "http://127.0.0.1:8000",
    ),
    "http://127.0.0.1:8000/storage/order-reviews/abcd1234abcd1234abcd1234abcd1234abcd1234.png",
  );

  const calls = [];
  const client = createReviewsClient(async (path, init = {}) => {
    calls.push({ path, init });
    return { data: { id: 7, status: "Published" } };
  });

  await client.moderate(7, {
    status: "Published",
    admin_reply: "  Salamat po!  ",
  });

  assert.equal(calls[0].path, "/admin/reviews/7");
  assert.equal(calls[0].init.method, "PATCH");
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    status: "Published",
    admin_reply: "Salamat po!",
  });
});

test("shortDate formats both YYYY-MM-DD and full ISO timestamps without returning Invalid Date", () => {
  assert.match(shortDate("2026-11-26"), /Nov 26, 2026/);
  assert.match(shortDate("2026-11-26T08:15:00.000000Z"), /Nov 26, 2026/);
});
