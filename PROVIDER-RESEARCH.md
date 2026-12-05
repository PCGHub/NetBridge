# Nigerian provider evidence (5 December 2026)

**Recommended initial *investigation* candidate: VTpass sandbox**, because publicly documented Glo and MTN data APIs and simulated purchase response cases exist. *Not selected as an approved commercial provider*; no credentials, contract, pricing or sandbox request have been tested.

- VTpass official Glo docs: https://vtpass.com/documentation/glo-data-api/ — purchase endpoint, sandbox and success/pending/no-response cases documented. Live rates, commission, terms, eligibility, and API credentialing must be independently verified.
- VTpass official sandbox: https://sandbox.vtpass.com/ — claims risk-free testing, still requires sandbox account.
- BudPay official data docs: https://developer.budpay.com/bills-payment/data — provider listing, plans and data purchase endpoints documented for major Nigerian carriers. Examples contain prices, **not guaranteed current available prices**; live rates and status semantics unverified.
- MTN Nigeria developer product: https://developers.mtn.com/products/mtn-nigeria-data-gifting-v1 — describes gifting charged to sponsor MSISDN. Commercial availability, onboarding and charge model not verified.

### Gate before choosing provider

Obtain written pricing, terms, KYC, supported minimum bundles, funded wallet requirement, idempotency guarantees, delivery status APIs, signed webhooks, refunds, limits, commercial permissions and support escalation. Only an adapter with verified documentation and approved credentials may move beyond simulation.

No actual prices or provider performance claims verified by a live account. Only the local simulation catalogue contains fixed *fictional* test prices.

## Master consolidation verification

The supplied VTpass sandbox contract kit passed fixture tests. Direct requests to the official VTpass MTN, Glo, response-code and purchase documentation and the Airtel developer portal returned HTTP 403 at the cloud CONNECT proxy. Current authentication contracts, catalogue prices and minimum sizes, expiration, rate limits, portability behavior, webhook signing and operator terms are unverified. To continue, read the official documentation from an approved network and obtain an authorized sandbox account. Use a fixture-only adapter until those checks are complete. No operator billing, zero rating or commercial capability was established.
