# Project guides

- [Bookings](booking-system.md): customer requests, availability, approval and WhatsApp configuration.
- [Staff dashboard](staff-system.md): staff login, membership and table management.
- [Menu management](menu-management.md): add/edit/hide dishes and change prices.
- [Analytics](analytics.md): GA4 tracking, consent and private reports.
- [Security review](security-review.md): verified protections, remaining limits and merge readiness.
- [Photo production notes](archive/PHOTO-EDITING.md): historical asset-production instructions.

The application is in `src`, static website assets in `public`, database
migrations and server functions in `supabase`, and checks in `tests`.
Generated builds, browser screenshots, installed dependencies and local secrets
are excluded from Git. The agent skills installed for this project remain in
the repository's `.agents` directory; they are development instructions and
are not included in the deployed website.
