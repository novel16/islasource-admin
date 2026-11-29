import assert from "node:assert/strict";
import test from "node:test";
import {
  createOrdersClient,
  defaultDispatchMode,
  orderAttachmentSrc,
} from "../lib/orders.ts";

test("defaultDispatchMode picks Bantayan Direct, Island Trucking, or Ceres Bus Cargo from location", () => {
  assert.equal(
    defaultDispatchMode("Bantayan Island (Madridejos) — Poblacion"),
    "Bantayan Direct Delivery",
  );
  assert.equal(
    defaultDispatchMode("Mainland Cebu (Jessamae / Island Trucking Hub)"),
    "Island Trucking",
  );
  assert.equal(
    defaultDispatchMode("Mainland Cebu (Ceres Bus — Cebu North Bus Terminal)"),
    "Ceres Bus Cargo",
  );
});

test("orderAttachmentSrc resolves valid /storage/ paths and rejects external URLs", () => {
  assert.equal(
    orderAttachmentSrc(
      "/storage/order-messages/abcd1234abcd1234abcd1234abcd1234abcd1234.png",
      "http://127.0.0.1:8000",
    ),
    "http://127.0.0.1:8000/storage/order-messages/abcd1234abcd1234abcd1234abcd1234abcd1234.png",
  );
  assert.equal(
    orderAttachmentSrc("https://evil.example/x.png", "http://127.0.0.1:8000"),
    "",
  );
});

test("createOrdersClient sends dispatch details, Refunded reason, and FormData message attachments", async () => {
  const calls = [];
  const client = createOrdersClient(async (url, init = {}) => {
    calls.push({ url, init });
    return { data: { id: 1 } };
  });

  await client.updateStatus(10, "Dispatched", {
    dispatch_mode: "Ceres Bus Cargo",
    dispatch_reference: "Bus #8452",
    dispatch_eta: "5:30 PM NBT",
  });
  await client.updateStatus(10, "Refunded", {
    refund_reason: "Typhoon suspension",
  });

  const file = new File(["png"], "ticket.png", { type: "image/png" });
  await client.sendMessage(10, "Waybill photo", file);

  assert.equal(JSON.parse(calls[0].init.body).dispatch_reference, "Bus #8452");
  assert.equal(
    JSON.parse(calls[1].init.body).refund_reason,
    "Typhoon suspension",
  );
  assert.equal(calls[2].init.body instanceof FormData, true);
});
