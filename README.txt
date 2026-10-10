SOCIALLIFT™ REFERENCE DESIGN FILE PACKAGE

This ZIP contains these website files:
- index.html
- style.css
- app.js
- customer-care.js

IMPORTANT:
1. A ZIP file cannot be used directly as the website's source by GitHub Pages/Cloudflare Pages. Extract it first.
2. These four files belong in the ROOT of your existing GitHub repository (same level as wrangler.toml).
3. Keep your existing auth-ui.js, functions/ folder, wrangler.toml, and other backend files. Do not delete them.
4. Keep RSS_API_KEY only in Cloudflare's secret/environment settings. Never put it in a website file.
5. This design includes the customer-care quick-help chatbot. It is a scripted FAQ helper, not a live human agent or AI.
6. The new-order form is intentionally locked and does not submit real orders until account ownership, balance/payment checks, and server-side order protections are implemented.

If GitHub mobile does not allow replacing files, open each existing file in GitHub, use the pencil Edit button, replace its contents with the matching extracted file, then Commit changes. Do not paste README.txt into any website code file.
