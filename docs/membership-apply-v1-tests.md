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

## Info@ notification (v1.3, TEST only — no mail sent)

Unit checks in `supabase/functions/apply-membership/notify.test.mjs` (run with `node --experimental-strip-types --test supabase/functions/apply-membership/notify.test.mjs`, no network):

- A successful-insert payload builds the `[TEST]` subject and body (company, country, coordinator, staging Applications link with `id=`).
- Newlines in company or coordinator fields cannot break email headers.
- Honeypot / duplicate paths are not covered here: those already return before `notifyInfoOfNewApplication` is called.
- If `APPLY_NOTIFY_ENABLED` is unset, or `SMTP_PASS` is unset, notify returns `skipped` and does not call the sender.
- A sender failure returns `failed` and does not throw (the Apply response must still succeed).
- The recipient is always `info@partnersunlimited.net`. The applicant email is not used as a recipient.

No live SMTP connection was made. No email was sent to info@, it@, or anyone else. LIVE was not used. The Edge Function was not deployed as part of this change; TEST still needs the secrets above and a later deploy after the wording is approved.

