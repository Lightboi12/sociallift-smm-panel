import { getCurrentUser, json } from "../auth/_shared.js";

export async function onRequestGet({ request, env }) {
  try {
    if (!env.DB) {
      return json({ error: "Database is unavailable." }, 500);
    }

    const user = await getCurrentUser(request, env);

    if (!user) {
      return json({ error: "Please log in to view your wallet." }, 401);
    }

    const wallet = await env.DB.prepare(`
      SELECT balance_kobo
      FROM wallets
      WHERE user_id = ?
      LIMIT 1
    `).bind(user.id).first();

    if (!wallet) {
      return json({ error: "Wallet not found." }, 404);
    }

    const balanceKobo = Number(wallet.balance_kobo);

    if (!Number.isSafeInteger(balanceKobo) || balanceKobo < 0) {
      return json({ error: "Invalid wallet balance." }, 500);
    }

    return json({
      success: true,
      balance_kobo: balanceKobo,
      balance_naira: balanceKobo / 100,
      currency: "NGN"
    });

  } catch (error) {
    console.error("Wallet balance error:", error);

    return json({
      error: "Unable to retrieve your wallet balance."
    }, 500);
  }
}
