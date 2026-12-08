# Le-Bitstrot

A responsive restaurant concept built with React, TypeScript, and Vite.

## Run locally

```sh
npm install
npm run dev
```

## Production build

```sh
npm run build
npm run preview
```

The site includes a full-bleed photographic hero, responsive navigation, menu course tabs, a separate photo gallery, and a keyboard-accessible reservation enquiry flow in Portuguese. Menu items and prices remain illustrative.

## Reservations

The separate staff dashboard is at `staff.html`. See
[staff setup](docs/staff-system.md) for private login and shared table status,
and [analytics setup](docs/analytics.md) for visitor tracking and GA4 reports in
the staff dashboard. Neither backend is connected until the owner configures
the relevant services.

Use the dashboard's **Menu** view to add/edit dishes, prices and visibility.
The [documentation index](docs/README.md) links the setup guides and the
[security review](docs/security-review.md). Public signup is disabled; staff
accounts are provisioned by the owner and must have a staff membership.

Customers select a date, time, party size and available table, then enter their contact details and submit a pending request on the website. Staff approve, decline or cancel requests privately. An approved request queues a WhatsApp confirmation when the guest has opted in. Sending requires configured Meta credentials and a message template. See [booking setup](docs/booking-system.md) for the required migration, Edge Functions, bot protection and test defaults.

Date validation and booking display use Mozambique time (`Africa/Maputo`). Test settings use 90-minute visits, 30-minute approval holds and opening hours of 09:00–22:00; confirm these with the restaurant before real use. Physical occupancy is maintained manually by staff and is separate from scheduled reservations.

Run the reservation validation tests with:

```sh
node --test tests/reservation.test.mjs tests/analytics.test.mjs tests/bookings-db.test.mjs tests/booking-edge.test.mjs
```

Fonts load from Google Fonts. The booking review uses Cloudflare Turnstile after configuration. Production build, database/security tests and mocked mobile customer/desktop staff browser flows were verified. Live hosted function deployment and WhatsApp delivery still require owner configuration.
