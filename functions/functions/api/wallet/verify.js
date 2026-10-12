import { getCurrentUser, json, sameOrigin, readJson } from "../auth/_shared.js";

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

    if (payment.status === "success") {
      const wallet = await env.DB.prepare(
        "SELECT balance_kobo FROM wallets WHERE user_id = ? LIMIT 1"
      ).bind(user.id).first();

      return json({
        success: true,
        already_processed: true,
        balance_kobo: Number(wallet?.balance_kobo || 0),
        balance_naira: Number(wallet?.balance_kobo || 0) / 100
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

    const result = await response.json();
    const transaction = result.data;

    if (
      !response.ok ||
      !result.status ||
      transaction?.status !== "success" ||
      transaction?.reference !== payment.payment_reference ||
      transaction?.currency !== "NGN" ||
      Number(transaction?.amount) !== Number(payment.amount_kobo) ||
      transaction?.customer?.email?.toLowerCase() !== user.email.toLowerCase()
    ) {
      return json({
        error: "Paystack has not confirmed this payment. Your wallet was not credited."
      }, 400);
    }

    const statements = [
      env.DB.prepare(`
        UPDATE payments
        SET status = 'success', verified_at = CURRENT_TIMESTAMP
        WHERE payment_reference = ?
          AND provider = 'paystack'
          AND user_id = ?
          AND status = 'pending'
      `).bind(reference, user.id),

      env.DB.prepare(`
        INSERT INTO wallet_transactions
          (user_id, type, amount_kobo, status, reference, description)
        SELECT user_id, 'topup', amount_kobo, 'completed',
               payment_reference, 'Paystack wallet top-up'
        FROM payments
        WHERE payment_reference = ?
          AND provider = 'paystack'
          AND user_id = ?
          AND status = 'success'
          AND changes() = 1
        ON CONFLICT(reference) DO NOTHING
      `).bind(reference, user.id),

      env.DB.prepare(`
        UPDATE wallets
        SET balance_kobo = balance_kobo + ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
          AND changes() = 1
      `).bind(Number(payment.amount_kobo), user.id)
    ];

    await env.DB.batch(statements);

    const updatedPayment = await env.DB.prepare(`
      SELECT status FROM payments
      WHERE payment_reference = ? AND user_id = ?
      LIMIT 1
    `).bind(reference, user.id).first();

    const wallet = await env.DB.prepare(`
      SELECT balance_kobo FROM wallets WHERE user_id = ? LIMIT 1
    `).bind(user.id).first();

    const ledger = await env.DB.prepare(`
      SELECT reference FROM wallet_transactions
      WHERE reference = ? AND user_id = ? AND type = 'topup'
      LIMIT 1
    `).bind(reference, user.id).first();

    if (updatedPayment?.status !== "success" || !ledger || !wallet) {
      console.error("Wallet credit could not be confirmed:", reference);
      return json({
        error: "Payment verification needs attention. Contact support with your payment reference."
      }, 500);
    }

    return json({
      success: true,
      message: "Payment verified.",
      balance_kobo: Number(wallet.balance_kobo),
      balance_naira: Number(wallet.balance_kobo) / 100,
      currency: "NGN"
    });

  } catch (error) {
    console.error("Payment verification error:", error);

    return json({
      error: "Unable to verify this payment right now."
    }, 500);
  }
          }
