/**
 * SocialLift™ Paystack wallet-credit helper.
 *
 * Requires verify.js or webhook.js to verify the payment
 * directly with Paystack before calling this function.
 *
 * Uses a D1 batch to update the payment, wallet, and
 * transaction ledger in one database transaction.
 */

export async function creditPaystackPayment(env, reference) {
  if (!env.DB) {
    throw new Error("Database unavailable");
  }

  if (!/^SL_[a-f0-9]{32}$/i.test(String(reference))) {
    throw new Error("Invalid payment reference");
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

    const ledger = await env.DB.prepare(`
      SELECT id
      FROM wallet_transactions
      WHERE reference = ?
        AND user_id = ?
        AND type = 'deposit'
        AND status = 'completed'
      LIMIT 1
    `).bind(reference, payment.user_id).first();

    if (!ledger) {
      throw new Error(
        "Payment is marked successful but its deposit ledger is missing. Manual reconciliation is required."
      );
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

  const wallet = await env.DB.prepare(`
    SELECT id
    FROM wallets
    WHERE user_id = ?
    LIMIT 1
  `).bind(payment.user_id).first();

  if (!wallet) {
    throw new Error("Wallet not found");
  }

  /*
   * Insert the ledger entry first.
   * Its unique reference prevents duplicate deposits.
   * The conditional payment update and wallet increment
   * execute in the same D1 batch transaction.
   */
  const results = await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO wallet_transactions (
        user_id,
        type,
        amount_kobo,
        status,
        reference,
        description
      )
      SELECT
        user_id,
        'deposit',
        amount_kobo,
        'completed',
        payment_reference,
        'Paystack wallet deposit'
      FROM payments
      WHERE payment_reference = ?
        AND provider = 'paystack'
        AND status = 'pending'
      ON CONFLICT(reference) DO NOTHING
    `).bind(reference),

    env.DB.prepare(`
      UPDATE payments
      SET status = 'successful',
          verified_at = CURRENT_TIMESTAMP
      WHERE payment_reference = ?
        AND provider = 'paystack'
        AND status = 'pending'
        AND EXISTS (
          SELECT 1
          FROM wallet_transactions
          WHERE reference = payments.payment_reference
            AND user_id = payments.user_id
            AND type = 'deposit'
            AND status = 'completed'
        )
    `).bind(reference),

    env.DB.prepare(`
      UPDATE wallets
      SET balance_kobo = balance_kobo + (
        SELECT amount_kobo
        FROM payments
        WHERE payment_reference = ?
          AND provider = 'paystack'
          AND status = 'successful'
      ),
      updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
        AND EXISTS (
          SELECT 1
          FROM payments
          WHERE payment_reference = ?
            AND provider = 'paystack'
            AND status = 'successful'
            AND verified_at IS NOT NULL
        )
        AND EXISTS (
          SELECT 1
          FROM wallet_transactions
          WHERE reference = ?
            AND user_id = ?
            AND type = 'deposit'
            AND status = 'completed'
        )
        AND changes() = 1
    `).bind(
      reference,
      payment.user_id,
      reference,
      reference,
      payment.user_id
    )
  ]);

  if (!results || results.length !== 3) {
    throw new Error("Wallet credit transaction did not complete");
  }

  const finalPayment = await env.DB.prepare(`
    SELECT status
    FROM payments
    WHERE payment_reference = ?
      AND provider = 'paystack'
    LIMIT 1
  `).bind(reference).first();

  const finalWallet = await env.DB.prepare(`
    SELECT balance_kobo
    FROM wallets
    WHERE user_id = ?
    LIMIT 1
  `).bind(payment.user_id).first();

  const finalLedger = await env.DB.prepare(`
    SELECT id
    FROM wallet_transactions
    WHERE reference = ?
      AND user_id = ?
      AND type = 'deposit'
      AND status = 'completed'
    LIMIT 1
  `).bind(reference, payment.user_id).first();

  if (
    finalPayment?.status !== "successful" ||
    !finalWallet ||
    !finalLedger
  ) {
    throw new Error(
      "Wallet credit could not be confirmed. Manual reconciliation may be required."
    );
  }

  return {
    success: true,
    already_processed: false,
    balance_kobo: Number(finalWallet.balance_kobo),
    balance_naira: Number(finalWallet.balance_kobo) / 100
  };
      }
