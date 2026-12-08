# Menu items and prices

In the private dashboard open **Conteúdo → Menu e preços**. Authorized staff can
add a dish, edit its name, description, category and price in MZN, and hide or
show it publicly. Save each item separately. Hiding preserves the record.
Website images are unchanged and there are no upload controls or storage setup.

Run `supabase/migrations/20261208033631_editable_website_content.sql` once in the
Supabase SQL Editor to create `menu_items`, seed the nine existing dishes and
install access policies. Use the current menu-only file, which supersedes the
earlier unexecuted image-editor draft. If that earlier draft was run manually,
its unused image/price tables are not used or deleted by this migration.

Public pages fetch active menu items every 15 seconds and when regaining focus.
Names, descriptions, categories and prices all come from the same database.
Saved changes do not require a rebuild. Initial database setup and deploying
this frontend version are still required. A missing connection never enables
unauthorized editing. Only staff members can insert/update; guests can only
read active dishes. Version filters prevent a stale save from overwriting a
newer edit. Prices support two decimal places. The three existing categories
remain Entradas, Pratos principais and Sobremesas.

The existing photographs, gallery and highlights continue using repository
assets. No image bucket, file upload policy or external image URL was added.

Validation: production TypeScript/build, five isolated PostgreSQL access and
visibility checks (`tests/content-db.test.mjs`), browser editor/public-menu
integration and a successful public API read of the nine seeded items.
Project security advisors reported existing warnings for the automatic RLS
helper and disabled Auth leaked-password protection; none identified the new
menu table or its access policies. These settings were outside the menu change.
