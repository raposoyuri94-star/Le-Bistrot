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

Customers enter their name, telephone number, requested date/time, party size and optional notes, then review the details. The WhatsApp button opens a prefilled conversation with the user-provided recipient, +1 385 560 5576. The customer sends the message in WhatsApp; the website does not send messages automatically or confirm a table. Requests require a reply from the restaurant. A copyable message is available if WhatsApp cannot open. No customer details are stored by the website.

The recipient is configured in `src/reservation.ts`. Date validation uses Mozambique time (`Africa/Maputo`). Opening hours and live table availability are not configured, so times are requests subject to confirmation.

Run the reservation validation tests with:

```sh
node --test tests/reservation.test.mjs
```

Photography loads from Unsplash and fonts from Google Fonts; an internet connection is needed for these assets. Production build and TypeScript validation passed. Browser visual verification was unavailable in the build environment.
