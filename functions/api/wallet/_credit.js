import { json } from "../auth/_shared.js";

/**
 * Credit a successful Paystack payment exactly once.
 *
 * Uses D1 batch transactions and the UNIQUE wallet transaction
 * reference to prevent duplicate credits.
 */
export async function creditPaystackPayment(env, reference) {
  if (!env.DB) {
    throw new Error("Database unavailable");
  }

  /*
   * D1 batch runs statements transactionally.
   *
   * The first statement creates the ledger record only if:
   * - the payment exists,
   * - the provider is Paystack,
   * - the payment is pending,
   * - the reference has not already been recorded.
   *
   * The following wallet update uses changes() to determine
   * whether this request inserted the new ledger record.
   */
  const statements = [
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
        'topup',
        amount_kobo,
        'success',
        payment_reference,
        'Paystack wallet deposit'
      FROM payments
      WHERE payment_reference = ?
        AND provider = 'paystack'
        AND status = 'pending'
      ON CONFLICT(reference) DO NOTHING
    `).bind(reference),

    env.DB.prepare(`
      UPDATE wallets
      SET
        balance_kobo = balance_kobo + (
          SELECT amount_kobo
          FROM payments
          WHERE payment_reference = ?
            AND provider = 'paystack'
            AND status = 'pending'
        ),
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = (
        SELECT user_id
        FROM payments
        WHERE payment_reference = ?
          AND provider = 'paystack'
          AND status = 'pending'
      )
      AND changes() = 1
    `).bind(reference, reference),

    env.DB.prepare(`
      UPDATE payments
      SET
        status = 'success',
        verified_at = CURRENT_TIMESTAMP
      WHERE payment_reference = ?
        AND provider = 'paystack'
        AND status = 'pending'
        AND EXISTS (
          SELECT 1
          FROM wallet_transactions
          WHERE reference = ?
            AND type = 'topup'
            AND status = 'success'
        )
    `).bind(reference, reference)
  ];

  await env.DB.batch(statements);

  const payment = await env.DB.prepare(`
    SELECT user_id, amount_kobo, status
    FROM payments
    WHERE payment_reference = ?
      AND provider = 'paystack'
    LIMIT 1
  `).bind(reference).first();

  const transaction = await env.DB.prepare(`
    SELECT reference, type, status
    FROM wallet_transactions
    WHERE reference = ?
    LIMIT 1
  `).bind(reference).first();

  if (
    !payment ||
    payment.status !== "success" ||
    !transaction ||
    transaction.type !== "topup" ||
    transaction.status !== "success"
  ) {
    throw new Error("Payment credit could not be confirmed");
  }

  const wallet = await env.DB.prepare(`
    SELECT balance_kobo
    FROM wallets
    WHERE user_id = ?
    LIMIT 1
  `).bind(payment.user_id).first();

  if (!wallet) {
    throw new Error("Wallet not found after payment processing");
  }

  return {
    success: true,
    already_processed: false,
    balance_kobo: Number(wallet.balance_kobo),
    balance_naira: Number(wallet.balance_kobo) / 100
  };
    }
