SocialLift™ compact design update

This ZIP contains the files to replace in the ROOT of your GitHub repository:
- index.html
- style.css
- app.js

What this update changes:
1. Opens Overview first when a visitor loads the website.
2. Makes the mobile sidebar, typography, buttons and form controls smaller.
3. Keeps the customer-care chatbot by retaining the existing customer-care.js file already in your repository.
4. Displays customer-facing service rates at 70% of the provider rate (30% lower).

IMPORTANT PRICING NOTE:
The 70% multiplier is a temporary display setting requested to lower the visible prices. It may be below your actual provider cost, so check your provider rates and business margin before accepting paid orders. In app.js, CUSTOMER_PRICE_FACTOR = 0.70. Use 1.00 for raw provider rates or choose a suitable multiplier. Actual order submission is still locked in this starter.

Do NOT delete or replace auth-ui.js, customer-care.js, functions/, or wrangler.toml. Do not upload this ZIP itself as a single website file. Extract it, then upload the three files into the repository root and commit.
