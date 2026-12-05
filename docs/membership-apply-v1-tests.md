# membership-apply-v1 tests (TEST only)

Run on TEST pu2 (`vcugotjdsurpbntuxgcf`) after applying `membership_apply_v1` and `membership_apply_v1_1_fix_resolve_country`. No mail was sent. LIVE was not used.

## RPC / data

- Empty/incomplete payload is rejected (`invalid`, company name required once the two agreements are set).
- Invalid coordinator email is rejected.
- `Hong Kong` resolves to continent `Asia`.
- Successful insert: member **114**, company name `TEST Apply Form — delete me`, country Hong Kong, `status = pending`, `application_source = website_apply`, notes start with `Application received`, payload stored, address uses the main office when provided. Delete this test row after review if you no longer need it.
- A second submit with the same company name + country returns `duplicate` and does not create another row (still one copy). A follow-up note is appended on member 114.

## Privileges and anon

- `anon` and `authenticated` cannot `EXECUTE` `svc_apply_for_membership` / `svc_apply_commit_file`. `service_role` can.
- `anon` cannot INSERT or UPDATE `members`, and has no column privilege on `application_payload`, `application_received_at`, or `notes`.
- Legacy anon key: `GET /members?select=id,company_name,...&id=eq.114` returns `[]` (Pending is hidden by the existing `status = 'active'` policy).
- Requesting `application_payload` as anon is denied.
- Anon POST/PATCH cannot create a member or set `status = 'active'`.
- `POST /storage/v1/object/list/membership-applications` as anon returns `[]`. A guessed object path is not publicly readable.

## Edge Function

- `POST apply-membership` with agreements but no company name returns HTTP 400 and the same validation message.
- A filled honeypot returns HTTP 200 `{ ok: true, ignored: true }` and does not insert a member.
- OPTIONS from `https://partnersunlimitedit.github.io` returns CORS allow headers.

## Advisors

- New `svc_*` functions do not appear in the anon/authenticated SECURITY DEFINER executable warnings (EXECUTE is revoked from those roles).
- `private.membership_apply_events` and `private.membership_apply_uploads` have RLS enabled and no policies, by design (INFO). They are not in the Data API schema.

## Admin Applications page (v1.2)

- Migration `membership_apply_v1_2_admin_review` applied on TEST only.
- Member **114** (`TEST Apply Form — delete me`) remains Pending with no decision, so it should appear in the open Applications queue after this PR is merged (GitHub Pages serves `main`).
- `anon` cannot EXECUTE `admin_review_application` and cannot SELECT `application_decision`.

## Application notify recipients (v1.3, TEST only — no mail sent)

Migration `membership_apply_v1_3_notify_recipients` adds `private.application_notify_recipients`, seeds `info@partnersunlimited.net`, and admin/service RPCs. No mail is sent by the migration.

### Schema / privileges (TEST)

- Table exists; RLS enabled; anon/authenticated have no privileges.
- Seed row `info@partnersunlimited.net` is present when the table would otherwise be empty.
- `anon` cannot EXECUTE `admin_list_application_notify_emails`, `admin_add_application_notify_email`, `admin_remove_application_notify_email`, or `svc_list_application_notify_emails`.
- `authenticated` can EXECUTE the three `admin_*` RPCs (which still require `is_admin()` at runtime) and cannot EXECUTE `svc_list_application_notify_emails`.
- `service_role` can EXECUTE `svc_list_application_notify_emails`.

### Admin behaviour

- An admin can list the recipients and add a valid new address (trim + lower + dedupe).
- Adding a duplicate address is rejected.
- Removing the last remaining address is rejected with a clear error.
- Ordinary members and signed-out callers cannot list or change the list.

### Unit checks (Edge Function, no network)

In `supabase/functions/apply-membership/notify.test.mjs` (run with `node --experimental-strip-types --test supabase/functions/apply-membership/notify.test.mjs`):

- A successful-insert payload builds the `[TEST]` subject and body (company, country, coordinator, staging Applications link with `id=`).
- Newlines in company or coordinator fields cannot break email headers.
- Recipient lists are lowercased, validated, and deduped.
- Honeypot / duplicate paths are not covered here: those already return before `notifyInfoOfNewApplication` is called.
- If `APPLY_NOTIFY_ENABLED` is unset, or `SMTP_PASS` is unset, notify returns `skipped` and does not call the sender.
- If the recipient list cannot be loaded, or is empty, notify returns `failed` and does not throw (the Apply response must still succeed).
- A sender failure returns `failed` and does not throw.
- The To list is the admin-managed recipients. The applicant email is not used as a recipient.

No live SMTP connection was made. No email was sent to info@, it@, or anyone else. LIVE was not used. The Edge Function was not deployed as part of this change; TEST still needs the secrets above and a later deploy after the wording is approved.
