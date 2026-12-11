# Communication Operations release

The project owner reported that the physical Audio Laboratory passed two-way
audio with about 0.33 s estimated delay. Server sync and administrator sign-in
also passed. Paused call activation blocked ordinary invitations. These are
operator observations from before this release.

## Controls and boundaries

Use [Communication Operations](/admin/communication) for read-only operational
diagnostics, ordinary-call resumption and suspension. Emergency shutdown is
still in Financial controls. The standalone Audio Laboratory is unchanged.

- Both the action and direct HTTP route verify confirmed administrator
  identity and AAL2. The route checks the exact configured origin and accepts
  only an operation header and the resume revision from the protected page.
- The authenticated database RPC independently checks confirmed server-side
  administrator metadata and JWT assurance. Anonymous and service roles have
  no execute grant. The RPC records identity, timestamp, action, previous and
  new pause state, revision and outcome for each authorized database mutation
  attempt. App-level denials before the RPC do not write audit rows.
- Resumption uses the same wallet-row lock as suspension and emergency
  shutdown. A stale resume cannot override an intervening shutdown, even when
  the system was already paused. Resumption changes only the communication
  pause field and its revision. The wallet, reservation API and VTpass
  database switches must already be off. The existing Preview application
  write guard remains in force. Suspension closes active invitations under
  the existing managed-call trigger.
- The application verifies a managed SFU API call before resuming. The RPC
  separately requires the cleanup worker to have reported a successful
  reconciliation in the preceding 20 seconds. Only the dedicated worker
  holding its own live lease may report health. A worker error clears the
  heartbeat where possible, otherwise it expires. This is a readiness check
  at resume time, not ongoing automatic suspension. The worker and app must
  use the same approved database and SFU.
- Incoming ringing invitations can be declined. Decline closes the invitation
  using the existing authorized cancellation transition.

## Hosted readiness

Authorized read-only verification confirmed the 11 applied migrations, 25
RLS-enabled NetBridge tables, paused calling and disabled financial switches.
The corrected recovery procedure reproduced all 16 baseline routine ACLs in
the isolated rehearsal. The
[ordinary-calling review evidence](supabase/review/ORDINARY-CALL-READINESS.md)
records the migration rehearsal, ACL comparison and remaining rollout gates.

The minimum candidate order after that verification and approval is:

1. `20261206210000_managed_call_rooms.sql` for the pause trigger and cleanup role.
2. `20261207210000_call_room_provisioning.sql` for participant room claims and the lease.
3. `20261209210000_ordinary_call_operations.sql` for the health RPC, revision,
   administrator operations and audit details.

Phase 5B isolated sandbox acceptance and Phase 6 automatic simulation
allocation are separate candidates. The minimum ordinary-call path requires
neither. Keep them out of any ordinary-calling rollout and leave all hosted
financial and activation settings untouched until explicit authorization.
Keep the candidates out of linked staging until rollout is authorized. The
review evidence records both the original and corrected migration hashes.

Before authorized rollout, confirm the independent project, freeze rollout
traffic, verify a readable backup and a tested recovery procedure, and record
the current pause and financial states. After separate approval, validate
the candidate hashes. Run `managed-call-security.sql` after provisioning and
`ordinary-call-control-security.sql` after ordinary-call operations, with the
dedicated cleanup login. Verify the worker's restricted role, heartbeat and SFU identity. Test
terminal-room removal and repeat the no-spend checks. Restore only in the
authorized recovery environment if rollout fails. The disposable rehearsal
checks both the minimum path and the full candidate chain with restoration of
the 25-table baseline.

## Physical acceptance handoff

1. Open the protected Preview and sign in with the approved administrator.
   Complete MFA. Confirm the page reports configured managed media, a recent
   successful cleanup check and disabled financial switches.
2. Once the hosted rollout and the trial are explicitly authorized, select
   **Resume ordinary calls**. Confirm only ordinary calling is enabled.
3. With two approved accounts on separate physical devices and existing
   Wi-Fi or mobile internet, send an invitation, accept it and open the Audio
   Laboratory for that call. Record two-way audibility, delay and recovery
   upon a short interruption. Also test a declined and an expired invitation.
4. Suspend ordinary calls. Verify the current call ends on both devices and
   that the old invitation cannot rejoin. Confirm wallet, reservation,
   automatic allocation and provider writes remain disabled. Record the
   commit, timestamps and outcomes without credentials or personal data.

[Protected Communication Operations](https://pcgh-netbridge-git-feat-netbr-956d91-pcgrowthhub-2263s-projects.vercel.app/admin/communication) ·
[Draft PR checks](https://github.com/PCGHub/NetBridge/pull/1/checks)
