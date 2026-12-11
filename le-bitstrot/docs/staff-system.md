# Private staff table board

Work is isolated on `feature/reservation-system`. Open `/Le-Bistrot/staff.html`
locally. The public navbar deliberately has no staff link. Privacy is enforced
by database authorization, not by keeping the URL secret.

## Current scope

Use the header **English / Português** button to switch the staff interface.
The preference is remembered in the browser. Form values, dish names and customer
notes are preserved; categories keep their database values while their labels
are translated. Dates use the selected language and Mozambique's timezone.

If a session ends unexpectedly, the dashboard is hidden but menu drafts stay
in memory in this tab. Sign in with the same account to recover them. Signing
in with another account resets the dashboard; deliberate sign-out discards drafts
after confirmation. Closing/reloading the tab still requires saving first.
Sign-out errors are shown globally and are not cleared by table refreshes.

After signing in, the manager dashboard opens **Reservas** first. It lists
pending guest requests, with **Confirmar reserva** and **Recusar** actions.
Confirmed requests appear under **Confirmada** and can be cancelled before their
scheduled end. Refusal and cancellation require a second confirmation. The summary
counts include all pages from the rolling scheduled-start window
(since 24 hours ago). Declined and expired requests disappear from the panel and
counts 24 hours after client submission (`created_at`), without deleting records.
Confirmed requests stop counting at `ends_at` (normally start plus 90 minutes);
completed confirmations remain under **Todos** within the loaded window.
Requests refresh every five seconds and through database changes.
Requests load in stable batches and display 300 per page with Anterior/Seguinte.
Hidden archived requests do not consume display slots. Completed bookings are
read-only for cancellation in both the UI and the database trigger.
Failed WhatsApp notifications can be explicitly retried while the booking is
active, using an atomic claim. Accepted, sending and uncertain outcomes cannot
be claimed again. Timeouts and provider server errors are marked uncertain.
Apply `20261208135510_staff_workflow_safety.sql` and deploy `staff-reservations`
alongside this frontend version to enable these backend safeguards.
Apply `20261208140709_staff_recovery_and_menu_idempotency.sql` for interrupted
notification recovery. Sending claims older than two minutes are treated as
uncertain, cannot be resent and no longer block cancellation indefinitely.
The private function recovers stale claims before a staff decision or send attempt;
fresh claims continue blocking cancellation. Only service_role can call recovery.
Table-save errors remain visible after successful background reads until dismissed
with **Fechar aviso** or cleared by a successful save.
Confirmation is saved on the website even when WhatsApp is not configured;
notification status is shown separately. Use **Mesas** for physical availability
and **Estatísticas** for GA4 reports.

Seven test tables: 2, 2, 4, 4, 4, 6 and 6 seats. Staff can mark each table
available, reserved, occupied or unavailable for the current service.
Without backend configuration, an explicitly labelled in-memory demonstration
is available. It contains no real data, resets when closed or reloaded, and
does not synchronize. Demo mode is not offered when a backend is configured.

The scheduled booking flow is described in [booking-system.md](./booking-system.md).
It adds guest requests, table selection, overlap protection and staff approvals
after a second migration and function deployment. The physical table board does
not infer physical occupancy: staff must keep manual statuses current.
The table cards and totals combine these statuses with reservations in progress.
A confirmed booking or unexpired pending hold shows an otherwise available table
as reserved as soon as the request is made, when the visit is scheduled for today
(Africa/Maputo), until the visit ends. The card shows the booking time. Bookings
for later days stay in Reservas until their day starts. This is display-only: the
manual status is not changed, so customers can still book the table at other times.
Ending, declining or cancelling a booking releases this automatic indication on
the next refresh (within five seconds); manual reserved/occupied/unavailable
statuses remain until staff change them. Failure to load reservations disables
table edits and displays an unverified state instead of claiming availability.

## Connect Supabase

1. Create a Supabase project under the restaurant owner's account.
2. Run `supabase/migrations/001_staff_tables.sql` once in its SQL Editor.
3. Disable public signups in Auth settings. Create staff email/password accounts
   through the Supabase dashboard; there is no public signup in the application.
4. Copy each approved account's UUID from Authentication > Users and grant
   access in the SQL Editor:

   ```sql
   insert into public.staff_members(user_id) values ('STAFF-USER-UUID');
   ```

5. Copy `.env.example` to `.env.local`, fill in the project URL and its public
   publishable key, and restart Vite. Never put a service-role/secret key in
   browser environment variables. Production hosting needs these same two
   variables at build time. The GitHub Pages workflow reads repository Actions
   variables with these same names.
6. Sign in at `staff.html`. Approved users share database changes through
   Supabase Realtime, with a ten-second refresh as a fallback. The last successful
   refresh time is shown. Offline/error states disable edits. Concurrent writes
   use a version filter so a stale edit cannot overwrite a newer change silently.

To revoke access, delete the corresponding `staff_members` row. Sessions alone
do not grant table access. Staff membership is provisioned only by the owner;
authenticated users cannot add themselves. Table capacities are edited by the
owner in the database for now. Browser sessions persist on staff devices; sign
out on shared devices.

## Validation before real use

Build locally with `npm run build`. With a provisioned test project, verify:

- Anonymous requests cannot read or update either table.
- A signed-in non-staff account cannot read or update restaurant tables.
- A staff member can read tables and change status, but cannot change capacity,
  add tables, or grant membership.
- Two signed-in browsers receive status changes; conflicting version updates
  affect at most one row and prompt the losing editor to retry.
- Removing membership prevents subsequent reads/writes.
- Disconnecting the network surfaces stale data and disables edits.

Database policies and cross-device behavior require a real Supabase project;
they cannot be verified by the local demo.

References: [Supabase Auth](https://supabase.com/docs/guides/auth),
[Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Management usability and regressions

The staff interface is Portuguese-only, with compact navigation for reservations, tables, analytics, and menu editing. Reservation retention details are available under expandable help. Unchanged dishes have their save action disabled.

Menu creation retries reuse the same ID. If a previous response was lost and the operator edits the draft, the retry saves the latest draft only when the recovered dish still matches the first creation attempt and version. A changed dish produces a conflict message and retains the local draft. Table refreshes retain newer locally saved versions instead of briefly reverting the displayed state.

Browser regressions cover both failure paths, Portuguese labels, unsaved edits across tabs and session recovery, reservation confirmation, and mobile overflow. Requests are mocked; these checks do not exercise a live production database or WhatsApp delivery.

Menu refresh waits for pending menu writes. Sign-out and the browser navigation warning cover pending menu, table, and reservation writes, so leaving an editor cannot silently hide an ongoing operation. Returning to the same account retries a failed initial menu load without remounting successfully loaded editors or discarding drafts.

Menu creation and editing share a write-recovery routine. An uncertain write records its exact payload and expected version. On retry, the client reconciles that attempt before saving newer draft edits; a conflicting version retains the draft and requests review. Repeated lost responses follow the same checks. Menu and table save requests have 15-second deadlines; reservation decisions have a 30-second deadline. A timed-out write may still have reached the server, so retries reconcile state rather than treating timeout as proof of failure. Table refresh timestamps use Africa/Maputo regardless of device timezone.
