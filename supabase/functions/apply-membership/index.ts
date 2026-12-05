// Public membership Apply gateway for TEST (pu2) only.
// verify_jwt is false: applicants have no login. The function still expects
// the project's publishable/anon key in apikey / Authorization (gateway).
// Service-role key is read from the platform environment only — never shipped
// to the site or committed in the repo.
//
// POST JSON:
//   { action: 'submit', payload, honeypot? }
//   { action: 'sign', member_id, upload_token, kind: 'logo'|'licenses', mime, filename? }
//   { action: 'commit', member_id, upload_token, kind, path, original_name, mime, size }
//
// After a successful website Apply insert, notify the admin-managed recipient
// list (default seed info@partnersunlimited.net). Sending stays off until
// TEST function secrets are set (see notify.ts and docs/membership-apply-v1.md).
// A notify failure must not fail the submit.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { notifyInfoOfNewApplication } from './notify.ts'

const ALLOWED_ORIGINS = new Set([
  'https://partnersunlimitedit.github.io',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
])

const ALLOWED_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
}

const cors = (origin: string | null) => {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
  }
  return headers
}

const json = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json' },
  })

const fail = (origin: string | null, code: string, message: string, status = 400) =>
  json({ ok: false, code, message }, status, origin)

const clientIp = (req: Request): string | null => {
  const cf = req.headers.get('cf-connecting-ip')
  if (cf) return cf.trim()
  const real = req.headers.get('x-real-ip')
  if (real) return real.trim()
  const xff = req.headers.get('x-forwarded-for')
  if (xff) return xff.split(',')[0].trim()
  return null
}

const admin = () => {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new Error('missing_env')
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin')
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors(origin) })
  }
  if (req.method !== 'POST') {
    return fail(origin, 'method', 'POST only', 405)
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return fail(origin, 'invalid', 'The application could not be read. Please try again.')
  }

  const action = typeof body.action === 'string' ? body.action : 'submit'

  try {
    const sb = admin()

    if (action === 'submit') {
      const honeypot = typeof body.honeypot === 'string' ? body.honeypot.trim() : ''
      if (honeypot) {
        // Bot filled the hidden field: pretend success, insert nothing.
        return json({ ok: true, ignored: true }, 200, origin)
      }
      const payload = body.payload
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return fail(origin, 'invalid', 'The application could not be read. Please try again.')
      }
      const { data, error } = await sb.rpc('svc_apply_for_membership', {
        p_payload: payload,
        p_ip: clientIp(req),
        p_user_agent: (req.headers.get('user-agent') || '').slice(0, 300),
      })
      if (error) {
        return fail(origin, error.code || 'rpc_error', 'Sorry, we could not save your application. Please try again in a minute, or email info@partnersunlimited.net.')
      }
      const row = data as Record<string, unknown> | null
      if (!row || row.ok !== true) {
        const code = String(row?.code || 'invalid')
        const message = String(row?.message || 'The application could not be saved.')
        const status = code === 'rate_limited' ? 429 : 400
        return json({ ok: false, code, message }, status, origin)
      }
      const memberId = Number(row.member_id)
      try {
        await notifyInfoOfNewApplication(payload as Record<string, unknown>, memberId, {
          listRecipients: async () => {
            const listed = await sb.rpc('svc_list_application_notify_emails')
            if (listed.error) throw listed.error
            return listed.data
          },
        })
      } catch {
        console.error(`apply-membership notify failed (member_id=${memberId})`)
      }
      return json({
        ok: true,
        member_id: row.member_id,
        upload_token: row.upload_token,
        upload_expires_at: row.upload_expires_at,
      }, 200, origin)
    }

    if (action === 'sign' || action === 'commit') {
      const memberId = Number(body.member_id)
      const token = typeof body.upload_token === 'string' ? body.upload_token : ''
      const kind = typeof body.kind === 'string' ? body.kind : ''
      if (!Number.isInteger(memberId) || memberId <= 0 || !token) {
        return fail(origin, 'invalid', 'Upload is not authorised.')
      }

      if (action === 'sign') {
        const mime = typeof body.mime === 'string' ? body.mime.toLowerCase().trim() : ''
        const ext = ALLOWED_MIME[mime]
        if (!ext) {
          return fail(origin, 'invalid', 'Please upload a JPEG, PNG, WebP, GIF or PDF file.')
        }
        const prepared = await sb.rpc('svc_apply_prepare_upload', {
          p_member_id: memberId,
          p_token: token,
          p_kind: kind,
        })
        if (prepared.error) {
          return fail(origin, prepared.error.code || 'rpc_error', 'Upload is not authorised.')
        }
        const prep = prepared.data as Record<string, unknown> | null
        if (!prep || prep.ok !== true) {
          return json({
            ok: false,
            code: prep?.code || 'invalid',
            message: prep?.message || 'Upload is not authorised.',
          }, 400, origin)
        }
        const id = crypto.randomUUID()
        const path = `${memberId}/${kind}/${id}.${ext}`
        const signed = await sb.storage.from('membership-applications').createSignedUploadUrl(path)
        if (signed.error || !signed.data) {
          return fail(origin, 'upload_failed', 'We could not start the file upload. Please try again, or email the file to info@partnersunlimited.net.')
        }
        return json({
          ok: true,
          path: signed.data.path || path,
          token: signed.data.token,
          signedUrl: signed.data.signedUrl,
        }, 200, origin)
      }

      const path = typeof body.path === 'string' ? body.path : ''
      const originalName = typeof body.original_name === 'string' ? body.original_name : 'file'
      const mime = typeof body.mime === 'string' ? body.mime.toLowerCase().trim() : ''
      const size = Number(body.size)
      const committed = await sb.rpc('svc_apply_commit_file', {
        p_member_id: memberId,
        p_token: token,
        p_kind: kind,
        p_path: path,
        p_original_name: originalName,
        p_mime: mime,
        p_size: size,
      })
      if (committed.error) {
        return fail(origin, committed.error.code || 'rpc_error', 'We could not attach that file to your application. Please email it to info@partnersunlimited.net.')
      }
      const row = committed.data as Record<string, unknown> | null
      if (!row || row.ok !== true) {
        return json({
          ok: false,
          code: row?.code || 'invalid',
          message: row?.message || 'We could not attach that file to your application.',
        }, 400, origin)
      }
      return json({ ok: true, kind: row.kind, count: row.count }, 200, origin)
    }

    return fail(origin, 'invalid', 'Unknown action.')
  } catch {
    return fail(origin, 'server', 'Sorry, the application service is temporarily unavailable. Please try again in a minute, or email info@partnersunlimited.net.', 500)
  }
})
