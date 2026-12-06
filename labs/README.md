# NetBridge offline labs

These tools run independently of the Next.js server. Their tests use synthetic fixtures. The provider adapter requires an injected fixture transport and is excluded from the app. The example webhook signing scheme and in-memory replay guard illustrate policy only. They are not used by any endpoint.

- `provider-contract` covers VTpass sandbox request shape and original-reference status handling. Credentials and provider contract verification remain pending.
- `activation` and `voicebridge` cover offline bootstrap, consent, existing allocations and call admission decisions. No integration or carrier calls run.
- `audio` covers adaptation policy and transport counter interpretation. It does not instantiate WebRTC or measure audio quality.
- `security` covers example authorization and signing decisions. PostgreSQL implements the durable simulation constraints separately.
- `acceptance` contains the two-phone procedure and redacted evidence template. A validation result only describes field completeness.
- `commercial` contains the illustrative offline Python model, with no billing integration.

Run `npm run test:labs` and `python3 -B -m unittest discover -s labs/commercial` from the repository root.
