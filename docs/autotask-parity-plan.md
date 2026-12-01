# Taskora — Autotask parity plan

Goal: make Taskora feel like Autotask PSA — dense, structured, every record linked to every
related record, one consistent record layout — without losing or rewriting any existing data.

Ground rules for all phases

- **Additive only.** Migrations add tables and nullable/defaulted columns. Nothing is dropped,
  renamed or rewritten. Existing ticket numbers, URLs and e-mail threading keep working.
- **Small commits per feature**, pushed to `main`, each with tests; lint, type-check and tests
  green before every push.
- Every new page is checked at **375 px and 1280 px** (screenshots) before a step is called done.
- No credentials in plain fields: CI/company records store **links** (IT Glue URL, RMM URL), never
  passwords, PINs or card data.

---

## (a) What exists today

**Stack.** npm workspaces: `apps/api` (Fastify 5, Drizzle ORM, PostgreSQL — PGlite in tests,
migrations generated with `drizzle-kit`), `apps/web` (React 19, Vite, react-router, TanStack
Query, TanStack Table, Tailwind v4 with tokens in `index.css`), `packages/shared` (Zod schemas,
enums, permissions). Worker process with a Postgres job queue. 27 API test files (Vitest), web unit
tests, one Playwright spec.

**Routing.** Record URLs use numeric ids: `/tickets/:id`, `/companies/:id`, `/contacts/:id`,
`/assets/:id`. Tickets open by default in a **pop-up window** (`/t/:id`, `lib/open-ticket.tsx`,
user/org setting).

**Layout & styling.** Dark sidebar + 48 px header. Inter 14 px. Primary colour indigo `#4f46e5`,
background `#f6f7f9`, border `#e2e6ec`, components mostly `rounded-md` (6 px). Dates:
`20 Nov 2026` / `dd/MM/yyyy` (org setting) + 24 h time; relative time is a separate helper.

**Shared UI.** Button, Input/Select/Textarea/Checkbox, Card, Badge, Skeleton, EmptyState, Avatar,
Field, Stat, Dialog, DropdownMenu, Tabs, Tooltip, Popover, DataTable (server sort + pagination,
row selection, phone card layout — no filter row or column chooser), PageHeader, FormField,
EntityPicker (single), Status/Priority/SLA badges, charts.

**Ticket detail** (`pages/tickets/detail.tsx`, 1 450 lines): number + copy, inline title,
toolbar (New note, Log time, E-mail, Start timer, Watch, More ▾ — merge, delete…), tile strip,
left aside (contact, device + Action1, classification, contract & SLA, dates, tags, watchers,
custom fields), main column (description, resolution, tabs Notes · Time · Activity · Files ·
Related · KB · custom tabs, checklist). Timer via `active_timers`.

**Other pages.** Company detail with 11 tabs (overview, contacts, locations, tickets, CIs,
contracts, projects, notes, activity, docs, reports); contact detail is thin (info card +
tickets/devices tabs); CI detail with hardware/OS/ownership/lifecycle cards, Action1/atlas/Omada
panels, tabs tickets · relations · software · files · activity. Ticket list with filters, saved
views, column picker, bulk edit; Queues overview; Dispatch (service calls per technician/day);
SLA monitor. **No kanban board, no workspace tree, no drag-and-drop.**

**Data model (relevant parts).**
- `tickets`: single `contactId`, `configurationItemId`, `assignedUserId`; queue, type, issue,
  sub-issue, status, priority, source, SLA, contract, project; due, estimate, resolution, tags,
  custom fields; SLA fields (first response due/at, resolution due, pause, breaches); resolved,
  closed, last activity.
- Number `TKA-000142` from `sequences` + `ticketPrefix` setting; inbound e-mail threads on
  `\[?PREFIX\d{4,}\]?` in the subject; CSV import parses the same pattern.
- `ticket_notes` (internal/public, kind, contact author), `ticket_events` (status/assign/field
  changes, e-mails, SLA, workflow), watchers, relations (related/duplicate/parent/child/caused
  by), checklist items, attachments (generic by entity), time entries (start/end, minutes,
  billable, work type, internal notes), expenses, service calls (many users, many tickets),
  ticket templates, recurring tickets.
- Lookups: statuses (category new/open/waiting/resolved/closed, colour, `pausesSla`), priorities
  (level, colour — no icon), queues, ticket types, issue/sub-issue types, sources, work types,
  SLA policies + targets (first response, resolution — no resolution plan), business hours,
  holidays.
- `companies`: type, active, industry, web, phone, e-mail, e-mail domains, address, parent,
  primary contact, account manager, default SLA, notes, custom fields, logo.
- `contacts`: first/last name, title, department, e-mail, phone, mobile, primary flag, location,
  notes, custom fields, portal fields, notification preferences, second mailbox.
- `configuration_items`: CI number, name, type, company, contact, location, product,
  manufacturer, model, serial, asset tag, hostname, OS, IP, MAC, CPU, RAM, storage, purchase,
  warranty, support, install date, lifecycle, last seen, source, notes, custom fields;
  `ci_relations` (typed, with source). RMM data in `action1_endpoints` (online, updates,
  vulnerabilities, reboot, last user…), Omada devices, atlas entities.
- Change history: `audit_logs` (generic, `changes` jsonb via `diff()` — **tickets only log field
  names there**) and `ticket_events.field_changed` for tickets. No per-field change log for
  companies/contacts/CIs shown in the UI.
- Demo seed (`db/seed/demo.ts`, fictional data, refuses to run in production without
  `TASKORA_ALLOW_DEMO_SEED=true`): ~50 scripted tickets, 6 companies, contacts, CIs, contracts,
  projects, time, KB, service calls, Action1 snapshot.

---

## (b) Gap list against the spec

| Area | Today | Gap |
|---|---|---|
| Design tokens | indigo primary, 6 px radius, no title bar | Utilis blue `#005AA3` brand token, `#F6F7F8` app bg, `#E3E6EA` borders, 4 px radius, record title bar, 13 px dense field pattern |
| Record layout | different layout per page | one shared layout: title bar → toolbar → alert banner → left field groups (Details/Insights) + main column → tabs with counts; quick-add icon rail |
| URLs / windows | numeric ids, ticket pop-up window by default | `/tickets/T20260101.0001` (number or id both resolve), `/companies/1042`; **no pop-ups** (default to same window; list side-drawer preview) |
| Dates | absolute *or* relative | `27/11/2026 11:18 AM (4d 3h ago)` everywhere (dd/mm/yyyy default) |
| Pills | colour only, priority name only | colour + icon + order from lookups; priorities shown as `1. Critical` (computed from level — names untouched) |
| Copy buttons | ticket number only | every ID, number, serial, title |
| Alerts | none | company + contact alerts (contact-detail / ticket-detail) as pale-yellow banners |
| Ticket numbering | `TKA-000142` | `TYYYYMMDD.NNNN` for **new** tickets (setting); old numbers kept; threading/import accept both |
| Ticket relations | single contact / CI / assignee | additional contacts, additional CIs, primary resource + role, secondary resources + roles, notify-on-note flag |
| Ticket fields | — | category chip, resolution-plan due/at, snooze (until + queue before), external ID, documentation URL, folder URL, CSAT requested/submitted, opportunity, service, work type, problem ticket, merged into, last activity by |
| Activity feed | notes + separate timeline | unified feed: notes, time entries, e-mails (from/to/cc/subject + original `.eml`), attachments, system notes; threads (reply-to), visibility internal / all staff / client, notified recipients, filter/search/sort/paginate |
| Charges | expenses only | ticket charges & expenses tab |
| Change log | ticket events + audit field names | `change_logs` (entity, field, old, new, by, at) for tickets, companies, contacts, CIs + Changes tab |
| Company fields | basic | classification, status, billing contact, short code, company number, tax fields, service-desk/invoice language, territory, extra phones, M365 tenant ID, RMM site ID, IT Glue org link, alerts; To-Dos, Alerts tab, sub-companies tab |
| Contact fields | basic | middle name, prefix, suffix, external ID, billing flag, e-mail 2/3, phone ext, alt phone, address, social URLs, opt-outs (tickets/sales/surveys), alerts; Activity/Notes/To-Dos/Alerts/Portal tabs |
| CI fields | hardware-oriented | categories domain / SSL certificate / licence / user account / cloud tenant with typed field sets, reference number/name, installed by, vendor, area, contract, service, SLA, reviewed-for-contract, rich description, RMM block (from Action1), IT Glue link; Related CIs grouped by type |
| LiveLinks | none | admin URL templates with placeholders (`{ci.rmmDeviceId}`, `{company.itglueId}`…) in a toolbar menu |
| Workspace | lists + queues page | workspace tree with live counts, grid view (filter row, row menu), board (resource swimlanes × status columns, counts, hours) |
| Tests | numbering/SLA covered partly | tests for new numbering, SLA due dates incl. resolution plan, change log |

---

## (c) Data-model migration plan (all additive)

Each block is one migration + Zod schema update + seed update.

1. **Lookups & tokens support**
   - `ticket_priorities.icon`, `ticket_statuses.icon` (nullable), `ticket_statuses.is_waiting`
     (default from `pauses_sla`), `is_complete` derived from category (no column).
   - `sla_targets.resolution_plan_minutes` (nullable).
   - `resource_roles` (id, name, hourly_rate, active, sort) — roles for primary/secondary resources.
   - `live_links` (id, name, entity_type, url_template, open_in_new_tab, active, sort).
2. **Tickets**
   - New nullable columns: `category`, `resolution_plan_due_at`, `resolution_plan_at`,
     `snoozed_until`, `queue_before_snooze_id`, `external_ticket_id`, `documentation_url`,
     `folder_url`, `csat_requested_at`, `csat_submitted_at`, `csat_score`, `opportunity_id`,
     `service_id`, `work_type_id`, `problem_ticket_id`, `merged_into_id`, `last_activity_by_id`,
     `primary_resource_role_id`, `notify_resources_on_note` (default false).
   - New tables: `ticket_contacts` (ticket, contact, added_by, at), `ticket_cis` (ticket, CI),
     `ticket_resources` (ticket, user, role) — primary stays in the existing columns, so nothing
     existing changes meaning.
   - Numbering: setting `ticketNumberFormat` = `sequential` (today, default for existing installs)
     or `dated` (`T` + `YYYYMMDD` + `.` + 4-digit per-day counter). Lookup by number in the API;
     inbound threading and CSV import accept both formats. Existing numbers are never rewritten.
3. **Activity**
   - `ticket_notes`: `reply_to_id`, `visibility` gains `all_staff` (internal ⊂ all staff ⊂
     client — existing `internal`/`public` map to internal/client), `notified_recipients` text[],
     e-mail metadata `email_from`, `email_to[]`, `email_cc[]`, `email_subject`, `eml_attachment_id`.
   - `entity_notes` (entity type + id, body, visibility, author, reply_to) for companies, contacts
     and CIs (company "activities" stay as they are and are shown in the same feed).
   - `ticket_charges` (ticket, description, quantity, unit price, billable, product/service, date).
   - `to_dos` (entity type + id, title, due, assigned to, done) for companies/contacts.
4. **Companies** — nullable columns: `classification`, `status`, `billing_contact_id`,
   `short_code`, `company_number`, `tax_id`, `tax_region`, `service_desk_language`,
   `invoice_language`, `territory`, `phone2`, `fax`, `m365_tenant_id`, `rmm_site_id`,
   `itglue_org_url`, `alert_company_detail`, `alert_ticket_detail`.
5. **Contacts** — nullable columns: `middle_name`, `name_prefix`, `name_suffix`, `external_id`,
   `is_billing_contact` (false), `email2`, `email3`, `phone_ext`, `alt_phone`, address fields,
   `linkedin_url`, `x_url`, `facebook_url`, `opt_out_tickets/sales/surveys` (false),
   `alert_contact_detail`, `alert_ticket_detail`.
6. **Configuration items** — CI categories extended (domain, ssl_certificate, licence,
   user_account, cloud_tenant) + seeded CI types; nullable columns `reference_number`,
   `reference_name`, `installed_by_id`, `vendor_company_id`, `area`, `contract_id`, `service_id`,
   `sla_id`, `reviewed_for_contract` (false), `description` (rich text), `itglue_url`,
   `rmm_device_id`; typed field sets per category as JSON schema in `ci_types.field_set`
   (values in `custom_fields`). RMM details are read from Action1/Omada/atlas, not copied.
7. **Change log** — `change_logs` (entity_type, entity_id, field, old_value, new_value,
   changed_by_id, changed_at, source) written by one helper used by every create/update of
   tickets, companies, contacts and CIs (and their relation tables). Past ticket
   `field_changed` events are shown alongside, so history starts complete.
8. **Seed** — extend the demo seed (still refused in production): tickets with 2–3 additional
   contacts, 3–4 additional CIs, secondary resources with roles, time entries, e-mails with
   recipients, system notes, attachments, charges, changes, company/contact alerts, LiveLinks.

---

## (d) Shared components to create

Design tokens first (`index.css`): `--brand #005AA3`, app background `#F6F7F8`, border
`#E3E6EA`, radius 4 px, compact type scale (13/14 px), field label/value styles; dark mode kept.

| Component | Purpose |
|---|---|
| `RecordLayout` | title bar + toolbar + alerts + left groups (Details/Insights) + main + tabs; stacks on mobile |
| `RecordTitleBar` | brand-blue bar: "Ticket – T20260101.0001 – Title (Company)" |
| `RecordToolbar` | Edit, primary action, Forward, Tools ▾ \| LiveLinks ▾, Print view |
| `QuickAddRail` | thin icon rail: time entry, note, attachment, service call, to-do |
| `AlertBanner` | pale-yellow ⚠ banner for company/contact alerts |
| `FieldGroup` | collapsible group, state remembered per user (localStorage) |
| `Field` | grey label above semibold value, label shown when empty |
| `StatusPill`, `PriorityPill` | colour + icon + `1. Critical` numbering from lookups |
| `CopyButton` | copy any ID / number / serial / title |
| `RelativeTime` | `27/11/2026 11:18 AM (4d 3h ago)` |
| `TabsWithCounts` | tabs that always show a count |
| `EntityLink` | link to any record (ticket, company, contact, CI, user, contract…) with hover card |
| `MultiEntityPicker` | chips + type-ahead + browse dialog + inline "+ create" |
| `RichTextEditor` | formatted description/resolution/notes with character counter (stored as sanitised HTML/Markdown) |
| `ActivityFeed` | unified feed, threads, filters, search, sort, pagination |
| `SlaTimeline` | bar with first response / resolution plan / resolved markers + now marker |
| `EmptyState`, `Skeleton*` | consistent empty and loading states for every list/tab |

---

## (e) Order of work (Phase 1)

Each step = one or more small commits, pushed, with a short summary to you.

1. **Foundation** — design tokens, `RelativeTime`, `CopyButton`, `Field`, `FieldGroup`, pills,
   `TabsWithCounts`, `EntityLink`, `AlertBanner`, `RecordTitleBar`, `RecordToolbar`,
   `RecordLayout`, `QuickAddRail`, skeletons/empty states. Ticket pop-up off by default (setting
   kept for those who want it).
2. **Data model** — migrations 1–7 above + Zod + API read/write + change-log helper + tests
   (numbering, SLA incl. resolution plan, change log). Seed extension.
3. **Ticket detail** on the new layout (left Details/Insights, header, description, tags, SLA
   timeline, resolution, Activity/Attachments/Charges & Expenses/Scheduled items/Changes tabs,
   toolbar incl. Accept, Forward, Tools, LiveLinks, Print view, time tracker that never
   auto-starts).
4. **Ticket create/edit form** (same layout, templates, Save / Save & Close / Save & ▾,
   multi-pickers for additional contacts, CIs and secondary resources).
5. **Company page**, 6. **Contact page**, 7. **CI page** on the same layout.
8. **Workspace & Queues** — tree with live counts, grid view, board view (resource swimlanes ×
   status columns).
9. **Change log everywhere** + Changes tabs; final pass at 375 / 1280 px with screenshots and a
   UX audit of the changed pages.

**Phase 2** (after your approval of Phase 1): service-desk dashboard, company dashboard, column
chooser + saved searches everywhere, board presets + On Deck tray with drag-to-assign, workflow
system notes, waiting-customer reminders/auto-complete, snooze with queue return, checklists in
the new layout, RMM + IT Glue in Insights.

**Server update after each push** (unchanged): `cd /opt/taskora && bash scripts/update.sh`
(backs up first, then runs the additive migrations).

### Decisions to confirm

1. **Brand colour** — `#005AA3` for title bars *and* primary buttons (replaces the indigo app-wide,
   including the client portal)?
2. **Ticket numbers** — switch new tickets to `TYYYYMMDD.NNNN` (old `TKA-…` numbers stay and keep
   working), or keep `TKA-` numbering?
3. **Pop-up ticket windows** — remove the option entirely, or keep it as an opt-in user preference
   (default off)?
4. **Rich text** — store descriptions/notes as sanitised HTML (true rich text, editor toolbar) or
   keep Markdown with a formatting toolbar (simpler, e-mail friendly)?
