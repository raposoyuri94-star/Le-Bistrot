# GA4 traffic, behavior and conversion tracking

Public pages send analytics only in production builds with a valid
`VITE_GA4_MEASUREMENT_ID` and after the visitor accepts analysis. No Google tag
is requested before acceptance. Preferences can be changed with the fixed
“Preferências de análise” button. Declining prevents tracking; withdrawing
disables collection and clears accessible GA cookies. Development visits are
excluded. The staff entry point does not import public tracking.

Form values, names, phone numbers, notes, reservation dates and WhatsApp URLs
are never event properties. Page URLs omit query strings and fragments; referrers
are reduced to their origin. As a result UTM campaign parameters are not retained.
No advertising features, session recordings or heatmaps are enabled.

## Google Analytics setup

1. Create a GA4 property at https://analytics.google.com/ and add a Web data
   stream for the public site. Copy the Measurement ID, which starts with `G-`.
2. Turn **Enhanced measurement OFF** for that stream, including automatic form,
   outbound link and history tracking. The application sends its own safe events
   and pageviews. Do not install a second tag through GTM or HTML snippets.
3. Set `VITE_GA4_MEASUREMENT_ID=G-YOUR-ID` in `.env.local`. For GitHub Pages, add
   the same named repository variable under Settings > Secrets and variables >
   Actions > Variables. The deployment workflow now passes it to the build.
4. Run `npm run build` and `npm run preview`, accept analysis, and check GA4
   Realtime and browser network requests. Reject on a fresh browser profile to
   verify no Google Analytics requests. Blocking extensions may suppress data.
5. In GA4 Admin > Events, use `reservation_review` as an interim key event if
   desired. This means reviewed enquiry, never an approved booking.

Events: `reservation_open`, `reservation_start`, `reservation_review`, `reservation_submitted`,
`reservation_whatsapp_handoff`, `reservation_copy`, `menu_category`, `gallery_open`,
`instagram_click`, `scroll_depth`. Scroll milestones are 25/50/75/100% once per
page. Only fixed menu categories and scroll percentages are event properties.
Event totals count repeated actions; the dashboard conversion proxy uses sessions
with a reviewed enquiry divided by all public-site sessions over the same period.

`reservation_submitted` is emitted only after a successful database response for
a pending request. The staff report shows sessions containing this event divided
by all public-site sessions. Use it as a GA4 key event for submitted requests,
not confirmed reservations. Approval is a staff/database action and is not sent
to visitor GA4. Legacy WhatsApp handoff/copy events may appear in historical data;
the new booking form does not emit them.

## Reports inside the private staff dashboard

`staff.html` shows report loading, disconnected, empty and populated states.
The demonstration does not invent traffic numbers. Real reports require:

1. Complete the Supabase setup in [staff-system.md](./staff-system.md).
2. Enable **Google Analytics Data API** in a Google Cloud project. Create a service
   account, grant its email **Viewer** access in GA4 Property Access Management,
   and obtain a JSON key. Keep that file outside the repository.
3. In Supabase Edge Function secrets, configure:

   - `GA4_SERVICE_ACCOUNT_JSON`: the complete service-account JSON, server only.
   - `GA4_PROPERTY_ID`: numeric property ID, not the `G-` Measurement ID.
   - `GA4_HOSTNAME`: `raposoyuri94-star.github.io` (or the deployed custom domain).
   - `GA4_PATH_PREFIX`: `/Le-Bistrot/`.
   - `SITE_ORIGIN`: `https://raposoyuri94-star.github.io` (origin without path).

4. From `le-bitstrot`, link the Supabase CLI to the project and deploy
   `supabase functions deploy staff-analytics`. The function checks the caller's
   JWT with Auth and checks approved staff membership using RLS before contacting
   Google. It never accepts a client-selected property or returns credentials.
   Supabase provides `SUPABASE_URL` and `SUPABASE_ANON_KEY` to Edge Functions.
5. Sign in as approved staff and press “Atualizar relatório”. Reports cover the
   previous seven complete dates in the GA4 property's timezone, filtered to this
   site's hostname and path. They include active users, sessions, pageviews,
   engagement rate, behavioral events, reviewed-enquiry session rate and top pages.
   Reports are processed analytics, not a live occupancy view. GA processing,
   thresholds, consent and ad blockers affect completeness.

Never put the Google service-account JSON, a Supabase service-role key, or a
Google API access token in any `VITE_` variable. Build success cannot verify a
real report without the accounts and deployed function. Before launch test
unauthenticated, non-staff and staff access, consent behavior, report totals
against GA4, and the production browser requests.

References: [Google tag configuration](https://developers.google.com/analytics/devguides/collection/ga4/reference/config),
[Basic consent](https://developers.google.com/tag-platform/security/guides/consent?consentmode=basic),
[GA4 reports](https://developers.google.com/analytics/devguides/reporting/data/v1/basics),
[Supabase function authentication](https://supabase.com/docs/guides/functions/auth).
