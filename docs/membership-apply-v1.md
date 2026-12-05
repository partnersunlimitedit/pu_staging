# Public membership Apply form (v1) — TEST only

Applied only to TEST project **pu2** (`vcugotjdsurpbntuxgcf`, ap-southeast-2).
Do **not** apply this SQL, bucket, or Edge Function to LIVE (`dopczkttxflbvlizctrl`).

## What shipped

The on-site form follows the current Partners Unlimited application questions (same section headings, wording, Terms & Conditions, and declarations). The typo “OORDINATOR” is corrected to “COORDINATOR” on the site only.

The form lives on the public [Apply page](../apply.html). The [Membership page](../membership.html) keeps the dues, country caps, ethics, and other rules, with a Get Started button that opens the Apply page. Home and other Join Us links still go to Membership first, so applicants see the rules before they apply. After a successful submit, the confirmation stays on the Apply page. Bookmarked Membership URLs that pointed at the old in-page form (for example `#membership-apply-form` or an `#apply-…` field) redirect to the Apply page. `#apply` on Membership stays on that page and scrolls to the Get Started panel.

The form is public: no PU login, no Google account, and no invite before applying. Self sign-up stays off. On submit, a **Pending** member is created. No Auth user is created. The company does not appear in the public directory until an admin sets status to **Active**.

## Public apply path

The browser never calls `admin_insert_member`. It posts to the `apply-membership` Edge Function with the existing staging publishable/anon key only.

That function (JWT verification off, because applicants are not signed in) uses the service role — stored in the Edge Function environment, not in the repo — to call:

- `public.svc_apply_for_membership(payload, ip, user_agent)`
- `public.svc_apply_prepare_upload(...)` / `public.svc_apply_commit_file(...)` for files

Those RPCs are **revoked** from `anon` and `authenticated` and granted only to `service_role`. They can only insert `status = 'pending'`. They cannot set Active or Removed, and they do not return other members’ rows. A honeypot field is ignored (the function pretends success and inserts nothing). Rate limits: 8 successful-or-duplicate submits per IP per hour, 3 per coordinator email per day, 60 globally per hour.

## Field mapping and visibility

| Form field | Stored as | Visibility |
|---|---|---|
| Registered Company Name | `members.company_name` | Public once Active |
| Country / Territory | `members.country` | Public once Active |
| Continent (inferred from country) | `members.continent` | Public once Active |
| Company Website | `members.website` | Public once Active |
| Company Background | `members.description` | Public once Active |
| Registered / main office address | `members.address` (main office if given, otherwise registered). Both addresses stay in `application_payload`. | Signed-in members / admins (existing booklet address). **Not** in the public/anon column grants. |
| Primary coordinator | `contact_person`, `email` (and the email-sync trigger writes a Main `member_emails` row), plus `network_name` / `network_email` / `network_phone` | Signed-in members / admins. **Not** public/anon. |
| Additional representatives, owners, references, registration number, licences, other networks, services (for now), employee/year/branch text, uploads | `application_payload` jsonb | **Admins only.** These columns are revoked from `anon` and `authenticated`. |

Ownership is **not** copied into principal/booklet fields. Country caps are not auto-enforced; the form never auto-rejects on member count.

New applications are marked with `application_source = 'website_apply'`, `application_received_at`, and a notes line `Application received [date] (Asia/Hong_Kong) via the website Apply form.` Hide also sets status to Pending, so admins should use the Application badge / this received date, not status alone.

If the same company name + country already exists as Active or Pending, no second member is created. A note is appended on the existing row, and the applicant is asked to email info@partnersunlimited.net. Removed members do not block a new application.

## Required vs optional (Google Form required flags were not listed)

**Required:** Registered Company Name; Country/Territory; Registered Business Address; Company Registration Number; both international references (all four fields each, because the form asks for two partners); Business Owner 1 name and “Contact number and Email”; Primary Membership Coordinator (name, job title, mobile/WhatsApp, business email); both agreement checkboxes.

**Optional:** logo and licence uploads; Main Office Address (if different); website; services and licences (including Other); company background; year established, employee count, branches; other-network memberships; Business Owner 2; additional PU representatives.

## Files

Private Storage bucket `membership-applications` on TEST (not public, 10 MB, JPEG/PNG/WebP/GIF/PDF only). After a successful submit the Edge Function issues a short-lived signed upload URL. Paths are `{member_id}/{logo|licenses}/{uuid}.ext` — not guessable from a company name. Admins can open files from the member detail page via a short-lived signed download URL (`is_admin()` storage SELECT policy). Anon cannot list the bucket or read objects.

If a file upload fails partway, the Pending member remains (it is not public) and the applicant is asked to email remaining files to info@partnersunlimited.net.

## Email

After a **successful** public Apply insert (`application_source = 'website_apply'`, `status = pending`), the `apply-membership` Edge Function emails the **admin-managed recipient list**. The applicant is not emailed. Honeypot submissions (no insert) and duplicate-company responses (no new row) do not send mail. Approve still does not auto-invite, and self sign-up stays off.

Recipients are stored in `private.application_notify_recipients` (TEST only). The Applications page has a **New-application emails** section where signed-in admins can view, add, and remove addresses. The list is seeded with `info@partnersunlimited.net`. Admins cannot remove the last address. Anon, public visitors, and ordinary members cannot read or change the list (`admin_*` RPCs require `is_admin()`; the table is revoked from anon/authenticated).

Sending is implemented in `supabase/functions/apply-membership/notify.ts`. The function loads the current list with `svc_list_application_notify_emails` (service_role only). Supabase Auth SMTP settings are not available to Edge Functions, so it reuses the same Lark Mail SMTP path already used for TEST invite email: `smtp.larksuite.com` port **465** (implicit TLS). Ports 25 and 587 are blocked from Edge Functions. From address: `it@partnersunlimited.net`. To: every address currently on the admin-managed list.

If the recipient list cannot be read, or is empty, notify fails and is logged (member id only — no SMTP passwords). The Apply submit still succeeds. The applicant still sees a successful confirmation.

### Sending stays off until TEST secrets are set

Nothing is sent until both of these Edge Function secrets exist on TEST project **pu2** (`vcugotjdsurpbntuxgcf`) only — never on LIVE:

| Secret | Required? | Purpose |
|---|---|---|
| `APPLY_NOTIFY_ENABLED` | Yes (must be `true`) | Explicit on-switch. Leave unset until the wording is approved and you are ready for mail to go out. |
| `SMTP_PASS` | Yes | Lark Mail SMTP password for `it@partnersunlimited.net` (same class of credential already used for TEST Auth email). Never commit this value. |
| `SMTP_HOST` | Optional | Defaults to `smtp.larksuite.com`. |
| `SMTP_PORT` | Optional | Defaults to `465`. Do not set 25 or 587. |
| `SMTP_USER` | Optional | Defaults to `it@partnersunlimited.net`. |
| `MAIL_FROM` | Optional | Defaults to `it@partnersunlimited.net`. Must be a `@partnersunlimited.net` address. |

Set them in the Supabase Dashboard for pu2 (Project Settings → Edge Functions → Secrets) or with the Supabase CLI against that project ref only. After setting secrets, **redeploy** the `apply-membership` function on TEST so it picks them up if a deploy happened before the secrets were set. Do not deploy this function to LIVE.

The email subject is prefixed with `[TEST]` and the body names the staging/TEST site and links to the staging Applications page (`admin/applications.html?id={member_id}`). Change that wording and URL at go-live.

### Proposed wording (staging / TEST)

Subject: `[TEST] New membership application: {company name}`

To: the current admin-managed list (defaults to `info@partnersunlimited.net`)

Body:

```
This email is from the Partners Unlimited staging/TEST website, not the live site.

A new membership application has been submitted and is awaiting review.

Company: {company name}
Country / Territory: {country}
Coordinator: {coordinator name}
Coordinator email: {coordinator business email}

Review it here:
https://partnersunlimitedit.github.io/pu_staging/admin/applications.html?id={member_id}

Approving this application does not by itself send the applicant a login invite. Use Invite login separately if you want them to set a password.
```

To: the current admin-managed list (defaults to `info@partnersunlimited.net`)

Body:

```
This email is from the Partners Unlimited staging/TEST website, not the live site.

A new membership application has been submitted and is awaiting review.

Company: {company name}
Country / Territory: {country}
Coordinator: {coordinator name}
Coordinator email: {coordinator business email}

Review it here:
https://partnersunlimitedit.github.io/pu_staging/admin/applications.html?id={member_id}

Approving this application does not by itself send the applicant a login invite. Use Invite login separately if you want them to set a password.
```

## Admin review

The primary review place is the admin **Applications** page (`admin/applications.html`, nav label **Applications**). It lists website applications (`application_source = 'website_apply'`), newest first, with a default **Open (awaiting review)** filter: Pending, no `application_decision` yet. That keeps ordinary members and companies hidden back to Pending out of the queue.

Opening an application shows the full submission, including uploads that only an admin can open. **Approve** calls `admin_review_application(..., 'approved')`, which sets status to Active and records the decision. **Reject** asks for confirmation, then calls the same RPC with `'rejected'` (status = Removed). Hide is not used. Invite login is not sent on approve.

The Members list still shows an Application badge, and the member detail has a shortcut to the Applications page. Approving or removing an open application from the member record uses the same review RPC so the decision is recorded.

## Admin review RPC (TEST)

Migration `membership_apply_v1_2_admin_review` adds `application_decision` / `application_decided_at` (revoked from anon/authenticated) and `admin_review_application`. No email is sent. No Auth user is created.

## LIVE

LIVE was not touched. Schema, bucket, and function must be reviewed and applied there separately at go-live, after this is proven on staging.
