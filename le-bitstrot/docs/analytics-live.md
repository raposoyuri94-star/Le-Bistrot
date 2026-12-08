# Live website analytics

GA4 is configured by the GitHub Actions repository variable
`VITE_GA4_MEASUREMENT_ID`, currently `G-4DCW7J2G7E`.

The production build loads Google Analytics only after a visitor accepts
analysis. Visitors can change their choice with “Preferências de análise”.
Development visits are excluded. Keep Enhanced measurement disabled in the
GA4 web stream, because application code sends its own pageviews and events.

Events cover reservation form opens, starts, reviews, WhatsApp handoffs, copied
requests, menu categories, gallery opens, Instagram clicks and scroll milestones.
The existing WhatsApp booking flow is retained. Handoffs measure a link click,
not a delivered message or a confirmed reservation.

No form-field values or full outbound URLs are sent as analytics parameters.
Page locations omit query strings/fragments; referrers include only their origin.
This also removes UTM campaign attribution. Advertising features are disabled.

In Google Analytics, use Realtime to check a production visit after acceptance.
Standard reports may take time to process. Rejecting analysis or using a blocker
can exclude visits. The separate `feature/reservation-system` branch contains
the private staff reporting and scheduled-booking implementation; it is not
part of this analytics-only public release.

Validation: `npm run build` and
`node --test tests/analytics.test.mjs tests/reservation.test.mjs`.
