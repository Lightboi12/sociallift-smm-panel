/**
 * Paystack wallet-credit helper.
 *
 * This version uses the existing SocialLift database schema.
 * It does not credit a wallet until the payment has been
 * verified directly with Paystack.
 *
 * IMPORTANT:
 * Wallet crediting is intentionally disabled until the
 * atomic database crediting operation is implemented.
 */
export async function creditPaystackPayment(env, reference) {
  if (!env.DB) {
    throw new Error("Database unavailable");
  }

  const payment = await env.DB.prepare(`
    SELECT user_id, payment_reference, amount_kobo, status
    FROM payments
    WHERE payment_reference = ?
      AND provider = 'paystack'
    LIMIT 1
  `).bind(reference).first();

  if (!payment) {
    throw new Error("Payment record not found");
  }

  if (payment.status === "successful") {
    const wallet = await env.DB.prepare(`
      SELECT balance_kobo
      FROM wallets
      WHERE user_id = ?
      LIMIT 1
    `).bind(payment.user_id).first();

    if (!wallet) {
      throw new Error("Wallet not found");
    }

    return {
      success: true,
      already_processed: true,
      balance_kobo: Number(wallet.balance_kobo),
      balance_naira: Number(wallet.balance_kobo) / 100
    };
  }

  if (payment.status !== "pending") {
    throw new Error("Payment is not pending");
  }

  throw new Error(
    "Wallet crediting is temporarily disabled pending atomic payment setup"
  );
}
