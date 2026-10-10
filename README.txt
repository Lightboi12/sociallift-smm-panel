SOCIALLIFT WALLET UPDATE (Cloudflare Pages + D1)

WHAT THIS UPDATE ADDS
- A wallet page matching SocialLift's purple/white design.
- Balance display for the signed-in user.
- Deposit request form for Paystack, Flutterwave, KoraPay, and bank transfer.
- Deposit request history stored in D1.
- Server-side session checks for wallet access and deposit requests.

IMPORTANT: PAYMENT STATUS
This package records pending deposit requests only. It does NOT credit wallet balances and does NOT process actual Paystack, Flutterwave, or KoraPay payments yet. All three online payment gateways are marked as needing setup. Bank-transfer requests also remain pending until manually verified. Do not accept real payments or manually mark a request paid until you add secure provider verification/admin review.

INSTALL
1. Download and extract this ZIP.
2. In your GitHub repository, replace the root app.js and style.css with the versions in this ZIP.
3. Merge the included functions/api/wallet folder into your existing functions/api folder. Do NOT replace or delete functions/api/auth, services.js, order.js, order-status.js, or other existing functions.
4. In Cloudflare Dashboard, open Workers & Pages > D1 > sociallift-db > Console. Paste and run wallet-schema.sql.
5. Commit the changes to main and wait for Pages deployment.
6. Sign in to SocialLift and open Wallet from the sidebar.

REQUIREMENTS
- Existing D1 binding named DB and existing users, sessions, and wallets tables.
- Existing functions/api/auth/_shared.js with getCurrentUser, sameOrigin, readJson, and randomToken exports.
- If the database tables/columns differ from the existing SocialLift setup, the endpoint may need to be adapted before deployment.

PAYMENT PROVIDER SETUP (NOT INCLUDED IN THIS UI PACKAGE)
- Paystack: configure secret key as a Cloudflare secret, create server-side checkout initialization, verify transaction status server-side, and validate signed webhooks before crediting the wallet.
- Flutterwave: configure secret key as a Cloudflare secret, create server-side checkout initialization, verify transaction status server-side, and validate signed webhooks before crediting the wallet.
- KoraPay: configure KORAPAY_SECRET_KEY as a Cloudflare secret (never in app.js), initialize checkout on the server, verify the charge with KoraPay before crediting, and validate x-korapay-signature on webhooks. Use test keys first. Official docs: https://developers.korapay.com/docs/checkout-standard and https://developers.korapay.com/docs/webhooks.
- Bank transfer: configure business bank details securely and create a restricted admin review workflow; only credit after confirmed receipt.
Never put secret keys in app.js or any browser-visible file.
