# PCGH NetBridge — Complete Technical Development Blueprint

## 1. Project identity

**Project name:** PCGH NetBridge

**Organization:** Puricasie Creators Growth Hub (PCGH)

**Project type:** Intelligent Connectivity Infrastructure and Sponsored Data Management System.

**Primary market:** Nigeria, with future expansion into Ghana, Kenya, Cameroon and other African countries.

**Development status:** Independent experimental MVP.

**Mission:** Enable affordable and reliable digital communication by combining centralized data sponsorship, automated micro-data allocation, intelligent network management and ultra-low-bandwidth communication.

## 2. Primary objective

Build a system that enables registered users to make internet-based voice calls without necessarily purchasing their own mobile data or airtime.

PCGH should be able to maintain a centralized connectivity budget from which authorized users receive small data allocations automatically.

The system should eventually support:

- Users with zero personal data balance.
- Users with poor network connectivity.
- Users with limited financial resources.
- Users connected to available authorized Wi-Fi networks.
- Multiple telecommunications operators.
- Centralized connectivity management.
- Hundreds of thousands to millions of registered users through scalable infrastructure.

The system must not falsely claim to provide internet connectivity where no physical communication pathway exists.

## 3. Project independence

Create PCGH NetBridge as a completely independent project.

Suggested repository:

`PCGHub/NetBridge`

Do not modify:

- PCGH VoiceBridge V3.
- Econtent by PCGH.
- PCGH Crowd.
- SiteGuard AI.
- Existing production databases.
- Existing production deployments.

NetBridge will eventually expose a secure integration API that VoiceBridge and other authorized applications can consume.

Do not integrate it into VoiceBridge until the independent proof of concept has passed physical acceptance testing.

## 4. Proposed system architecture

Develop the following independent components:

### A. NetBridge Connectivity Engine

Responsible for:

- Internet availability detection.
- Wi-Fi connectivity detection.
- Mobile network availability detection where supported.
- Network quality measurement.
- Connection latency measurement.
- Packet-loss detection.
- Bandwidth estimation.
- Intelligent connection selection.
- Connection recovery.
- Low-bandwidth mode activation.

Distinguish between:

- Excellent internet.
- Good internet.
- Poor internet.
- Extremely poor internet.
- Cellular signal without internet access.
- Complete network unavailability.

Do not treat cellular signal as proof of internet connectivity.

### B. NetBridge Data Sponsorship Engine

Responsible for:

- Maintaining a centralized sponsorship budget.
- Managing authorized data beneficiaries.
- Purchasing micro-data bundles.
- Automatically allocating data under approved conditions.
- Monitoring transaction status.
- Recording sponsorship expenditure.
- Preventing duplicate purchases.
- Managing allocation limits.
- Enforcing daily and monthly budgets.
- Supporting multiple data providers.

The centralized budget represents actual funds available for purchasing data, not an ordinary SIM subscription that can automatically be shared worldwide.

### C. NetBridge Activation Gateway

Responsible for solving the zero-data activation problem.

Investigate and experimentally evaluate:

1. Server-triggered allocation when an online caller attempts to reach an offline recipient.
2. Preallocated emergency micro-data bundles.
3. Toll-free USSD activation.
4. Toll-free or sponsored SMS activation.
5. Operator-authorized restricted connectivity.
6. Activation through available authorized Wi-Fi.
7. Scheduled data allocations for eligible users.
8. Other legitimate operator-supported bootstrap mechanisms.

Determine which methods are actually available in Nigeria.

Do not assume that an internet request can be transmitted from a phone with no authorized internet connection.

### D. NetBridge Provider Gateway

Create a modular provider adapter architecture that allows PCGH to integrate different data suppliers without rebuilding the entire platform.

Investigate:

- Glo Bulk Data and Sponsored Data.
- Interswitch.
- BudPay.
- Bigisub.
- Africa's Talking.
- Infobip.
- MTN developer services.
- Airtel developer services.
- Other legitimate Nigerian mobile data API providers.

Verify each provider using current official documentation.

For each provider, establish:

- Supported countries.
- Supported telecommunications operators.
- Available data bundle sizes.
- Actual pricing.
- Bundle validity.
- API authentication.
- Minimum funding requirements.
- Sandbox availability.
- Registration and KYC requirements.
- Transaction verification.
- Delivery speed.
- Refund and failure handling.
- Rate limits.
- Commercial usage restrictions.

Do not assume that every provider supports Nigerian data disbursement.

Do not assume that mobile money disbursement APIs are equivalent to mobile data purchase APIs.

Select the most practical provider based on verified evidence, not popularity.

## 5. Recommended technology stack

Use a modular, cost-conscious architecture.

### Frontend

- Next.js.
- React.
- TypeScript.
- Tailwind CSS.
- Responsive mobile-first interface.
- Progressive Web App capabilities.

### Backend

- Node.js.
- TypeScript.
- Secure REST APIs.
- Provider adapter architecture.
- Background transaction processing.
- Idempotent transaction execution.

### Database

- PostgreSQL.
- Supabase authentication.
- Row-Level Security.
- Secure transaction ledger.
- User and device management.

### Communication laboratory

- WebRTC.
- LiveKit.
- Opus audio codec.
- Experimental Forward Error Correction.
- Adaptive jitter management.
- Adaptive audio bitrate.
- Discontinuous Transmission.

Evaluate Asterisk and FreeSWITCH only where they provide measurable advantages.

Do not introduce unnecessary media infrastructure.

### Mobile research

Investigate native Android and iOS capabilities separately.

Browser applications cannot reliably control cellular network selection, silently send SMS, execute arbitrary USSD requests or force Wi-Fi connections.

Use supported operating-system APIs and explicit user permissions.

### Hosting

Evaluate existing PCGH infrastructure and free-tier services.

Do not create paid resources or additional databases without explicit approval.

## 6. Intelligent connectivity modes

Implement a configurable network quality engine.

### Mode 1 — Wi-Fi First

When an authorized Wi-Fi connection with working internet is available:

- Prefer Wi-Fi.
- Avoid unnecessary sponsored data purchases.
- Monitor connectivity quality.
- Recover when Wi-Fi becomes unavailable.

Never automatically connect to unauthorized or insecure networks without appropriate user consent.

### Mode 2 — Normal Mobile Data

When the user already has functioning mobile internet:

- Use the available connection.
- Avoid unnecessary sponsorship.
- Monitor network quality.

### Mode 3 — Sponsored Data

When an eligible user requires sponsored connectivity:

- Verify eligibility.
- Verify the user's registered telephone number.
- Check sponsorship limits.
- Check available budget.
- Check whether an existing allocation remains usable, where supported.
- Create an authorized allocation request.
- Purchase the appropriate data bundle.
- Confirm successful delivery.
- Establish connectivity.

### Mode 4 — Ultra-Low Data

When internet quality is poor:

- Reduce audio bitrate.
- Prioritize voice traffic.
- Disable unnecessary background requests.
- Reduce nonessential synchronization.
- Enable suitable packet-loss recovery.
- Maintain session recovery mechanisms.

### Mode 5 — Offline Recovery

When no usable internet pathway exists:

- Preserve the pending request locally.
- Attempt an authorized activation method if available.
- Display accurate connection status.
- Automatically recover when connectivity becomes available.
- Never falsely display a connected call.

## 7. Experimental audio profiles

Create an independent communication laboratory to test the following target audio encoding profiles:

| Profile | Target audio bitrate |
|---|---|
| Excellent | 24–32 kbps |
| Standard | 12–16 kbps |
| Low bandwidth | 8–12 kbps |
| Extreme low bandwidth | 6–8 kbps |

These are experimental codec targets, not guaranteed total network consumption.

Measure:

- Actual transmitted bytes.
- Actual received bytes.
- Protocol overhead.
- Encryption overhead.
- Packet loss.
- Jitter.
- Round-trip latency.
- Reconnection time.
- Speech intelligibility.
- Audio interruption duration.
- Data consumption per minute.
- Data consumption per ten minutes.
- Data consumption per hour.

Investigate Opus FEC, packet-loss concealment, DTX, mono audio and adaptive bitrate.

Do not claim crystal-clear communication on 2G or severely degraded networks without physical evidence.

## 8. Data disbursement workflow

Implement the following transaction lifecycle:

1. User requests connectivity or an authorized server event triggers an allocation.
2. NetBridge verifies user identity and eligibility.
3. NetBridge checks available connectivity.
4. NetBridge checks previous allocations.
5. NetBridge checks the sponsorship budget.
6. NetBridge selects an approved provider and bundle.
7. NetBridge creates a unique transaction reference.
8. NetBridge reserves the required funds.
9. NetBridge submits the data purchase request.
10. NetBridge verifies the provider response.
11. NetBridge confirms delivery through a supported status API or verified webhook.
12. NetBridge updates the financial ledger.
13. The device attempts to establish internet connectivity.
14. Communication begins only after connectivity is verified.

Support the following transaction states:

- Requested.
- Eligibility verified.
- Budget reserved.
- Submitted.
- Pending.
- Delivered.
- Failed.
- Unknown.
- Refunded.
- Expired.

Never automatically repeat an uncertain purchase without reconciling the original transaction.

## 9. Incoming-call sponsorship

Develop this as a priority experimental feature.

Example:

User A has internet access.

User B has zero personal data balance but remains registered on a supported mobile network.

When User A attempts to call User B:

1. The communication application sends an authorized sponsorship request to NetBridge.
2. NetBridge checks User B's eligibility and sponsorship limits.
3. NetBridge checks whether sponsorship is necessary using available evidence.
4. NetBridge purchases a small data bundle if required.
5. The mobile operator delivers the bundle to User B.
6. User B's device establishes internet connectivity.
7. The communication application delivers the incoming call notification.
8. User B accepts the call.

Measure the time between the initial call request and successful data delivery.

Investigate whether this can work reliably before the incoming call expires.

Do not assume that an offline device will immediately reconnect after receiving a data bundle.

## 10. Outgoing-call sponsorship

Investigate how a user with zero data can initiate an outgoing call.

Evaluate:

- Toll-free USSD.
- Sponsored SMS.
- Preallocated emergency connectivity.
- Authorized Wi-Fi.
- Operator-supported bootstrap access.
- Other documented legitimate activation channels.

This is a critical research milestone.

If no reliable activation channel exists, clearly document the limitation rather than inventing a technical solution.

## 11. Central sponsorship wallet

Create an independent financial management system.

The administrator should be able to:

- View the available sponsorship budget.
- Set maximum daily expenditure.
- Set maximum monthly expenditure.
- Set maximum allocation per user.
- Configure eligible users.
- Enable or disable sponsorship.
- Configure supported operators.
- Configure approved bundle sizes.
- Suspend suspicious accounts.
- View provider balances where supported.
- Reconcile transactions.
- Export expenditure reports.

Separate simulated funds from actual provider balances.

Never display fictional funds as real available money.

## 12. Financial protection and fraud prevention

Implement:

- Verified telephone number ownership.
- Account-based allocation limits.
- Device-based abuse detection.
- Duplicate request prevention.
- Transaction idempotency.
- Allocation cooldown periods.
- Daily and monthly spending limits.
- Global emergency shutdown.
- Provider reconciliation.
- Signed webhook verification.
- Rate limiting.
- Administrative audit logs.
- Protection against automated bundle harvesting.
- Protection against unauthorized recipient changes.
- Prevention of unlimited purchase loops.

Ordinary gifted data may be consumed by unrelated applications.

Do not claim that NetBridge can restrict such data to VoiceBridge unless the provider or operator actually supports application-specific restrictions.

## 13. User dashboard

Create a clean, responsive dashboard using PCGH blue branding.

Include:

### Connectivity

- Current internet status.
- Connection type where detectable.
- Network quality.
- Latency.
- Recommended connection mode.

### Sponsored data

- Eligibility status.
- Request connectivity button.
- Allocation history.
- Sponsorship limits.
- Supported network operator.
- Transaction status.

### Communication laboratory

- Test call.
- Network profile selection.
- Live audio diagnostics.
- Data consumption measurement.
- Reconnection testing.
- Speech quality testing.

### Identity

- Registered telephone number.
- Verified account status.
- Device information.
- Connectivity preferences.
- Privacy settings.
- Sponsorship consent.

## 14. Administrator dashboard

Include:

- Registered users.
- Active devices.
- Sponsored users.
- Successful allocations.
- Failed allocations.
- Pending transactions.
- Provider performance.
- Daily sponsorship expenditure.
- Monthly sponsorship expenditure.
- Remaining sponsorship budget.
- Average data delivery time.
- Network quality statistics.
- Fraud alerts.
- Emergency sponsorship shutdown.
- System health monitoring.

## 15. Database architecture

Design secure tables for:

- Users and profiles.
- Verified telephone numbers.
- Registered devices.
- Connectivity observations.
- Sponsorship eligibility.
- Provider configurations.
- Provider product catalogues.
- Data allocation requests.
- Data allocation transactions.
- Financial ledger entries.
- Budget reservations.
- Sponsorship policies.
- Webhook events.
- Communication test sessions.
- Network diagnostics.
- Security audit logs.

Apply strict access control and Row-Level Security.

Keep provider credentials exclusively on the server.

Use atomic database operations for financial reservations and transaction reconciliation.

## 16. Future NetBridge integration API

Design a versioned API for future integration with VoiceBridge and other authorized applications.

Suggested endpoints:

- `GET /api/v1/connectivity/status`
- `GET /api/v1/sponsorship/eligibility`
- `POST /api/v1/sponsorship/request`
- `GET /api/v1/sponsorship/transactions/:id`
- `GET /api/v1/providers/catalogue`
- `POST /api/v1/diagnostics/report`
- `POST /api/v1/webhooks/:provider`

Require appropriate authentication, authorization, rate limits and idempotency keys.

Do not allow third-party applications to access private user information or initiate unlimited financial transactions.

## 17. Development phases

### Phase 1 — Technical feasibility and provider investigation

- Verify available Nigerian data APIs.
- Compare providers.
- Investigate actual micro-bundle prices.
- Investigate zero-data activation methods.
- Document commercial and technical limitations.
- Select the best candidate provider.

### Phase 2 — Independent project foundation

- Establish repository structure.
- Create frontend and backend architecture.
- Implement authentication.
- Implement dashboard foundation.
- Design database migrations.
- Establish automated testing.

### Phase 3 — Provider simulation

- Build a simulated data provider.
- Implement the allocation workflow.
- Implement transaction states.
- Implement the sponsorship ledger.
- Test duplicate requests.
- Test failed and uncertain transactions.
- Test spending limits.

Clearly label all simulated transactions.

### Phase 4 — Connectivity intelligence

- Implement network detection.
- Implement connectivity measurement.
- Implement Wi-Fi preference where supported.
- Implement connection recovery.
- Implement network diagnostics.

### Phase 5 — Real provider integration

- Integrate the selected verified provider.
- Use sandbox credentials where available.
- Implement secure authentication.
- Implement transaction verification.
- Implement webhook processing.
- Implement reconciliation.

Do not purchase real data without explicit financial authorization.

### Phase 6 — Zero-data activation laboratory

- Test incoming-call-triggered sponsorship.
- Investigate outgoing-call activation.
- Test preallocated data.
- Investigate toll-free USSD and SMS.
- Measure data delivery and reconnection times.
- Document successful and unsuccessful methods.

### Phase 7 — Ultra-low-bandwidth communication laboratory

- Implement experimental audio profiles.
- Test controlled bandwidth restrictions.
- Test packet loss and jitter.
- Test network switching.
- Measure speech intelligibility.
- Measure actual data consumption.

### Phase 8 — Security and financial protection

- Verify authentication and authorization.
- Test cross-account isolation.
- Test spending limits.
- Test duplicate transactions.
- Test webhook replay protection.
- Test provider failure handling.
- Test emergency shutdown.
- Conduct dependency and security reviews.

### Phase 9 — Physical proof of concept

Conduct controlled experiments using two physical smartphones.

Test cases:

- Both phones have normal internet.
- Recipient has zero data balance.
- Caller has zero data balance.
- Both phones have zero data balance.
- Weak mobile internet.
- Wi-Fi to mobile network switching.
- Failed data allocation.
- Delayed data allocation.
- Repeated sponsorship requests.
- Data allocation followed by successful voice communication.

Disable Wi-Fi during cellular-only tests.

Verify actual data balances and provider transaction records.

Distinguish zero personal data balance from completely unavailable network coverage.

### Phase 10 — Scalability and commercial feasibility

Model:

- 100 users.
- 1,000 users.
- 10,000 users.
- 100,000 users.
- 500,000 users.
- 1 million users.

Distinguish registered users, daily active users and concurrent users.

Calculate:

- Data sponsorship expenditure.
- Infrastructure expenditure.
- Provider transaction charges.
- Average cost per sponsored call.
- Average cost per active user.
- Monthly operating expenditure.
- Sustainable sponsorship limits.
- Potential subscription pricing.

Do not assume that one ordinary annual internet subscription can support all users.

### Phase 11 — Preview deployment

Deploy the independent NetBridge MVP to a preview environment.

Verify:

- Authentication.
- User dashboard.
- Administrator dashboard.
- Simulated allocation.
- Network diagnostics.
- Budget controls.
- Provider integration status.
- Security controls.

Return a verified preview link.

### Phase 12 — Future VoiceBridge integration

Do not execute this phase without separate approval.

Prepare a documented integration architecture showing how VoiceBridge can securely request connectivity sponsorship from NetBridge.

Preserve all existing VoiceBridge calling functionality.

## 18. Physical acceptance criteria

The primary proof of concept is successful when:

1. A registered recipient has zero personal mobile data balance.
2. Wi-Fi is disabled on the recipient's phone.
3. An authorized NetBridge server request purchases a data bundle.
4. The mobile operator successfully delivers the bundle.
5. The recipient establishes mobile internet connectivity.
6. A real two-way voice call is successfully completed.
7. The recipient's personal airtime is not charged for the sponsored allocation or internet-based call.
8. The actual cost is recorded against PCGH's sponsorship budget.
9. Duplicate or unauthorized requests are rejected.

Outgoing zero-data activation must be tested and reported as a separate milestone.

Do not claim that either milestone has succeeded without physical evidence.

## 19. Development restrictions

- Do not modify existing PCGH applications.
- Do not deploy to production.
- Do not purchase paid subscriptions.
- Do not initiate real financial transactions without approval.
- Do not expose credentials.
- Do not bypass telecommunications billing systems.
- Do not exploit unauthorized network access.
- Do not fabricate provider capabilities.
- Do not fabricate test results.
- Do not introduce unnecessary infrastructure.
- Do not claim worldwide zero-data connectivity without evidence.

## 20. Required documentation

Maintain:

- `README.md`
- `NETBRIDGE-ARCHITECTURE.md`
- `PROVIDER-RESEARCH.md`
- `ZERO-DATA-ACTIVATION.md`
- `NETWORK-OPTIMIZATION.md`
- `SPONSORSHIP-ECONOMICS.md`
- `SECURITY.md`
- `TEST-REPORT.md`
- `DEVELOPMENT-STATUS.md`
- `OUTSTANDING.md`
- `DEPLOYMENT.md`

## 21. Instructions to the development agent

Begin with technical feasibility research and actual provider documentation.

Proceed with independent project development, simulated provider implementation, connectivity intelligence, dashboards, automated tests and preview deployment wherever safely possible.

Do not stop after producing another development plan.

If you encounter a blocker, document it and continue with independent tasks that do not depend on that blocker.

Stop only when further progress requires:

- Financial authorization.
- Unavailable credentials.
- External provider registration.
- Telecommunications operator approval.
- Physical-device access.
- Potentially destructive infrastructure changes.

Return exact instructions for any manual steps required.

## 22. Final deliverables

Return:

1. Verified technical feasibility findings.
2. Recommended data provider.
3. Actual provider pricing where available.
4. Independent project repository.
5. Completed system architecture.
6. Implemented features.
7. Automated test results.
8. Security verification results.
9. Verified preview deployment link.
10. Physical testing instructions.
11. Outstanding technical and commercial limitations.
12. Recommended next development milestone.

Begin PCGH NetBridge development now, prioritizing a functional, financially controlled proof of concept over unsupported claims of universal connectivity.
