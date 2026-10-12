export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB || !env.PAYSTACK_SECRET_KEY) {
      return new Response("Payment service unavailable.", { status: 500 });
    }

    // Read the raw request body before checking Paystack's signature.
    const rawBody = await request.text();
    const signature = request.headers.get("x-paystack-signature");

    if (!signature) {
      return new Response("Missing signature.", { status: 401 });
    }

    // Calculate the expected HMAC-SHA512 signature.
    const encoder = new TextEncoder();

    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(env.PAYSTACK_SECRET_KEY),
      { name: "HMAC", hash: "SHA-512" },
      false,
      ["sign"]
    );

    const signatureBytes = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(rawBody)
    );

    const expectedSignature = Array.from(new Uint8Array(signatureBytes))
      .map(byte => byte.toString(16).padStart(2, "0"))
      .join("");

    // Compare signatures without an early character-by-character exit.
    const received = signature.toLowerCase();

    if (
      received.length !== expectedSignature.length ||
      !/^[a-f0-9]{128}$/.test(received)
    ) {
      return new Response("Invalid signature.", { status: 401 });
    }

    let difference = 0;

    for (let i = 0; i < expectedSignature.length; i++) {
      difference |= received.charCodeAt(i) ^ expectedSignature.charCodeAt(i);
    }

    if (difference !== 0) {
      return new Response("Invalid signature.", { status: 401 });
    }

    let event;

    try {
      event = JSON.parse(rawBody);
    } catch {
      return new Response("Invalid JSON.", { status: 400 });
    }

    // Ignore events that are not successful charges.
    if (event.event !== "charge.success") {
      return new Response("Event ignored.", { status: 200 });
    }

    const transaction = event.data;
    const reference = transaction?.reference;

    if (
      !reference ||
      transaction?.status !== "success" ||
      transaction?.currency !== "NGN" ||
      !Number.isSafeInteger(Number(transaction?.amount)) ||
      Number(transaction.amount) <= 0
    ) {
      return new Response("Invalid payment data.", { status: 400 });
    }

    // Only process a payment already initiated by our website.
    const payment = await env.DB.prepare(`
      SELECT user_id, amount_kobo, status
      FROM payments
      WHERE payment_reference = ?
        AND provider = 'paystack'
      LIMIT 1
    `).bind(reference).first();

    if (!payment) {
      // Acknowledge unknown references without crediting a wallet.
      console.error("Unrecognized Paystack reference:", reference);
      return new Response("Payment reference not recognized.", { status: 200 });
    }

    if (Number(transaction.amount) !== Number(payment.amount_kobo)) {
      console.error("Paystack amount mismatch:", reference);
      return new Response("Payment amount mismatch.", { status: 400 });
    }

    // Do not credit an already completed payment again.
    if (payment.status === "success") {
      return new Response("Payment already processed.", { status: 200 });
    }

    if (payment.status !== "pending") {
      return new Response("Payment is not pending.", { status: 200 });
    }

    // Atomically mark the payment, record the unique ledger entry,
    // and update the wallet only when the ledger insert succeeds.
    await env.DB.batch([
      env.DB.prepare(`
        UPDATE payments
        SET status = 'success', verified_at = CURRENT_TIMESTAMP
        WHERE payment_reference = ?
          AND provider = 'paystack'
          AND status = 'pending'
      `).bind(reference),

      env.DB.prepare(`
        INSERT INTO wallet_transactions
          (user_id, type, amount_kobo, status, reference, description)
        SELECT user_id, 'topup', amount_kobo, 'completed',
               payment_reference, 'Paystack wallet top-up'
        FROM payments
        WHERE payment_reference = ?
          AND provider = 'paystack'
          AND status = 'success'
          AND changes() = 1
        ON CONFLICT(reference) DO NOTHING
      `).bind(reference),

      env.DB.prepare(`
        UPDATE wallets
        SET balance_kobo = balance_kobo + ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
          AND changes() = 1
      `).bind(Number(payment.amount_kobo), Number(payment.user_id))
    ]);

    const ledger = await env.DB.prepare(`
      SELECT id
      FROM wallet_transactions
      WHERE reference = ?
        AND user_id = ?
        AND type = 'topup'
        AND status = 'completed'
      LIMIT 1
    `).bind(reference, Number(payment.user_id)).first();

    if (!ledger) {
      console.error("Wallet credit could not be confirmed:", reference);
      return new Response("Wallet credit requires investigation.", { status: 500 });
    }

    return new Response("Payment processed.", { status: 200 });

  } catch (error) {
    console.error("Paystack webhook error:", error);
    return new Response("Webhook processing failed.", { status: 500 });
  }
  }
