# Setting up payments

Customers pay $19.99 on Stripe's own page. Sonari never sees or stores a card number.

Never paste a key into a chat, a commit, an issue or a file in this repository. Keys go only into Netlify's environment variable form.

## What happens in each place

| Where | Setting | Result |
| --- | --- | --- |
| Preview | nothing set | Free beta. The form works as before, with no payment. |
| Preview | complete **test** setup | Stripe test mode. No real money. Orders are marked TEST. |
| Preview | anything incomplete or live | Closed. No orders are taken. |
| Live site | complete **live** setup | Real payments. |
| Live site | **anything else, including nothing** | **Closed. No orders are taken, free or paid.** |

So publishing this version before live payments are set up closes the live order form.

## Netlify environment variables

Under **Project configuration > Environment variables**. All are read only on the server. Give each one a different value per deploy context.

| Name | Deploy Previews | Production | Secret |
| --- | --- | --- | --- |
| `SONARI_PAYMENTS` | `test` | `live` | no |
| `STRIPE_SECRET_KEY` | test key, `sk_test_…` or `rk_test_…` | live key, `sk_live_…` or `rk_live_…` | **yes** |
| `STRIPE_WEBHOOK_SECRET` | the test endpoint's `whsec_…` | the live endpoint's `whsec_…` | **yes** |

A key from the wrong mode closes ordering instead of being used. There is no publishable key, because no Stripe code runs in the browser. Changes take effect in the next deploy.

A restricted key (`rk_`) is safer than a full secret key. It needs: Checkout Sessions **write**; PaymentIntents, Charges, Balance transactions and Disputes **read**. Try it in test mode first: Stripe names any permission that is missing in its request log.

## Review checkout without creating a song or order

On a Netlify Deploy Preview, sign in to `/admin` and find **Test the customer checkout**.
**View example order** opens the fictional Sonari review page without any Stripe setup.
**Open Stripe test checkout** opens Stripe’s genuine $19.99 sandbox payment page, not an imitation.
Add only a sandbox `STRIPE_SECRET_KEY` scoped to Deploy Previews (Checkout Sessions write permission), then redeploy.
No webhook or payment mode change is needed for this independent demonstration.
Use Stripe’s test card only; no real card or real money. The demonstration has no order ID or fulfillment metadata,
so even a completed test payment cannot create an order, send a Sonari email or start lyrics or song generation.

## Test mode, step by step

1. Create a Stripe account. A test environment (sandbox) works before the business is verified.
2. In it, under **Developers > API keys**, get the test key.
3. Under **Developers > Webhooks**, add an endpoint:
   - URL: `https://<preview address>/api/stripe-webhook`. Use the address of the preview being tested. A preview with a new address needs the endpoint updated. The preview must be open to the public, because Stripe can't sign in to Netlify.
   - Events:
     - `checkout.session.completed`
     - `checkout.session.async_payment_succeeded`
     - `checkout.session.async_payment_failed`
     - `charge.refunded`
     - `refund.updated`
     - `refund.failed`
     - `charge.dispute.created`
     - `charge.dispute.updated`
     - `charge.dispute.closed`
4. Copy that endpoint's signing secret (`whsec_…`).
5. Set the three variables for **Deploy Previews only**, then make a new preview.
6. Order with [Stripe's test cards](https://docs.stripe.com/testing): `4242 4242 4242 4242` succeeds, `4000 0000 0000 0002` is declined, `4000 0000 0000 0259` is paid and then disputed. Use any future date and any CVC.
7. Check that the order shows **Paid, TEST** in the dashboard, then refund it in Stripe and check that it shows **Refunded**.

A paid test order writes lyrics (Netlify AI usage) and sends the confirmation emails, just like a real one. It never starts Suno: CREATE in the dashboard is still a person's decision, and it spends real Suno credits even for a test order.

## Refunds, disputes and receipts

- **Refunds** are made in Stripe. The dashboard links to the payment and shows the result once Stripe reports it. Sonari has no refund button. A full refund or an open dispute stops new work on the order, but does not undo a song or hide a card already shared.
- **Receipts** are sent by Stripe if **Settings > Customer emails > Successful payments** is on. Test mode doesn't send them automatically.
- **Sonari's own confirmation** is sent once, after the payment is confirmed. The refund, dispute and failed-payment events send no email.
- The Stripe link in the dashboard opens the right payment only if you are signed in to the same Stripe account or sandbox.
- "Received", "Refunded" and "Stripe fees" are Stripe's figures. The fee is read when the payment is confirmed or later refunded. Card design costs are estimates and labelled so. Lyrics, Suno, hosting and tax are not counted.

## Before taking real money

These are the owner's decisions, not settings this project makes.

- [ ] Stripe account verified: legal business name, bank account, support email and statement name
- [ ] Tax: ask an accountant whether and where digital goods must be taxed, and register where needed. The site says "Taxes may apply where required" but **collects none**. Turning on Stripe Tax needs a code change, because a total other than $19.99 is refused.
- [ ] Refund policy, terms of sale and privacy policy written and linked from the site
- [ ] Delivery time decided and stated
- [ ] Suno plan confirmed to allow commercial use of the songs
- [ ] A verified sender domain for email. Messages now come from a shared address, which may not reach customers.
- [ ] Receipt emails and Stripe branding set
- [ ] Live key, live webhook endpoint (`https://<live domain>/api/stripe-webhook`, the same events) and the three **Production** variables set
- [ ] One full test-mode order, refund and declined card checked first
- [ ] After publishing, one real order paid and refunded by the owner
