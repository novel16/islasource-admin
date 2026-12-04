"use client";

import Link from "next/link";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { ApiError, apiEndpoints } from "@/lib/api";
import { money, shortDate } from "@/lib/data";
import {
  createOrdersClient,
  defaultDispatchMode,
  dispatchModes,
  fulfillmentConfirmationCopy,
  nextOrderStatus,
  orderAttachmentSrc,
  orderListPath,
  orderStatuses,
  paymentMethodLabel,
  type ApiOrder,
  type ApiOrderMessage,
  type ApiOrderPage,
  type DispatchMode,
} from "@/lib/orders";
import { createProductsClient } from "@/lib/products";
import { useAuth } from "./auth-provider";
import { ManualPaymentReviewSection } from "./manual-payment-review-card";
import { useWorkspace } from "./workspace-provider";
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

const fulfillmentSteps = ["Processing", "Packed", "Dispatched", "Completed"] as const;

function formatDateTime(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatQty(value: string | number): string {
  const num = Number(value);
  return Number.isFinite(num) ? num.toString() : String(value);
}

export function OrderList() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const path = orderListPath({ per_page: 15, search, status, page });
  const { data, error, loading, retry } = useApiResource<ApiOrderPage>(path);
  const rows = data?.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="FULFILLMENT & GCASH / MAYA PAYMENTS"
        title="Orders"
        description="Orders created automatically when customers accept quotations. Verify uploaded GCash/Maya receipts before sourcing."
        actions={
          <ButtonLink variant="secondary" href="/quotations">
            View quotations
            <Icon name="arrow" size={16} />
          </ButtonLink>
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
          statuses={[...orderStatuses]}
          placeholder="Search order, quotation, customer, or email…"
        />
        {loading ? (
          <p className="loading-text">Loading orders…</p>
        ) : error ? (
          <div className="empty-state">
            <Icon name="bag" size={30} />
            <h3>Couldn’t load orders</h3>
            <p>{error.message}</p>
            <Button variant="secondary" onClick={retry}>
              Try again
            </Button>
          </div>
        ) : rows.length ? (
          <DataTable
            headers={[
              "Order",
              "Customer",
              "Delivery",
              "Total (Full)",
              "Payment",
              "Status",
              "",
            ]}
          >
            {rows.map((order) => (
              <tr key={order.id}>
                <td>
                  <Link className="table-primary" href={`/orders/${order.id}`}>
                    {order.reference}
                  </Link>
                  <small>{order.quotation_reference ?? `Quote #${order.quotation_id}`}</small>
                </td>
                <td>
                  <strong>{order.customer_name}</strong>
                  <small>
                    {order.items?.length ?? 0}{" "}
                    {(order.items?.length ?? 0) === 1 ? "item" : "items"} ·{" "}
                    {order.email}
                  </small>
                </td>
                <td>
                  {order.location}
                  <small>
                    {order.confirmed_delivery_date
                      ? shortDate(order.confirmed_delivery_date)
                      : order.requested_delivery_date
                        ? shortDate(order.requested_delivery_date)
                        : "Date flexible"}
                  </small>
                </td>
                <td className="money">{money(order.total_centavos)}</td>
                <td>
                  <Badge>{order.payment_status}</Badge>
                </td>
                <td>
                  <Badge>{order.status}</Badge>
                </td>
                <td>
                  <Link className="text-link" href={`/orders/${order.id}`}>
                    Manage
                    <Icon name="arrow" size={15} />
                  </Link>
                </td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <EmptyState
            title={
              query || status !== "All"
                ? "No matching orders"
                : "No orders yet"
            }
            description={
              query || status !== "All"
                ? "Try another search or status filter."
                : "Orders appear automatically as soon as a customer accepts a quotation."
            }
          />
        )}
        <div className="table-footer">
          <span>
            Showing {data?.meta.from ?? 0}–{data?.meta.to ?? 0} of{" "}
            {data?.meta.total ?? 0} orders
          </span>
          <div className="pagination-controls">
            <Button
              variant="ghost"
              disabled={!data || page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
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
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </div>
          <span>Manual GCash &amp; Maya · Full payment</span>
        </div>
      </Card>
    </>
  );
}

export function OrderDetail({ id }: { id: string }) {
  if (/^\d+$/.test(id)) return <LiveOrderDetail id={Number(id)} />;
  return (
    <>
      <BackLink href="/orders">All orders</BackLink>
      <PageHeader
        title="Order not found"
        description="Select an order from your live orders list."
      />
      <ButtonLink href="/orders">All orders</ButtonLink>
    </>
  );
}

function LiveOrderDetail({ id }: { id: number }) {
  const { request } = useAuth();
  const { notify } = useWorkspace();
  const { data, error, loading, retry } = useApiResource<{ data: ApiOrder }>(
    apiEndpoints.order(id),
  );
  const [savedOrder, setSavedOrder] = useState<ApiOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [showRefund, setShowRefund] = useState(false);
  const [refundReason, setRefundReason] = useState("");
  const [confirmStatus, setConfirmStatus] = useState<
    "Packed" | "Completed" | null
  >(null);
  const [showDispatch, setShowDispatch] = useState(false);
  const [dispatchConfirmed, setDispatchConfirmed] = useState(false);
  const [dispatchMode, setDispatchMode] =
    useState<DispatchMode>("Ceres Bus Cargo");
  const [dispatchReference, setDispatchReference] = useState("");
  const [dispatchContact, setDispatchContact] = useState("");
  const [dispatchEta, setDispatchEta] = useState("");
  const [dispatchPhoto, setDispatchPhoto] = useState("");
  const [dispatchPhotoUploading, setDispatchPhotoUploading] = useState(false);

  const [messageBody, setMessageBody] = useState("");
  const [messageFile, setMessageFile] = useState<File | null>(null);
  const [messageSaving, setMessageSaving] = useState(false);
  const [messageError, setMessageError] = useState("");

  const order = savedOrder?.id === id ? savedOrder : (data?.data ?? null);

  if (loading) {
    return (
      <>
        <BackLink href="/orders">All orders</BackLink>
        <p className="loading-text">Loading order…</p>
      </>
    );
  }

  if (error || !order) {
    return (
      <>
        <BackLink href="/orders">All orders</BackLink>
        <PageHeader
          title="Couldn’t open order"
          description={error?.message ?? "This order could not be found."}
          actions={
            <Button variant="secondary" onClick={retry}>
              Try again
            </Button>
          }
        />
      </>
    );
  }

  const next = nextOrderStatus(order);
  const nextLabel =
    next === "Packed"
      ? "Mark as packed"
      : next === "Dispatched"
        ? "Mark as dispatched"
        : next === "Completed"
          ? "Mark as completed"
          : "";
  const paidIndex = fulfillmentSteps.indexOf(
    order.status as (typeof fulfillmentSteps)[number],
  );
  const latestPaidPayment = order.payments?.find((p) => p.status === "Paid");

  function openDispatchModal() {
    if (!order) return;
    setDispatchMode(
      (order.dispatch_mode as DispatchMode) ||
        defaultDispatchMode(order.location),
    );
    setDispatchReference(order.dispatch_reference ?? "");
    setDispatchContact(order.dispatch_contact ?? "");
    setDispatchEta(order.dispatch_eta ?? "");
    setDispatchPhoto(order.dispatch_photo ?? "");
    setDispatchConfirmed(false);
    setActionError("");
    setShowDispatch(true);
  }

  async function handleDispatchPhotoChange(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || dispatchPhotoUploading) return;
    setDispatchPhotoUploading(true);
    setActionError("");
    try {
      const path = await createProductsClient(request).upload(file);
      setDispatchPhoto(path);
    } catch (failure) {
      setActionError(
        failure instanceof ApiError
          ? Object.values(failure.errors).flat()[0] || failure.message
          : "We couldn’t upload that dispatch photo.",
      );
    } finally {
      setDispatchPhotoUploading(false);
    }
  }

  async function confirmDispatch() {
    if (!order || busy || dispatchPhotoUploading || !dispatchConfirmed) return;
    setBusy(true);
    setActionError("");
    try {
      const updated = await createOrdersClient(request).updateStatus(
        order.id,
        "Dispatched",
        {
          dispatch_mode: dispatchMode,
          dispatch_reference: dispatchReference,
          dispatch_contact: dispatchContact,
          dispatch_eta: dispatchEta,
          dispatch_photo: dispatchPhoto,
        },
      );
      setSavedOrder(updated);
      setShowDispatch(false);
      notify("Order marked as dispatched with cargo details. Customer emailed.");
    } catch (failure) {
      setActionError(
        failure instanceof ApiError
          ? Object.values(failure.errors).flat()[0] || failure.message
          : "We couldn’t dispatch this order. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmRefund() {
    if (!order || busy || !refundReason.trim()) return;
    setBusy(true);
    setActionError("");
    try {
      const updated = await createOrdersClient(request).updateStatus(
        order.id,
        "Refunded",
        { refund_reason: refundReason },
      );
      setSavedOrder(updated);
      setShowRefund(false);
      setRefundReason("");
      notify("Order marked as refunded and excluded from sales reports.");
    } catch (failure) {
      setActionError(
        failure instanceof ApiError
          ? Object.values(failure.errors).flat()[0] || failure.message
          : "We couldn’t mark this order as refunded.",
      );
    } finally {
      setBusy(false);
    }
  }

  function requestAdvance() {
    if (!order || !next || busy) return;
    setActionError("");
    if (next === "Dispatched") {
      openDispatchModal();
      return;
    }
    setConfirmStatus(next);
  }

  async function confirmAdvance() {
    if (!order || !confirmStatus || busy) return;
    setBusy(true);
    setActionError("");
    try {
      const updated = await createOrdersClient(request).updateStatus(
        order.id,
        confirmStatus,
      );
      setSavedOrder(updated);
      setConfirmStatus(null);
      notify(`Order marked as ${updated.status.toLowerCase()}. Customer emailed.`);
    } catch (failure) {
      setActionError(
        failure instanceof ApiError
          ? Object.values(failure.errors).flat()[0] || failure.message
          : "We couldn’t update the order status. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmCancel() {
    if (!order || busy) return;
    setBusy(true);
    setActionError("");
    try {
      const updated = await createOrdersClient(request).updateStatus(
        order.id,
        "Cancelled",
        cancelReason,
      );
      setSavedOrder(updated);
      setShowCancel(false);
      notify("Unpaid order cancelled.");
    } catch (failure) {
      setActionError(
        failure instanceof ApiError
          ? Object.values(failure.errors).flat()[0] || failure.message
          : "We couldn’t cancel this order. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyTrackingLink() {
    if (!order?.tracking_url) return;
    try {
      await navigator.clipboard.writeText(order.tracking_url);
      notify("Customer payment & order link copied.");
    } catch {
      notify("Copy failed — select and copy the link manually.");
    }
  }

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!order || messageSaving || (!messageBody.trim() && !messageFile)) return;
    setMessageSaving(true);
    setMessageError("");
    try {
      const created: ApiOrderMessage = await createOrdersClient(
        request,
      ).sendMessage(order.id, messageBody, messageFile);
      setSavedOrder({
        ...order,
        messages: [...(order.messages ?? []), created],
      });
      setMessageBody("");
      setMessageFile(null);
      notify("Message posted and emailed to customer.");
    } catch (failure) {
      setMessageError(
        failure instanceof ApiError
          ? Object.values(failure.errors).flat()[0] || failure.message
          : "We couldn’t send this message. Please try again.",
      );
    } finally {
      setMessageSaving(false);
    }
  }

  const messages = order.messages ?? [];
  const messagingOpen =
    order.status !== "Completed" &&
    order.status !== "Cancelled" &&
    order.status !== "Refunded";
  const canRefund =
    order.payment_status === "Paid" &&
    order.status !== "Completed" &&
    order.status !== "Refunded";
  const confirmCopy = confirmStatus
    ? fulfillmentConfirmationCopy(confirmStatus, order)
    : null;

  return (
    <>
      <BackLink href="/orders">All orders</BackLink>
      <PageHeader
        eyebrow="LIVE ORDER"
        title={order.reference}
        description={`${order.customer_name} · From ${order.quotation_reference ?? `Quotation #${order.quotation_id}`}`}
        actions={
          <>
            <Badge>{order.payment_status}</Badge>
            <Badge>{order.status}</Badge>
            {next && (
              <Button disabled={busy} onClick={requestAdvance}>
                <Icon name={next === "Completed" ? "check" : "box"} size={17} />
                {busy ? "Updating…" : nextLabel}
              </Button>
            )}
            {order.payment_status === "Paid" && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => window.print()}
              >
                <Icon name="file" size={16} />
                Print cargo label
              </Button>
            )}
            {canRefund && (
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => setShowRefund(true)}
              >
                Mark as refunded
              </Button>
            )}
            {order.status === "Awaiting Payment" &&
              order.payment_status !== "Paid" &&
              order.payment_status !== "Refunded" && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setShowCancel(true)}
                >
                  Cancel unpaid order
                </Button>
              )}
          </>
        }
      />
      {actionError && (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      )}
      {paidIndex >= 0 && (
        <div className="order-progress">
          {fulfillmentSteps.map((step, index) => (
            <div key={step} className={index <= paidIndex ? "done" : ""}>
              <span>
                {index < paidIndex ? <Icon name="check" size={16} /> : index + 1}
              </span>
              <strong>{step}</strong>
            </div>
          ))}
        </div>
      )}
      <div className="cargo-print-slip" aria-hidden="true">
        <div className="cargo-slip-header">
          <strong>ISLASOURCE SEAFOODS · BANTAYAN ISLAND, CEBU</strong>
          <span>PERISHABLE SEAFOOD ON ICE — KEEP SEALED &amp; HANDLE WITH CARE</span>
        </div>
        <div className="cargo-slip-section">
          <small>DELIVERY / TERMINAL PICKUP DESTINATION</small>
          <h1>{order.location}</h1>
          {order.dispatch_mode && (
            <p>
              <strong>{order.dispatch_mode}</strong>
              {order.dispatch_reference ? ` · ${order.dispatch_reference}` : ""}
              {order.dispatch_eta ? ` · ${order.dispatch_eta}` : ""}
            </p>
          )}
        </div>
        <div className="cargo-slip-grid">
          <div>
            <small>RECEIVER NAME</small>
            <strong>{order.customer_name}</strong>
          </div>
          <div>
            <small>RECEIVER MOBILE #</small>
            <strong>{order.phone}</strong>
          </div>
          <div>
            <small>ORDER REFERENCE</small>
            <strong>{order.reference}</strong>
          </div>
          <div>
            <small>TARGET DATE</small>
            <strong>
              {order.confirmed_delivery_date
                ? shortDate(order.confirmed_delivery_date)
                : order.requested_delivery_date
                  ? shortDate(order.requested_delivery_date)
                  : "Confirmed"}
            </strong>
          </div>
        </div>
        <div className="cargo-slip-items">
          <small>PACKED CONTENTS</small>
          <ul>
            {(order.items ?? []).map((item) => (
              <li key={item.id}>
                <strong>
                  {formatQty(item.quantity)} {item.unit}
                </strong>{" "}
                — {item.product_name}
                {item.specs ? ` (${item.specs})` : ""}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="detail-grid">
        <div className="detail-main">
          <ManualPaymentReviewSection
            order={order}
            onOrderUpdated={(updated) => setSavedOrder(updated)}
          />
          {order.dispatched_at &&
            (order.dispatch_mode ||
              order.dispatch_reference ||
              order.dispatch_contact ||
              order.dispatch_eta ||
              order.dispatch_photo) && (
              <Card
                title="Cargo & dispatch details"
                subtitle="Shared with the customer on their order page and dispatch email"
                action={
                  order.dispatch_mode ? (
                    <Badge>{order.dispatch_mode}</Badge>
                  ) : undefined
                }
              >
                <dl className="detail-lines" style={{ padding: "0 25px 20px" }}>
                  {order.dispatch_reference && (
                    <div>
                      <dt>Bus Body / Ticket / Waybill #</dt>
                      <dd>
                        <strong>{order.dispatch_reference}</strong>
                      </dd>
                    </div>
                  )}
                  {order.dispatch_contact && (
                    <div>
                      <dt>Conductor / Driver / Hub #</dt>
                      <dd>{order.dispatch_contact}</dd>
                    </div>
                  )}
                  {order.dispatch_eta && (
                    <div>
                      <dt>Arrival / Pickup note</dt>
                      <dd>{order.dispatch_eta}</dd>
                    </div>
                  )}
                </dl>
                {order.dispatch_photo && orderAttachmentSrc(order.dispatch_photo) && (
                  <div className="product-sharing-image" style={{ paddingBottom: 22 }}>
                    <a
                      href={orderAttachmentSrc(order.dispatch_photo)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={orderAttachmentSrc(order.dispatch_photo)}
                        alt="Dispatch ticket and packed cargo"
                      />
                    </a>
                  </div>
                )}
              </Card>
            )}
          {order.status === "Refunded" && (
            <Card
              title="Order refunded"
              subtitle="Excluded from Gross Sales and Net Profit in Sales Reports"
            >
              <div className="notes-list">
                <p>
                  <strong>Refunded on:</strong>{" "}
                  {order.refunded_at ? formatDateTime(order.refunded_at) : "—"}
                </p>
                {order.refund_reason && (
                  <p style={{ marginTop: 6 }}>
                    <strong>Reason / reference:</strong> {order.refund_reason}
                  </p>
                )}
              </div>
            </Card>
          )}
          {order.tracking_url && (
            <Card
              title="Customer payment & tracking link"
              subtitle="Share this private link if the customer needs to proceed to payment (GCash / Maya) or check progress"
            >
              <div className="share-card">
                <input
                  type="text"
                  readOnly
                  aria-label="Customer order link"
                  value={order.tracking_url}
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Button variant="secondary" onClick={() => void copyTrackingLink()}>
                  Copy link
                </Button>
              </div>
            </Card>
          )}
          <Card
            title="Ordered seafood"
            subtitle="Confirmed items locked from the accepted quotation"
          >
            <DataTable headers={["Seafood & specifications", "Quantity", "Amount"]}>
              {(order.items ?? []).map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.product_name}</strong>
                    {item.specs && <small>{item.specs}</small>}
                  </td>
                  <td>
                    {formatQty(item.quantity)} {item.unit}
                  </td>
                  <td className="money">{money(item.line_selling_centavos)}</td>
                </tr>
              ))}
            </DataTable>
            <div className="order-delivery">
              <div>
                <span className="eyebrow">DELIVER TO</span>
                <strong>{order.customer_name}</strong>
                <p>{order.location}</p>
                <p>{order.phone} · {order.email}</p>
              </div>
              <div>
                <span className="eyebrow">
                  {order.confirmed_delivery_date
                    ? "CONFIRMED DELIVERY"
                    : "PREFERRED DELIVERY"}
                </span>
                <strong>
                  {order.confirmed_delivery_date
                    ? shortDate(order.confirmed_delivery_date)
                    : order.requested_delivery_date
                      ? shortDate(order.requested_delivery_date)
                      : "Flexible"}
                </strong>
                <p>
                  <Link
                    className="text-link"
                    href={`/quotations/${order.quotation_id}`}
                  >
                    Open quotation
                    <Icon name="arrow" size={14} />
                  </Link>
                </p>
              </div>
            </div>
          </Card>
          <div id="messages">
            <Card
              title="Customer messages"
              subtitle="Direct follow-ups on this order · Customer receives an email notification with reply link"
              action={
                <Badge>{messagingOpen ? "Active" : "Closed"}</Badge>
              }
            >
              {messages.length > 0 ? (
                <div className="message-thread">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`message-item ${msg.sender_type === "admin" ? "from-admin" : ""}`}
                    >
                      <div className="message-meta">
                        <strong>
                          {msg.sender_name}{" "}
                          <small>
                            ({msg.sender_type === "admin" ? "IslaSource" : "Customer"})
                          </small>
                        </strong>
                        <span>{formatDateTime(msg.created_at)}</span>
                      </div>
                      {msg.body && <p>{msg.body}</p>}
                      {msg.attachment_path &&
                        orderAttachmentSrc(msg.attachment_path) && (
                          <p style={{ marginTop: 8 }}>
                            <a
                              href={orderAttachmentSrc(msg.attachment_path)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={orderAttachmentSrc(msg.attachment_path)}
                                alt="Order message attachment"
                                className="order-msg-attachment"
                              />
                            </a>
                          </p>
                        )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="notes-list">
                  <p className="muted">
                    No messages yet. Share packing photos/waybill details, ETA,
                    or answer customer questions here.
                  </p>
                </div>
              )}
              {messagingOpen ? (
                <form
                  className="note-form"
                  onSubmit={(event) => void submitMessage(event)}
                  aria-busy={messageSaving}
                >
                  <label className="sr-only" htmlFor="order-message-body">
                    Message to customer
                  </label>
                  <textarea
                    id="order-message-body"
                    placeholder="Send a delivery update, waybill number, or follow-up question to the customer…"
                    rows={3}
                    maxLength={2000}
                    required={!messageFile}
                    disabled={messageSaving}
                    value={messageBody}
                    onChange={(event) => {
                      setMessageBody(event.target.value);
                      if (messageError) setMessageError("");
                    }}
                  />
                  <div className="msg-attach-row">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={messageSaving}
                      onChange={(event) => {
                        setMessageFile(event.target.files?.[0] ?? null);
                        if (messageError) setMessageError("");
                      }}
                    />
                    {messageFile && (
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => setMessageFile(null)}
                      >
                        Remove photo ({messageFile.name})
                      </button>
                    )}
                  </div>
                  {messageError && (
                    <p className="form-error" role="alert">
                      {messageError}
                    </p>
                  )}
                  <Button
                    type="submit"
                    disabled={
                      messageSaving || (!messageBody.trim() && !messageFile)
                    }
                  >
                    <Icon name="mail" size={16} />
                    {messageSaving ? "Sending…" : "Send & email customer"}
                  </Button>
                </form>
              ) : (
                <div className="soft-note">
                  Messaging is closed because this order is{" "}
                  {order.status.toLowerCase()}.
                </div>
              )}
            </Card>
          </div>
          <Card title="Order timeline" subtitle="Verified milestones">
            <ol className="timeline">
              <li>
                <span><Icon name="check" size={13} /></span>
                <div>
                  <strong>Order created</strong>
                  <p>{formatDateTime(order.created_at)}</p>
                </div>
              </li>
              {order.paid_at && (
                <li>
                  <span><Icon name="check" size={13} /></span>
                  <div>
                    <strong>
                      Full payment confirmed via{" "}
                      {paymentMethodLabel(latestPaidPayment?.payment_method)}
                    </strong>
                    <p>{formatDateTime(order.paid_at)}</p>
                  </div>
                </li>
              )}
              {order.packed_at && (
                <li>
                  <span><Icon name="check" size={13} /></span>
                  <div>
                    <strong>Packed</strong>
                    <p>{formatDateTime(order.packed_at)}</p>
                  </div>
                </li>
              )}
              {order.dispatched_at && (
                <li>
                  <span><Icon name="check" size={13} /></span>
                  <div>
                    <strong>Dispatched</strong>
                    <p>{formatDateTime(order.dispatched_at)}</p>
                  </div>
                </li>
              )}
              {order.completed_at && (
                <li>
                  <span><Icon name="check" size={13} /></span>
                  <div>
                    <strong>Completed</strong>
                    <p>{formatDateTime(order.completed_at)}</p>
                  </div>
                </li>
              )}
              {order.cancelled_at && (
                <li>
                  <span><Icon name="close" size={13} /></span>
                  <div>
                    <strong>Cancelled</strong>
                    <p>
                      {formatDateTime(order.cancelled_at)}
                      {order.cancel_reason ? ` · ${order.cancel_reason}` : ""}
                    </p>
                  </div>
                </li>
              )}
              {order.refunded_at && (
                <li>
                  <span><Icon name="close" size={13} /></span>
                  <div>
                    <strong>Refunded</strong>
                    <p>
                      {formatDateTime(order.refunded_at)}
                      {order.refund_reason ? ` · ${order.refund_reason}` : ""}
                    </p>
                  </div>
                </li>
              )}
            </ol>
          </Card>
        </div>
        <aside className="detail-aside">
          <Card
            title="Payment summary"
            action={<Badge>{order.payment_status}</Badge>}
          >
            <div className="payment-amount">
              <span>Full payment total</span>
              <strong>{money(order.total_centavos)}</strong>
            </div>
            <dl className="price-breakdown">
              <div>
                <dt>Seafood subtotal</dt>
                <dd>{money(order.subtotal_centavos)}</dd>
              </div>
              <div>
                <dt>Delivery</dt>
                <dd>
                  {order.delivery_centavos === 0
                    ? "Free"
                    : money(order.delivery_centavos)}
                </dd>
              </div>
              <div className="price-divider">
                <dt>
                  Paid ({paymentMethodLabel(latestPaidPayment?.payment_method)})
                </dt>
                <dd>{money(order.paid_centavos)}</dd>
              </div>
            </dl>
            {order.payment_status === "Paid" ? (
              <div className="payment-complete">
                <Icon name="check" size={18} />
                Full payment verified via{" "}
                {paymentMethodLabel(latestPaidPayment?.payment_method)}
                {latestPaidPayment?.reference_number
                  ? ` (Ref: ${latestPaidPayment.reference_number})`
                  : latestPaidPayment?.paymongo_payment_id
                    ? ` (${latestPaidPayment.paymongo_payment_id})`
                    : ""}
              </div>
            ) : order.payment_status === "Under Review" ? (
              <div className="soft-note">
                <strong>Receipt uploaded — action needed.</strong> Check the
                receipt above against your GCash/Maya app, then click Approve or
                Reject.
              </div>
            ) : order.payment_status === "Rejected" ? (
              <div className="soft-note">
                Previous receipt was rejected. Upload form is unlocked — waiting
                for the customer to re-upload a clear receipt.
              </div>
            ) : order.payment_status === "Refunded" ? (
              <div className="soft-note">
                Refunded{order.refunded_at ? ` on ${formatDateTime(order.refunded_at)}` : ""}.
                {order.refund_reason ? ` Reason: ${order.refund_reason}` : ""} Excluded from gross sales &amp; net profit reports.
              </div>
            ) : (
              <div className="soft-note">
                Waiting for customer full payment via GCash or Maya. Do not
                source or dispatch until payment is verified.
              </div>
            )}
          </Card>
          <div className="aside-tip">
            <Icon name="leaf" size={24} />
            <h3>Full payment first.</h3>
            <p>
              Once you verify the customer’s GCash or Maya transfer and click
              Approve, the order moves to Processing and sends a Paid receipt
              email automatically.
            </p>
          </div>
        </aside>
      </div>
      {showDispatch && (
        <Dialog
          title="Dispatch order & share pickup details"
          onClose={() => !busy && !dispatchPhotoUploading && setShowDispatch(false)}
        >
          <div className="dialog-body">
            <p>
              Mark <strong>{order.reference}</strong> as{" "}
              <strong>Dispatched</strong> and email these optional pickup details
              to {order.customer_name}.
            </p>
            <Field label="Delivery / cargo mode">
              <select
                value={dispatchMode}
                onChange={(event) =>
                  setDispatchMode(event.target.value as DispatchMode)
                }
              >
                {dispatchModes.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </Field>
            {dispatchMode !== "Bantayan Direct Delivery" && (
              <Field
                label={
                  dispatchMode === "Ceres Bus Cargo"
                    ? "Bus Body # / Baggage Ticket # (optional)"
                    : "Trucking Name & Waybill # (optional)"
                }
              >
                <input
                  type="text"
                  maxLength={120}
                  value={dispatchReference}
                  onChange={(event) => setDispatchReference(event.target.value)}
                  placeholder={
                    dispatchMode === "Ceres Bus Cargo"
                      ? "e.g. Ceres Bus #8452 · Ticket 11904"
                      : "e.g. Jessamae Trucking · Waybill #40219"
                  }
                />
              </Field>
            )}
            <Field
              label={
                dispatchMode === "Ceres Bus Cargo"
                  ? "Conductor / Driver mobile # (optional)"
                  : dispatchMode === "Island Trucking"
                    ? "Cebu hub / trucking contact # (optional)"
                    : "Rider / owner mobile # (optional)"
              }
            >
              <input
                type="text"
                maxLength={100}
                value={dispatchContact}
                onChange={(event) => setDispatchContact(event.target.value)}
                placeholder="09XX XXX XXXX"
              />
            </Field>
            <Field label="Estimated arrival / pickup note (optional)">
              <input
                type="text"
                maxLength={200}
                value={dispatchEta}
                onChange={(event) => setDispatchEta(event.target.value)}
                placeholder={
                  dispatchMode === "Ceres Bus Cargo"
                    ? "e.g. Today ~5:30 PM at Cebu North Bus Terminal"
                    : dispatchMode === "Island Trucking"
                      ? "e.g. Tomorrow morning pickup at Jessamae Cebu hub"
                      : "e.g. On the way from Baod, arriving ~2:00 PM"
                }
              />
            </Field>
            <Field
              label={
                dispatchPhotoUploading
                  ? "Uploading photo…"
                  : "Photo of packed styro / bus ticket / waybill (optional)"
              }
              hint="JPG, PNG, or WebP up to 5 MB."
            >
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={dispatchPhotoUploading || busy}
                onChange={(event) => void handleDispatchPhotoChange(event)}
              />
            </Field>
            {dispatchPhoto && orderAttachmentSrc(dispatchPhoto) && (
              <p className="muted" style={{ fontSize: 11 }}>
                ✓ Photo attached ·{" "}
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setDispatchPhoto("")}
                >
                  Remove
                </button>
              </p>
            )}
            <label className="checkbox-label" style={{ marginTop: 4 }}>
              <input
                type="checkbox"
                checked={dispatchConfirmed}
                disabled={busy || dispatchPhotoUploading}
                onChange={(event) => setDispatchConfirmed(event.target.checked)}
              />
              <span>
                I confirm this cargo is dispatched (cannot be undone back to
                Packed) and ready to email pickup details to{" "}
                {order.customer_name}.
              </span>
            </label>
          </div>
          <div className="dialog-footer">
            <Button
              variant="secondary"
              disabled={busy || dispatchPhotoUploading}
              onClick={() => setShowDispatch(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={busy || dispatchPhotoUploading || !dispatchConfirmed}
              onClick={() => void confirmDispatch()}
            >
              {busy ? "Dispatching…" : "Confirm dispatch & email customer"}
            </Button>
          </div>
        </Dialog>
      )}
      {confirmStatus && confirmCopy && (
        <Dialog
          title={confirmCopy.title}
          onClose={() => !busy && setConfirmStatus(null)}
        >
          <div className="dialog-body">
            <p>{confirmCopy.summary}</p>
            <div className="soft-note">{confirmCopy.consequence}</div>
            {actionError && (
              <p className="form-error" role="alert">
                {actionError}
              </p>
            )}
          </div>
          <div className="dialog-footer">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setConfirmStatus(null)}
            >
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => void confirmAdvance()}>
              {busy ? "Updating…" : confirmCopy.confirmLabel}
            </Button>
          </div>
        </Dialog>
      )}
      {showRefund && (
        <Dialog
          title="Mark paid order as refunded?"
          onClose={() => !busy && setShowRefund(false)}
        >
          <div className="dialog-body">
            <p>
              Record a full refund for <strong>{order.reference}</strong> (
              {money(order.paid_centavos)}). This notifies the customer and
              excludes this order from Gross Sales and Net Profit in Sales
              Reports.
            </p>
            <Field
              label="Refund reason & reference *"
              hint="Include why sourcing could not proceed and your GCash / Maya refund reference."
            >
              <textarea
                rows={3}
                required
                maxLength={500}
                value={refundReason}
                onChange={(event) => setRefundReason(event.target.value)}
                placeholder="e.g. Rough seas / Coast Guard suspension — full GCash refund sent (Ref #12345)."
              />
            </Field>
          </div>
          <div className="dialog-footer">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setShowRefund(false)}
            >
              Keep active
            </Button>
            <Button
              disabled={busy || !refundReason.trim()}
              onClick={() => void confirmRefund()}
            >
              {busy ? "Saving…" : "Confirm refund"}
            </Button>
          </div>
        </Dialog>
      )}
      {showCancel && (
        <Dialog
          title="Cancel this unpaid order?"
          onClose={() => !busy && setShowCancel(false)}
        >
          <div className="dialog-body">
            <p>
              Cancel <strong>{order.reference}</strong> so the customer can no
              longer pay through this order link.
            </p>
            <Field label="Reason (optional)">
              <input
                type="text"
                maxLength={500}
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                placeholder="e.g. Customer requested changes or did not pay"
              />
            </Field>
          </div>
          <div className="dialog-footer">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setShowCancel(false)}
            >
              Keep order
            </Button>
            <Button disabled={busy} onClick={() => void confirmCancel()}>
              {busy ? "Cancelling…" : "Cancel order"}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
