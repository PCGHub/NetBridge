# VTpass Sandbox acceptance

## Read-only preview

The admin-only `/admin/providers` view requires verified email and AAL2. The adapter permits only `https://sandbox.vtpass.com/api` and rejects redirects. Vercel Preview needs the four server-side VTpass variables listed in `.env.example`. No Supabase secret key is required for catalogue diagnostics.

Sign in as an approved Preview administrator, complete MFA and open the diagnostics page. Record listing and per-network variation results with a timestamp. Supported IDs are MTN, Glo, Airtel and the 9mobile/Etisalat aliases. The catalogue displays the normalized provider price and available size and validity text. Missing fields stay unspecified. Prices are sandbox quotes. Do not log keys or raw provider bodies.

## Phase 5B isolated acceptance window

The designated administrator requires confirmed email, an operator-assigned admin role and a current AAL2 session. In `/admin/providers` they can explicitly enroll, review and revoke consent for the fixed VTpass test recipient `08011111111`. Consent lasts 24 hours and grants no ordinary phone ownership. Device and production recipient checks are unchanged.

**Review before any hosted application:** [`20261205231500_vtpass_isolated_recipient.sql`](supabase/migrations/20261205231500_vtpass_isolated_recipient.sql). Keep purchase switches off. The new table starts with no enrollment, no approved variation and no claimed attempt. Earlier migrations must remain untouched. Follow [the hosted staging procedure](SUPABASE-DEV-ROLLOUT.md).

After separate approval and application, an authorized database operator should record the exact variation code observed in Preview for the Airtel 25 MB fixed-price quote at ₦49.99 in `netbridge.vtpass_acceptance_window.reviewed_variation`. The app fetches the quote again at submission. Any different code, provider, size, fixed-price status or amount is rejected. The database rejects a virtual sandbox cap above 5,000 kobo and the claim requires 4,999 kobo at the reviewed code.

The shared reservation holds exactly 4,999 kobo and consumes the single global attempt before `/pay`. A retry, timeout, failed requery, confirmed failure, release, revocation or re-enrollment cannot renew the window. Only the original reference can be requeried through the bounded existing path. No automatic pay retry is allowed.

After the migration, verify enrollment and revocation with writes off. Review the official test recipient and quote, then obtain separate approval before enabling any wallet flags or dispatch. No real SMS, carrier delivery or paid resource is needed.
