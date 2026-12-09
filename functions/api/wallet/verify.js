import {
  getCurrentUser,
  json,
  sameOrigin,
  readJson
} from "../auth/_shared.js";

import { creditPaystackPayment } from "./_credit.js";

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB || !env.PAYSTACK_SECRET_KEY) {
      return json({ error: "Payment service is not configured." }, 500);
    }

    if (!sameOrigin(request)) {
      return json({ error: "Invalid request origin." }, 403);
    }

    const user = await getCurrentUser(request, env);
    if (!user) {
      return json({ error: "Please log in first." }, 401);
    }

    const body = await readJson(request);
    const reference = String(body.reference || "").trim();

    if (!/^SL_[a-f0-9]{32}$/i.test(reference)) {
      return json({ error: "Invalid payment reference." }, 400);
    }

    const payment = await env.DB.prepare(`
      SELECT user_id, payment_reference, amount_kobo, status
      FROM payments
      WHERE payment_reference = ?
        AND provider = 'paystack'
        AND user_id = ?
      LIMIT 1
    `).bind(reference, user.id).first();

    if (!payment) {
      return json({ error: "Payment record not found." }, 404);
    }

    if (payment.status === "successful") {
      const wallet = await env.DB.prepare(`
        SELECT balance_kobo
        FROM wallets
        WHERE user_id = ?
        LIMIT 1
      `).bind(user.id).first();

      if (!wallet) {
        return json({ error: "Wallet not found." }, 404);
      }

      return json({
        success: true,
        already_processed: true,
        balance_kobo: Number(wallet.balance_kobo),
        balance_naira: Number(wallet.balance_kobo) / 100,
        currency: "NGN"
      });
    }

    if (payment.status !== "pending") {
      return json({ error: "This payment is not pending." }, 400);
    }

    const response = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: {
          Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`
        }
      }
    );

    if (!response.ok) {
      return json({
        error: "Unable to confirm payment with Paystack."
      }, 502);
    }

    const result = await response.json();
    const transaction = result.data;
    const customerEmail = String(
      transaction?.customer?.email || ""
    ).toLowerCase();

    const validPayment =
      result.status === true &&
      transaction?.status === "success" &&
      transaction?.reference === payment.payment_reference &&
      transaction?.currency === "NGN" &&
      Number.isSafeInteger(Number(transaction?.amount)) &&
      Number(transaction.amount) === Number(payment.amount_kobo) &&
      customerEmail !== "" &&
      customerEmail === String(user.email).toLowerCase();

    if (!validPayment) {
      return json({
        error: "Paystack has not confirmed this payment. Your wallet was not credited."
      }, 400);
    }

    const credit = await creditPaystackPayment(env, reference);

    return json({
      success: true,
      already_processed: credit.already_processed,
      balance_kobo: credit.balance_kobo,
      balance_naira: credit.balance_naira,
      currency: "NGN"
    });
  } catch (error) {
    console.error("Payment verification error:", error);

    return json({
      error: "Payment verification or wallet crediting failed. If you paid successfully, contact support before retrying."
    }, 500);
  }
        }
