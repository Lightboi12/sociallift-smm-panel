SocialLift™ Login and Registration UI update

Files:
- index.html: your supplied page, updated to load auth-ui.js after app.js.
- auth-ui.js: adds a Login/Register modal and account/logout controls using your existing backend endpoints.

How to upload:
1. In your GitHub repository root, replace index.html with this package's index.html.
2. Upload auth-ui.js to the repository root, beside app.js and index.html.
3. Commit both changes and wait for Cloudflare Pages to deploy.

The code calls:
- GET /api/auth/me
- POST /api/auth/register with {name, email, password}
- POST /api/auth/login with {email, password}
- POST /api/auth/logout

If your backend expects different field names or returns a different response shape, the form may show an error; share the exact error message and we can adjust it.

Security reminder:
- Keep RSS_API_KEY as a Cloudflare Pages secret; never put it in frontend files or GitHub.
- Do not enable real order submissions or accept customer payments yet. The wallet, payment verification, order ownership checks, rate limiting, and production hardening are not complete.
