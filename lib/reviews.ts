import { apiEndpoints, type createApiClient } from "./api.ts";

export const reviewStatuses = ["Pending", "Published", "Hidden"] as const;
export type ReviewStatus = (typeof reviewStatuses)[number];

export type ApiOrderReviewItem = {
  id: number;
  quotation_item_id: number | null;
  product_id: number | null;
  product_name: string;
  rating: number;
};

export type ApiOrderReview = {
  id: number;
  order_id: number;
  order_reference: string;
  customer_name: string;
  delivery_location: string;
  masked_author: string;
  status: ReviewStatus;
  service_rating: number;
  packing_rating: number;
  comment: string;
  photo_path: string;
  admin_reply: string;
  items: ApiOrderReviewItem[];
  replied_at: string | null;
  published_at: string | null;
  created_at: string;
};

export type ApiOrderReviewPage = {
  data: ApiOrderReview[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    pending_count?: number;
  };
};

export function reviewListPath(
  filters: {
    status?: string;
    search?: string;
    page?: number;
    per_page?: number;
  } = {},
): string {
  const query = new URLSearchParams({
    page: String(filters.page ?? 1),
    per_page: String(filters.per_page ?? 15),
  });
  if (filters.status && filters.status !== "All") {
    query.set("status", filters.status);
  }
  if (filters.search?.trim()) {
    query.set("search", filters.search.trim());
  }
  return `${apiEndpoints.reviews}?${query.toString()}`;
}

type Request = ReturnType<typeof createApiClient>["request"];

export function createReviewsClient(request: Request) {
  return {
    list: (
      filters: {
        status?: string;
        search?: string;
        page?: number;
        per_page?: number;
      } = {},
      signal?: AbortSignal,
    ) => request<ApiOrderReviewPage>(reviewListPath(filters), { signal }),
    async moderate(
      id: number,
      input: { status?: ReviewStatus; admin_reply?: string },
    ): Promise<ApiOrderReview> {
      const payload: Record<string, string> = {};
      if (input.status) payload.status = input.status;
      if (input.admin_reply !== undefined) {
        payload.admin_reply = input.admin_reply.trim();
      }
      const result = await request<{ data: ApiOrderReview }>(
        apiEndpoints.review(id),
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        },
      );
      return result.data;
    },
  };
}
