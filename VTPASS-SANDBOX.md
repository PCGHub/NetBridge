# VTpass Sandbox acceptance

## Read-only preview

The admin-only `/admin/providers` view requires verified email and AAL2. The adapter permits only `https://sandbox.vtpass.com/api` and rejects redirects. Vercel Preview needs the four server-side VTpass variables listed in `.env.example`. No Supabase secret key is required for catalogue diagnostics.

Sign in as an approved Preview administrator, complete MFA and open the diagnostics page. Record listing and per-network variation results with a timestamp. Supported IDs are MTN, Glo, Airtel and the 9mobile/Etisalat aliases. The catalogue displays the normalized provider price and available size and validity text. Missing fields stay unspecified. Prices are sandbox quotes. Do not log keys or raw provider bodies.

## Capped acceptance writes

Keep `NETBRIDGE_ENABLE_VTPASS_SANDBOX_WRITES=false` during initial preview verification. After a reviewed migration rollout to independent NetBridge Dev and an approved test window:

1. Add the dedicated project's server-only `NETBRIDGE_SUPABASE_SANDBOX_SECRET_KEY` from its secure secret store. The app pins that binding to the NetBridge Dev project URL. The RPC is callable by the server service role and checks the persisted administrator role; the app also checks AAL2.
2. Confirm the existing wallet cap, actor eligibility and verified opt-in, and configure both simulation switches and the separate VTpass database switch/cap. A disabled or zero cap blocks dispatch. The VTpass lifetime cap cannot exceed 100,000 integer kobo (₦1,000 virtual). Keep the amount as low as the selected fixture requires. Set `NETBRIDGE_ENABLE_VTPASS_SANDBOX_WRITES=true` for the acceptance window only.
3. In the protected admin page choose one fixed-price bundle and confirm use of the fixed VTpass test recipient `08011111111`. The app fetches the quote server-side and reserves the exact amount through the existing wallet, consent and ledger before allowing a single pay call. The UI accepts no phone number or client-supplied amount.
4. Verify by requerying the original saved request after its cooldown. Delivery, price mismatches, failure and uncertain states require the matching original reference, and terminal ledger settlement requires requery. A timeout, malformed reply or failed status write leaves funds reserved. Requery is limited to eight claims with increasing delay. Review unresolved orders manually and avoid another pay call.
5. Disable the environment switch and database switch immediately after the test. Emergency simulation shutdown also blocks new sandbox claims through the shared wallet. Record only redacted reference, state, virtual amount and observed ledger events.

The accepted provider response is sandbox evidence. It does not establish real carrier delivery. Review the [official VTpass documentation](https://vtpass.com/documentation/) and the test-recipient list before enabling the acceptance window.
