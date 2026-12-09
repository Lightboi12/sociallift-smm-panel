import {
  getCurrentUser,
  json,
  sameOrigin,
  readJson
} from "../auth/_shared.js";

const MIN_AMOUNT_NAIRA = 100;
const MAX_AMOUNT_NAIRA = 1000000;

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB) {
      return json({ error: "Database is unavailable." }, 500);
    }

    if (!env.PAYSTACK_SECRET_KEY) {
      return json({ error: "Paystack is not configured." }, 500);
    }

    if (!sameOrigin(request)) {
      return json({ error: "Invalid request origin." }, 403);
    }

    const user = await getCurrentUser(request, env);

    if (!user) {
      return json({
        error: "Please log in before adding funds."
      }, 401);
    }

    const body = await readJson(request);
    const amountNaira = Number(body.amount);

    if (
      !Number.isSafeInteger(amountNaira) ||
      amountNaira < MIN_AMOUNT_NAIRA ||
      amountNaira > MAX_AMOUNT_NAIRA
    ) {
      return json({
        error: "Enter an amount between ₦100 and ₦1,000,000."
      }, 400);
    }

    const wallet = await env.DB.prepare(
      "SELECT user_id FROM wallets WHERE user_id = ? LIMIT 1"
    ).bind(user.id).first();

    if (!wallet) {
      return json({ error: "Your wallet was not found." }, 404);
    }

    const reference =
      `SL_${crypto.randomUUID().replace(/-/g, "")}`;

    const amountKobo = amountNaira * 100;

    // Save a pending payment record before initializing checkout.
    await env.DB.prepare(`
      INSERT INTO payments
        (user_id, provider, payment_reference, amount_kobo, status)
      VALUES (?, 'paystack', ?, ?, 'pending')
    `).bind(user.id, reference, amountKobo).run();

    const paymentResponse = await fetch(
      "https://api.paystack.co/transaction/initialize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email: user.email,
          amount: amountKobo,
          currency: "NGN",
          reference,
          callback_url: new URL("/dashboard.html", request.url).href,
          metadata: {
            user_id: user.id,
            purpose: "wallet_topup"
          }
        })
      }
    );

    const paymentData = await paymentResponse.json();

    if (
      !paymentResponse.ok ||
      !paymentData.status ||
      !paymentData.data?.authorization_url
    ) {
      console.error(
        "Paystack initialization failed:",
        paymentData
      );

      return json({
  error: `Unable to start payment: ${paymentData?.message || "unknown error"}`
}, 502);
    return json({
      success: true,
      message: "Payment initialized.",
      reference,
      authorization_url: paymentData.data.authorization_url,
      amount_naira: amountNaira,
      currency: "NGN"
    });

  } catch (error) {
    console.error("Wallet top-up error:", error);

    return json({
      error: "Unable to start your wallet top-up."
    }, 500);
  }
      }
