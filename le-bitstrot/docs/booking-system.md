# Website bookings and staff approval

Implemented on `feature/reservation-system`; pushing this branch does not deploy
the public website. No real WhatsApp message has been sent during development.

## Activate on the Supabase project

1. The first migration (`001_staff_tables.sql`) must already have been run.
   In SQL Editor run `supabase/migrations/20261207195138_reservation_requests.sql`
   once. Then run `supabase/migrations/20261208025602_manager_table_availability.sql`
   once to link customer choices directly to the manager's saved table states.
   The migrations add booking settings, reservations, overlap constraints, restricted
   RPCs and the confirmation queue. It preserves the seven existing tables and
   approved staff memberships. Do not rerun the first migration.
2. Create a Cloudflare Turnstile widget for the website hostname and your local
   testing hostname if needed. Set `VITE_TURNSTILE_SITE_KEY` in `.env.local` and
   the matching GitHub Actions repository variable for production builds.
   Store `TURNSTILE_SECRET_KEY` only in Supabase Edge Function secrets.
3. Set the Supabase Edge secret `SITE_ORIGINS` to a comma-separated list of exact
   allowed origins, for example
   `https://raposoyuri94-star.github.io,http://127.0.0.1:5173,http://localhost:5173`.
   Do not include `/Le-Bistrot/` in an origin. Remove local origins when no longer
   needed. The public booking function requires a valid Turnstile token with the
   `booking` action and a hostname matching the request origin to accept a write.
4. With authorized CLI access, link the project and deploy the `booking` and
   `staff-reservations` Edge Functions from the `le-bitstrot` folder. Commands:

   ```sh
   npx supabase link --project-ref joweowrsmhjpofcwvlih
   npx supabase functions deploy booking
   npx supabase functions deploy staff-reservations
   ```

   The checked-in config makes `booking` public (its own validation and bot
   protection are mandatory) and keeps `staff-reservations` JWT-protected. The
   staff function additionally verifies the user with Auth and checks the staff
   membership table. Supabase injects the service-role credential into Edge
   Functions; it is never placed in a browser variable or repository file.
5. Restart Vite, submit a test request, and open `staff.html` in another browser
   as an approved staff member. Verify that approval, refusal, cancellation and
   overlapping requests work before using real guest data.

The developer currently has only the public publishable key. Hosted SQL changes,
function deployment, project advisors and provider integration cannot be run
without an authorized management connection. The local database and browser
tests do not establish that these hosted setup steps have happened.

## Test defaults and availability

- Seven tables with 2, 2, 4, 4, 4, 6 and 6 seats.
- Test opening hours 09:00–22:00, Africa/Maputo. Visits last 90 minutes. Requests
  may be made up to 90 days ahead. These hours are placeholders, not verified
  restaurant hours. Update `booking_settings` before real use.
- Pending requests hold the selected slot for 30 minutes or until the visit
  starts, whichever comes first. Expired holds do not appear unavailable and are
  marked expired when a replacement request is submitted. Staff cannot approve
  an expired request. Staff UI also derives expired state from the hold time.
- The exclusion constraint prevents overlapping pending/approved bookings for
  the same table. Adjacent visits are allowed. Refusal/cancellation frees a slot.
- Only a table marked available by staff can be chosen. Occupied, manually
  reserved and unavailable tables remain blocked for all dates until staff
  mark them available again. Scheduled bookings do not automatically
  mark physical tables occupied or available.
- Customer availability refreshes every five seconds and when the tab regains
  focus. Changing a table to unavailable clears an unsubmitted selection.
  Final availability and capacity are
  checked inside the database transaction when saving. Repeated requests with
  the same opaque ID and identical payload return the existing result instead
  of inserting twice. Editing creates a fresh request ID.
- Guests have no direct table/guest-data access. The public function returns only
  table numbers, capacities, availability and the submitter's opaque receipt.
  Staff read guest data through RLS and can change only reservation status.
- Staff lists up to 200 bookings starting from yesterday, ordered by start time;
  this first interface is not a full booking archive or a floor-plan editor.

## WhatsApp after approval

Configure Meta WhatsApp Cloud API secrets in Supabase:

- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_GRAPH_VERSION` (a supported version from your Meta app)
- `WHATSAPP_TEMPLATE_NAME`
- `WHATSAPP_TEMPLATE_LANGUAGE` (the exact approved template locale)

Use an approved utility template with four positional body variables in this
order: date, time, table number, party size. Suggested Portuguese wording:

> A sua reserva no Le Bistrot está confirmada! Data: {{1}}, às {{2}}.
> Mesa {{3}} · {{4}} pessoas. Até breve!

No text is sent while pending. Approval queues one confirmation atomically only
if the guest opted in, then the staff function attempts sending. Missing provider
credentials leave the queue untouched and explicitly tell staff to contact the
customer. Staff may use “Enviar confirmação em fila” after configuration. No
automatic timer/worker has been deployed to drain the queue.

An atomic claim prevents duplicate simultaneous sends and blocks cancellation
while the send is in progress. A provider success is shown as “accepted”, never
as proof of delivery. Delivery/read webhooks are not implemented. Ambiguous
timeouts, crashed sends and rejected messages require staff investigation;
automatic retries are deliberately disabled because the provider may already
have accepted the message. Refusals/cancellations do not send WhatsApp messages
in this version; staff must contact the customer. Cancelling an approved booking
does not retract an already accepted confirmation.

## Verification

```sh
npm run build
node --test tests/analytics.test.mjs tests/reservation.test.mjs tests/bookings-db.test.mjs tests/booking-edge.test.mjs
```

The embedded PostgreSQL tests execute both migrations with simulated Supabase
roles and Auth UID, and check access, capacity, overlap, expiry, idempotency,
approval and notification claims. They use actual PostgreSQL semantics rather
than a mocked SQL parser. They do not simulate multi-connection transaction timing.

For browser tests, start Vite on port 5174 with any non-empty test
`VITE_TURNSTILE_SITE_KEY` and the configured local Supabase URL/key, then run:

```sh
npx playwright test --config tests/playwright.config.ts
```

These headless Edge tests intercept the API and Turnstile scripts. They exercise
customer selection/submission and staff approval without writing live bookings
or sending messages. They are separate from a real provider integration test.

Before launch the restaurant must confirm hours, duration, approval response
times and a data-retention/deletion procedure. Automatic retention deletion,
customer self-service cancellation, waitlists and table combinations are not
included in this version.

References: [Supabase Edge secrets](https://supabase.com/docs/guides/functions/secrets),
[Turnstile validation](https://developers.cloudflare.com/turnstile/get-started/),
[WhatsApp template requests](https://www.postman.com/meta/whatsapp-business-platform/request/o65u5m5/send-message-template-text).
