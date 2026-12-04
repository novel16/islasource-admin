import {
  API_BASE_URL,
  ApiError,
  apiEndpoints,
  type createApiClient,
} from "./api.ts";

export const orderStatuses = [
  "Awaiting Payment",
  "Processing",
  "Packed",
  "Dispatched",
  "Completed",
  "Cancelled",
  "Refunded",
] as const;

export const dispatchModes = [
  "Ceres Bus Cargo",
  "Island Trucking",
  "Bantayan Direct Delivery",
] as const;

export type OrderStatus = (typeof orderStatuses)[number];
export type OrderPaymentStatus =
  | "Unpaid"
  | "Under Review"
  | "Rejected"
  | "Paid"
  | "Refunded";
export type DispatchMode = (typeof dispatchModes)[number];

export type ApiOrderItem = {
  id: number;
  product_name: string;
  unit: "kg" | "pack" | "piece";
  quantity: string | number;
  specs: string;
  is_available: boolean;
  line_selling_centavos: number;
};

export type ApiOrderPayment = {
  id: number;
  provider: string;
  payment_method: string;
  method_label?: string;
  status: string;
  amount_centavos: number;
  reference_number?: string;
  has_proof?: boolean;
  proof_mime?: string;
  proof_original_name?: string;
  submitted_at?: string | null;
  reviewed_at?: string | null;
  reviewed_by_name?: string;
  rejection_reason?: string;
  paymongo_checkout_session_id: string | null;
  paymongo_payment_id: string | null;
  paid_at: string | null;
  failure_reason: string;
  created_at: string;
};

export function isPreviewableProofImage(mime?: string | null): boolean {
  return ["image/jpeg", "image/png", "image/webp"].includes(
    (mime ?? "").toLowerCase(),
  );
}

export function paymentMethodLabel(method?: string | null): string {
  switch ((method ?? "").toLowerCase().trim()) {
    case "gcash":
      return "GCash";
    case "maya":
      return "Maya";
    default:
      return "QR Ph";
  }
}

export type ApiOrderMessage = {
  id: number;
  sender_type: "admin" | "customer";
  sender_name: string;
  body: string;
  attachment_path?: string;
  created_at: string;
};

export type ApiOrder = {
  id: number;
  quotation_id: number;
  rfq_id: number;
  reference: string;
  quotation_reference?: string;
  status: OrderStatus;
  payment_status: OrderPaymentStatus;
  customer_name: string;
  email: string;
  phone: string;
  location: string;
  requested_delivery_date: string | null;
  confirmed_delivery_date?: string | null;
  subtotal_centavos: number;
  delivery_centavos: number;
  total_centavos: number;
  paid_centavos: number;
  tracking_url: string;
  paid_at: string | null;
  packed_at: string | null;
  dispatched_at: string | null;
  dispatch_mode?: string;
  dispatch_reference?: string;
  dispatch_contact?: string;
  dispatch_eta?: string;
  dispatch_photo?: string;
  completed_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string;
  refunded_at?: string | null;
  refund_reason?: string;
  items?: ApiOrderItem[];
  payments?: ApiOrderPayment[];
  messages?: ApiOrderMessage[];
  created_at: string;
  updated_at: string;
};

export type ApiOrderPage = {
  data: ApiOrder[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
  };
};

export type UpdateOrderStatusOptions = {
  cancel_reason?: string;
  refund_reason?: string;
  dispatch_mode?: DispatchMode;
  dispatch_reference?: string;
  dispatch_contact?: string;
  dispatch_eta?: string;
  dispatch_photo?: string;
};

export function defaultDispatchMode(location: string): DispatchMode {
  const normalized = location.trim().toLowerCase();
  if (normalized.startsWith("bantayan island")) {
    return "Bantayan Direct Delivery";
  }
  if (normalized.includes("trucking") || normalized.includes("jessamae")) {
    return "Island Trucking";
  }
  return "Ceres Bus Cargo";
}

export function orderAttachmentSrc(
  path: string | null | undefined,
  apiUrl: string = API_BASE_URL,
): string {
  const clean = (path ?? "").trim();
  if (!clean) return "";
  if (/^\/images\/(?:squid|crab|scallops|dried-fish)\.jpg$/i.test(clean)) {
    return clean;
  }
  if (
    /^\/storage\/(?:order-messages|order-reviews|products)\/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$/i.test(
      clean,
    )
  ) {
    return new URL(clean, new URL(apiUrl).origin).toString();
  }
  return "";
}

export function orderListPath(
  filters: {
    search?: string;
    status?: string;
    payment_status?: string;
    page?: number;
    per_page?: number;
  } = {},
): string {
  const query = new URLSearchParams({
    page: String(filters.page ?? 1),
    per_page: String(filters.per_page ?? 15),
  });
  if (filters.search?.trim()) query.set("search", filters.search.trim());
  if (filters.status && filters.status !== "All")
    query.set("status", filters.status);
  if (filters.payment_status && filters.payment_status !== "All")
    query.set("payment_status", filters.payment_status);
  return `${apiEndpoints.orders}?${query.toString()}`;
}

export function nextOrderStatus(
  order: Pick<ApiOrder, "status" | "payment_status">,
): "Packed" | "Dispatched" | "Completed" | null {
  if (order.payment_status !== "Paid") return null;
  if (order.status === "Processing") return "Packed";
  if (order.status === "Packed") return "Dispatched";
  if (order.status === "Dispatched") return "Completed";
  return null;
}

export function fulfillmentConfirmationCopy(
  target: "Packed" | "Completed",
  order: {
    reference: string;
    customer_name: string;
    location: string;
    items?: { id: number }[];
  },
): {
  title: string;
  summary: string;
  consequence: string;
  confirmLabel: string;
} {
  if (target === "Packed") {
    const count = order.items?.length ?? 0;
    const itemText =
      count > 0 ? ` (${count} ${count === 1 ? "item" : "items"})` : "";
    return {
      title: "Mark order as packed?",
      summary: `Confirm that ${order.reference}${itemText} for ${order.customer_name} is packed on ice and ready for dispatch to ${order.location}.`,
      consequence:
        "This status change cannot be undone back to Processing and immediately emails a packing update to the customer.",
      confirmLabel: "Confirm packed & email customer",
    };
  }

  return {
    title: "Mark order as completed?",
    summary: `Confirm that ${order.reference} has been delivered to or picked up by ${order.customer_name} (${order.location}).`,
    consequence:
      "This action cannot be undone, emails a delivery completion notice to the customer, and permanently closes order messages and refund actions.",
    confirmLabel: "Confirm completed & email customer",
  };
}

type Request = ReturnType<typeof createApiClient>["request"];

export function createOrdersClient(request: Request) {
  return {
    async updateStatus(
      id: number,
      status: "Packed" | "Dispatched" | "Completed" | "Cancelled" | "Refunded",
      optionsOrCancelReason?: string | UpdateOrderStatusOptions,
    ): Promise<ApiOrder> {
      const payload: Record<string, string> = { status };

      if (typeof optionsOrCancelReason === "string") {
        if (status === "Cancelled" && optionsOrCancelReason.trim()) {
          payload.cancel_reason = optionsOrCancelReason.trim();
        }
      } else if (optionsOrCancelReason) {
        for (const [key, value] of Object.entries(optionsOrCancelReason)) {
          if (typeof value === "string" && value.trim()) {
            payload[key] = value.trim();
          }
        }
      }

      const result = await request<{ data: ApiOrder }>(apiEndpoints.order(id), {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      return result.data;
    },
    async sendMessage(
      id: number,
      body: string,
      attachment?: File | null,
    ): Promise<ApiOrderMessage> {
      if (attachment) {
        if (
          !["image/jpeg", "image/png", "image/webp"].includes(
            attachment.type,
          ) ||
          attachment.size > 5 * 1024 * 1024
        ) {
          throw new ApiError(
            422,
            "Choose a JPG, PNG, or WebP photo up to 5 MB.",
            { attachment: ["Choose a JPG, PNG, or WebP photo up to 5 MB."] },
          );
        }
        const form = new FormData();
        form.append("body", body.trim());
        form.append("attachment", attachment);
        const result = await request<{ data: ApiOrderMessage }>(
          apiEndpoints.orderMessages(id),
          {
            method: "POST",
            body: form,
          },
        );
        return result.data;
      }

      const result = await request<{ data: ApiOrderMessage }>(
        apiEndpoints.orderMessages(id),
        {
          method: "POST",
          body: JSON.stringify({ body: body.trim() }),
        },
      );
      return result.data;
    },
    async approvePayment(orderId: number, paymentId: number): Promise<ApiOrder> {
      const result = await request<{ data: ApiOrder }>(
        apiEndpoints.orderPaymentApprove(orderId, paymentId),
        { method: "POST" },
      );
      return result.data;
    },
    async rejectPayment(
      orderId: number,
      paymentId: number,
      reason: string,
    ): Promise<ApiOrder> {
      const result = await request<{ data: ApiOrder }>(
        apiEndpoints.orderPaymentReject(orderId, paymentId),
        {
          method: "POST",
          body: JSON.stringify({ reason: reason.trim() }),
        },
      );
      return result.data;
    },
  };
}
