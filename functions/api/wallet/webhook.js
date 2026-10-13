import { json } from "../auth/_shared.js";

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }

  if (a.length !== b.length) {
    return false;
  }

  let result = 0;

  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return result === 0;
}

async function verifySignature(body, signature, secret) {
  if (!signature || !secret) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"]
  );

  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(body)
  );

  const expected = Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  return constantTimeEqual(expected, signature);
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB || !env.PAYSTACK_SECRET_KEY) {
      return json({ error: "Webhook is not configured." }, 500);
    }

    const rawBody = await request.text();
    const signature = request.headers.get("x-paystack-signature");

    const validSignature = await verifySignature(
      rawBody,
      signature,
      env.PAYSTACK_SECRET_KEY
    );

    if (!validSignature) {
      return json({ error: "Invalid webhook signature." }, 401);
    }

    let event;

    try {
      event = JSON.parse(rawBody);
    } catch {
      return json({ error: "Invalid webhook payload." }, 400);
    }

    if (event.event !== "charge.success") {
      return json({ received: true });
    }

    const transaction = event.data;
    const reference = String(transaction?.reference || "");

    if (
      transaction?.status !== "success" ||
      transaction?.currency !== "NGN" ||
      !Number.isSafeInteger(Number(transaction?.amount)) ||
      Number(transaction.amount) <= 0 ||
      !/^SL_[a-f0-9]{32}$/i.test(reference)
    ) {
      return json({ error: "Invalid payment details." }, 400);
    }

    const payment = await env.DB.prepare(`
      SELECT user_id, payment_reference, amount_kobo, status
      FROM payments
      WHERE payment_reference = ?
        AND provider = 'paystack'
      LIMIT 1
    `).bind(reference).first();

    if (!payment) {
      return json({ error: "Payment record not found." }, 404);
    }

    if (
      Number(transaction.amount) !== Number(payment.amount_kobo)
    ) {
      return json({ error: "Payment amount mismatch." }, 400);
    }

    if (payment.status === "success") {
      return json({
        received: true,
        already_processed: true
      });
    }

    /*
     * Wallet crediting is intentionally disabled here until
     * a shared atomic credit function is implemented.
     *
     * This prevents a webhook and verify.js from accidentally
     * crediting the same payment twice.
     */

    console.log(
      "Valid Paystack event received; credit processing pending:",
      reference
    );

    return json({
      received: true,
      processing: false,
      message: "Payment received. Wallet credit processing is pending."
    });

  } catch (error) {
    console.error("Paystack webhook error:", error);

    return json({ error: "Webhook processing failed." }, 500);
  }
  }
