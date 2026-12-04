"use client";

import { useEffect, useState } from "react";
import { ApiError, apiEndpoints } from "@/lib/api";
import { money } from "@/lib/data";
import {
  createOrdersClient,
  isPreviewableProofImage,
  paymentMethodLabel,
  type ApiOrder,
  type ApiOrderPayment,
} from "@/lib/orders";
import { useAuth } from "./auth-provider";
import { useWorkspace } from "./workspace-provider";
import { Badge, Button, Card, Dialog, Field } from "./ui";
import { Icon } from "./ui/icon";

const REJECT_PRESETS = [
  "Receipt screenshot is blurry or unreadable — please upload a clearer copy.",
  "Amount sent does not match the exact order total.",
  "Transfer not yet reflected in our GCash/Maya wallet. Please double-check and re-upload.",
  "Incomplete receipt — amount, date, or account details are cut off.",
] as const;

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function ProofViewer({
  orderId,
  payment,
}: {
  orderId: number;
  payment: ApiOrderPayment;
}) {
  const { requestBlob } = useAuth();
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!payment.has_proof) return;
    let active = true;
    let createdUrl: string | null = null;
    const controller = new AbortController();

    requestBlob(apiEndpoints.orderPaymentProof(orderId, payment.id), {
      signal: controller.signal,
    })
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
        setLoadError("");
        setLoading(false);
      })
      .catch((err) => {
        if (!active || (err instanceof Error && err.name === "AbortError")) {
          return;
        }
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "Could not load private payment receipt.",
        );
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [orderId, payment.id, payment.has_proof, requestBlob]);

  if (!payment.has_proof) {
    return <p className="muted">No receipt file attached.</p>;
  }
  if (loading) {
    return <p className="loading-text">Loading encrypted receipt preview…</p>;
  }
  if (loadError || !blobUrl) {
    return (
      <p className="form-error" role="alert">
        {loadError || "Receipt preview unavailable."}
      </p>
    );
  }

  const canInlineImage = isPreviewableProofImage(payment.proof_mime);
  const fileLabel = payment.proof_original_name || "payment-receipt";

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {canInlineImage ? (
        <a
          href={blobUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-block",
            borderRadius: 10,
            overflow: "hidden",
            border: "1px solid var(--line)",
            background: "#f8f8f0",
            maxWidth: 360,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={blobUrl}
            alt={`Uploaded ${paymentMethodLabel(payment.payment_method)} receipt`}
            style={{
              display: "block",
              width: "100%",
              maxHeight: 420,
              objectFit: "contain",
            }}
          />
        </a>
      ) : (
        <div
          className="soft-note"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <strong>{fileLabel}</strong>
            <div className="muted" style={{ fontSize: 12 }}>
              Format: {payment.proof_mime || "Receipt document"} (click open/download
              to view full file)
            </div>
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <a
          href={blobUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-link"
        >
          Open receipt in new tab
          <Icon name="arrow" size={14} />
        </a>
        <a href={blobUrl} download={fileLabel} className="text-link">
          Download ({fileLabel})
        </a>
      </div>
    </div>
  );
}

export function ManualPaymentReviewSection({
  order,
  onOrderUpdated,
}: {
  order: ApiOrder;
  onOrderUpdated: (next: ApiOrder) => void;
}) {
  const { request } = useAuth();
  const { notify } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [showApprove, setShowApprove] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [expandedPaymentId, setExpandedPaymentId] = useState<number | null>(
    null,
  );

  const manualPayments = (order.payments ?? []).filter(
    (p) => p.provider === "manual",
  );
  if (!manualPayments.length) return null;

  const pendingReview = manualPayments.find((p) => p.status === "Under Review");
  const history = manualPayments.filter((p) => p.id !== pendingReview?.id);
  const ordersClient = createOrdersClient(request);

  async function confirmApprove() {
    if (!pendingReview || busy) return;
    setBusy(true);
    setReviewError("");
    try {
      const updated = await ordersClient.approvePayment(
        order.id,
        pendingReview.id,
      );
      onOrderUpdated(updated);
      setShowApprove(false);
      notify(
        `${order.reference} marked Paid (${paymentMethodLabel(pendingReview.payment_method)}) — customer notified by email.`,
      );
    } catch (failure) {
      setReviewError(
        failure instanceof ApiError
          ? Object.values(failure.errors).flat()[0] || failure.message
          : "Could not approve this payment right now.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmReject() {
    if (!pendingReview || busy || rejectReason.trim().length < 3) return;
    setBusy(true);
    setReviewError("");
    try {
      const updated = await ordersClient.rejectPayment(
        order.id,
        pendingReview.id,
        rejectReason,
      );
      onOrderUpdated(updated);
      setShowReject(false);
      setRejectReason("");
      notify(
        `Receipt rejected — customer emailed and upload unlocked for ${order.reference}.`,
      );
    } catch (failure) {
      setReviewError(
        failure instanceof ApiError
          ? Object.values(failure.errors).flat()[0] || failure.message
          : "Could not reject this receipt right now.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {pendingReview && (
        <Card
          title="Manual payment receipt awaiting verification"
          subtitle="Verify the exact transfer inside your actual GCash or Maya app before approving"
          action={
            <Badge>
              {paymentMethodLabel(pendingReview.payment_method)} · Under Review
            </Badge>
          }
        >
          <div style={{ padding: "0 25px 24px", display: "grid", gap: 16 }}>
            <dl className="detail-lines" style={{ padding: 0 }}>
              <div>
                <dt>Expected order total</dt>
                <dd>
                  <strong>{money(order.total_centavos)}</strong>
                </dd>
              </div>
              <div>
                <dt>Wallet chosen</dt>
                <dd>
                  <strong>
                    {paymentMethodLabel(pendingReview.payment_method)}
                  </strong>
                </dd>
              </div>
              <div>
                <dt>Reference number (optional)</dt>
                <dd>
                  {pendingReview.reference_number ? (
                    <strong>{pendingReview.reference_number}</strong>
                  ) : (
                    <span className="muted">Not typed — check receipt photo</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Submitted on</dt>
                <dd>
                  {formatDateTime(
                    pendingReview.submitted_at || pendingReview.created_at,
                  )}
                </dd>
              </div>
            </dl>

            <ProofViewer orderId={order.id} payment={pendingReview} />

            <div className="soft-note">
              <strong>Anti-fraud reminder:</strong> Screenshots can be edited.
              Always confirm the exact amount ({money(order.total_centavos)}) has
              actually arrived in your{" "}
              {paymentMethodLabel(pendingReview.payment_method)} app before
              clicking Approve.
            </div>

            {reviewError && (
              <p className="form-error" role="alert">
                {reviewError}
              </p>
            )}

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Button
                type="button"
                disabled={busy}
                onClick={() => {
                  setReviewError("");
                  setShowApprove(true);
                }}
              >
                <Icon name="check" size={16} />
                Approve &amp; Mark Paid
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setReviewError("");
                  setShowReject(true);
                }}
              >
                <Icon name="close" size={16} />
                Reject Proof (Unlock Re-upload)
              </Button>
            </div>
          </div>
        </Card>
      )}

      {history.length > 0 && (
        <Card
          title="Manual payment proof history"
          subtitle="Previous verified or rejected receipt submissions"
        >
          <div className="message-thread">
            {history.map((item) => {
              const isExpanded = expandedPaymentId === item.id;
              return (
                <div key={item.id} className="message-item">
                  <div className="message-meta">
                    <strong>
                      {paymentMethodLabel(item.payment_method)} ·{" "}
                      <Badge>{item.status}</Badge>
                    </strong>
                    <span>
                      {formatDateTime(item.submitted_at || item.created_at)}
                    </span>
                  </div>
                  <p style={{ fontSize: 13 }}>
                    {item.reference_number
                      ? `Ref #: ${item.reference_number} · `
                      : ""}
                    {item.reviewed_by_name
                      ? `Reviewed by ${item.reviewed_by_name} on ${formatDateTime(item.reviewed_at)}`
                      : ""}
                  </p>
                  {item.rejection_reason && (
                    <p
                      className="form-error"
                      style={{ marginTop: 6, fontSize: 12.5 }}
                    >
                      Rejection reason: {item.rejection_reason}
                    </p>
                  )}
                  {item.has_proof && (
                    <div style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() =>
                          setExpandedPaymentId(isExpanded ? null : item.id)
                        }
                      >
                        {isExpanded ? "Hide receipt" : "View receipt"}
                      </button>
                      {isExpanded && (
                        <div style={{ marginTop: 10 }}>
                          <ProofViewer orderId={order.id} payment={item} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {showApprove && pendingReview && (
        <Dialog
          title="Approve payment and start sourcing?"
          onClose={() => !busy && setShowApprove(false)}
        >
          <div className="dialog-body">
            <p>
              Confirm that you received{" "}
              <strong>{money(order.total_centavos)}</strong> in your{" "}
              <strong>
                {paymentMethodLabel(pendingReview.payment_method)}
              </strong>{" "}
              account for <strong>{order.reference}</strong>.
            </p>
            <div className="soft-note">
              This marks the order <strong>Paid</strong>, moves status to{" "}
              <strong>Processing</strong>, and immediately sends an official
              Paid confirmation email to {order.customer_name}.
            </div>
            {reviewError && (
              <p className="form-error" role="alert">
                {reviewError}
              </p>
            )}
          </div>
          <div className="dialog-footer">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setShowApprove(false)}
            >
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => void confirmApprove()}>
              {busy ? "Approving…" : "Confirm Paid & Email Customer"}
            </Button>
          </div>
        </Dialog>
      )}

      {showReject && pendingReview && (
        <Dialog
          title="Reject receipt and unlock re-upload?"
          onClose={() => !busy && setShowReject(false)}
        >
          <div className="dialog-body">
            <p>
              Tell <strong>{order.customer_name}</strong> why the{" "}
              {paymentMethodLabel(pendingReview.payment_method)} receipt could
              not be verified. They will receive an email and be allowed to
              upload a new receipt.
            </p>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 6,
                marginBottom: 10,
              }}
            >
              {REJECT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="text-link"
                  style={{
                    border: "1px solid var(--line)",
                    borderRadius: 999,
                    padding: "4px 10px",
                    fontSize: 11.5,
                    background: "#f8f8f0",
                  }}
                  onClick={() => setRejectReason(preset)}
                >
                  + {preset.slice(0, 42)}…
                </button>
              ))}
            </div>
            <Field label="Reason shown to customer *">
              <textarea
                rows={3}
                required
                maxLength={500}
                disabled={busy}
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                placeholder="e.g. Receipt image is blurry or amount is short by ₱50. Please re-upload."
              />
            </Field>
            {reviewError && (
              <p className="form-error" role="alert">
                {reviewError}
              </p>
            )}
          </div>
          <div className="dialog-footer">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setShowReject(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={busy || rejectReason.trim().length < 3}
              onClick={() => void confirmReject()}
            >
              {busy ? "Rejecting…" : "Reject & Unlock Re-upload"}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
