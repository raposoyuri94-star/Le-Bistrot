# Security review and merge readiness

Reviewed the reservation-system branch, Supabase policies/functions, public
API behavior, dependency audit, secret-file history and GitHub deployment
configuration. This is a code/configuration review with automated tests, not a
penetration test or a promise that no vulnerabilities exist.

## Verified protections and fixes

- Public account signup is disabled. Staff accounts must be provisioned by an
  administrator, and login alone does not grant staff membership.
- RLS protects guest data, table writes and menu edits. Public clients can read
  active menu entries and obtain availability through the validated API.
- Booking submission verifies Turnstile server-side, including hostname/action.
  Origins are allowlisted; CORS is not treated as a replacement for authentication.
- Staff functions verify the user's JWT with Auth and check staff membership.
  Service and Google credentials are server-only. Publishable frontend keys are
  intentionally public and do not grant administrative access.
- Database constraints prevent overlapping bookings. Stale updates cannot
  silently overwrite newer edits. Message claims prevent duplicate simultaneous
  sends; uncertain message outcomes are not retried automatically.
- Request bodies are bounded while streaming, before parsing, rather than after
  buffering arbitrary amounts of input. No tokens, private keys or guest fields
  are written to the new verification diagnostics.
- The automatic RLS event-trigger helper no longer grants client EXECUTE rights.
  The security migration preserves its owner/event-trigger behavior.
- No sensitive `.env` or downloaded Google credential file was found in tracked
  history. The Google key in Downloads remains outside this repository; keep it
  private. Removing a leaked secret from the latest commit would not be enough
  if a secret were ever exposed: revoke/rotate it.
- Obsolete WhatsApp enquiry-building helpers were removed from this branch;
  the separate Le-Bistrot-before repository retains the standalone WhatsApp site.

## Remaining limitations

The Supabase leaked-password protection advisor may remain enabled as a warning
because the feature requires Pro or above. No paid plan was enabled. Use strong,
unique staff passwords and enable account MFA where available. This application
does not yet enforce a staff MFA flow of its own.

Turnstile is not a complete abuse/rate-limiting service. A malicious visitor who
passes challenges can still submit nuisance requests, and availability reads
have no application-specific per-IP throttle. Monitor usage before opening a
public production restaurant service; consider additional rate limits for real
traffic. Password/login rate limits are provided by Supabase Auth.

Staff sessions persist on their devices; sign out on shared devices. There is
no automatic retention deletion. Agree retention, operating hours, approval
deadlines and cancellation processes before real guests use the service.

WhatsApp sending and the private GA4 report require their provider settings.
Website confirmation and menu management do not depend on those optional
integrations. The physical table status remains a manual staff responsibility.

## Merge/deployment

The original `main` analytics release was integrated into the feature branch
and conflicts were resolved there. Keep `main` unchanged until merging is
explicitly requested. Before merging, the production build, database/API tests,
browser booking/menu flows and Edge Function type checks must pass. GitHub
Actions needs the four public frontend configuration variables documented in
`.env.example`. Secrets must never be passed as `VITE_` build variables.

References: [Supabase password security](https://supabase.com/docs/guides/auth/password-security),
[Supabase advisors](https://supabase.com/docs/guides/observability/advisors).
