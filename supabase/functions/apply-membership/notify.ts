// Notify admin-managed recipients after a successful public Apply submit
// (TEST / staging only). Sending is gated: it does nothing unless
// APPLY_NOTIFY_ENABLED=true and SMTP_PASS are both set on the TEST Edge
// Function secrets. Auth SMTP settings are not available to Edge Functions,
// so this reuses the same Lark Mail SMTP path (smtp.larksuite.com:465) via
// function secrets. Never log secret values. Never email the applicant.
// Recipients come from private.application_notify_recipients (default seed
// info@partnersunlimited.net), not a hardcoded To list.

export const DEFAULT_NOTIFY_SEED = 'info@partnersunlimited.net'
export const DEFAULT_SMTP_HOST = 'smtp.larksuite.com'
export const DEFAULT_SMTP_PORT = 465
export const DEFAULT_SMTP_USER = 'it@partnersunlimited.net'
export const DEFAULT_MAIL_FROM = 'it@partnersunlimited.net'
export const ADMIN_APPLICATIONS_URL =
  'https://partnersunlimitedit.github.io/pu_staging/admin/applications.html'

export type NotifyEnv = Record<string, string | undefined>

export type ApplicationNotice = {
  memberId: number
  companyName: string
  country: string
  coordinatorName: string
  coordinatorEmail: string
}

export type NotifyResult = 'sent' | 'skipped' | 'failed'

export type BuiltMail = {
  fromAddress: string
  fromHeader: string
  to: string[]
  subject: string
  text: string
}

const MAX_COMPANY = 200
const MAX_COUNTRY = 120
const MAX_NAME = 200
const MAX_EMAIL = 254
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export function oneLine(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(/[\0\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
}

export function normalizeRecipientEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const email = value.replace(/[\0\r\n]+/g, '').trim().toLowerCase().slice(0, MAX_EMAIL)
  if (!email || !EMAIL_RE.test(email)) return null
  return email
}

export function normalizeRecipientList(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const value of values) {
    const email = normalizeRecipientEmail(value)
    if (!email || seen.has(email)) continue
    seen.add(email)
    out.push(email)
  }
  out.sort()
  return out
}

export function noticeFromPayload(
  payload: Record<string, unknown>,
  memberId: number,
): ApplicationNotice {
  const coordinator =
    payload.coordinator && typeof payload.coordinator === 'object' && !Array.isArray(payload.coordinator)
      ? (payload.coordinator as Record<string, unknown>)
      : {}
  return {
    memberId,
    companyName: oneLine(payload.company_name, MAX_COMPANY) || '(not provided)',
    country: oneLine(payload.country, MAX_COUNTRY) || '(not provided)',
    coordinatorName: oneLine(coordinator.full_name, MAX_NAME) || '(not provided)',
    coordinatorEmail: oneLine(coordinator.email, MAX_EMAIL) || '(not provided)',
  }
}

export function buildNotifyEmail(notice: ApplicationNotice): { subject: string; text: string } {
  const reviewUrl = `${ADMIN_APPLICATIONS_URL}?id=${encodeURIComponent(String(notice.memberId))}`
  const subject = `[TEST] New membership application: ${notice.companyName}`
  const text = [
    'This email is from the Partners Unlimited staging/TEST website, not the live site.',
    '',
    'A new membership application has been submitted and is awaiting review.',
    '',
    `Company: ${notice.companyName}`,
    `Country / Territory: ${notice.country}`,
    `Coordinator: ${notice.coordinatorName}`,
    `Coordinator email: ${notice.coordinatorEmail}`,
    '',
    'Review it here:',
    reviewUrl,
    '',
    'Approving this application does not by itself send the applicant a login invite. Use Invite login separately if you want them to set a password.',
  ].join('\n')
  return { subject, text }
}

export function isNotifyEnabled(env: NotifyEnv): boolean {
  const flag = (env.APPLY_NOTIFY_ENABLED || '').trim().toLowerCase()
  return flag === 'true' || flag === '1' || flag === 'yes'
}

export function resolveSmtpConfig(env: NotifyEnv): {
  ok: true
  host: string
  port: number
  user: string
  pass: string
  fromAddress: string
} | { ok: false; reason: string } {
  if (!isNotifyEnabled(env)) {
    return { ok: false, reason: 'APPLY_NOTIFY_ENABLED is not set to true' }
  }
  const pass = env.SMTP_PASS || ''
  if (!pass) {
    return { ok: false, reason: 'SMTP_PASS is not set' }
  }
  const host = (env.SMTP_HOST || DEFAULT_SMTP_HOST).trim() || DEFAULT_SMTP_HOST
  const portRaw = (env.SMTP_PORT || String(DEFAULT_SMTP_PORT)).trim()
  const port = Number(portRaw)
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    return { ok: false, reason: 'SMTP_PORT is invalid' }
  }
  // Supabase Edge Functions block outbound 25 and 587; Lark's implicit TLS port is 465.
  if (port === 25 || port === 587) {
    return { ok: false, reason: 'SMTP_PORT 25 and 587 are blocked from Edge Functions; use 465' }
  }
  const user = (env.SMTP_USER || DEFAULT_SMTP_USER).trim() || DEFAULT_SMTP_USER
  const fromAddress = (env.MAIL_FROM || DEFAULT_MAIL_FROM).trim() || DEFAULT_MAIL_FROM
  if (!/@partnersunlimited\.net$/i.test(fromAddress)) {
    return { ok: false, reason: 'MAIL_FROM must be a partnersunlimited.net address' }
  }
  return { ok: true, host, port, user, pass, fromAddress }
}

export function encodeHeader(value: string): string {
  if (/^[\x20-\x7e]*$/.test(value)) return value
  const bytes = new TextEncoder().encode(value)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return `=?UTF-8?B?${btoa(bin)}?=`
}

export function formatMessage(mail: BuiltMail, now = new Date(), nonce = crypto.randomUUID()): string {
  const date = now.toUTCString().replace(/GMT$/, '+0000')
  const messageId = `<apply-${nonce}@partnersunlimited.net>`
  const headers = [
    `From: ${mail.fromHeader}`,
    `To: ${mail.to.join(', ')}`,
    `Subject: ${encodeHeader(mail.subject)}`,
    `Date: ${date}`,
    `Message-ID: ${messageId}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    'Auto-Submitted: auto-generated',
  ]
  const body = mail.text.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n')
  return `${headers.join('\r\n')}\r\n\r\n${body}\r\n`
}

function readEnv(): NotifyEnv {
  const keys = [
    'APPLY_NOTIFY_ENABLED',
    'SMTP_HOST',
    'SMTP_PORT',
    'SMTP_USER',
    'SMTP_PASS',
    'MAIL_FROM',
  ]
  const env: NotifyEnv = {}
  const deno = (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno
  if (!deno) return env
  for (const key of keys) env[key] = deno.env.get(key) ?? undefined
  return env
}

export async function notifyInfoOfNewApplication(
  payload: Record<string, unknown>,
  memberId: number,
  options?: {
    env?: NotifyEnv
    recipients?: string[]
    listRecipients?: () => Promise<unknown>
    send?: (mail: BuiltMail, cfg: { host: string; port: number; user: string; pass: string }) => Promise<void>
  },
): Promise<NotifyResult> {
  const notice = noticeFromPayload(payload, memberId)
  const env = options?.env ?? readEnv()
  const cfg = resolveSmtpConfig(env)
  if (!cfg.ok) {
    console.log(`apply-membership notify skipped (member_id=${memberId}): ${cfg.reason}`)
    return 'skipped'
  }

  let recipients: string[]
  try {
    if (options?.recipients) {
      recipients = normalizeRecipientList(options.recipients)
    } else if (options?.listRecipients) {
      recipients = normalizeRecipientList(await options.listRecipients())
    } else {
      throw new Error('no recipient source')
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error'
    console.error(`apply-membership notify failed (member_id=${memberId}): could not load recipients (${message})`)
    return 'failed'
  }

  if (!recipients.length) {
    console.error(`apply-membership notify failed (member_id=${memberId}): recipient list is empty`)
    return 'failed'
  }

  // Never treat the applicant coordinator email as an implicit recipient.
  const content = buildNotifyEmail(notice)
  const mail: BuiltMail = {
    fromAddress: cfg.fromAddress,
    fromHeader: `Partners Unlimited <${cfg.fromAddress}>`,
    to: recipients,
    subject: content.subject,
    text: content.text,
  }
  const send = options?.send ?? sendViaSmtp
  try {
    await withTimeout(send(mail, cfg), 10_000, 'SMTP send timed out')
    console.log(`apply-membership notify sent (member_id=${memberId}, recipients=${recipients.length})`)
    return 'sent'
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error'
    // Do not log credentials, recipient lists, or the message body.
    console.error(`apply-membership notify failed (member_id=${memberId}): ${message}`)
    return 'failed'
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms)
  })
  try {
    return await Promise.race([promise, timeout])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function sendViaSmtp(
  mail: BuiltMail,
  cfg: { host: string; port: number; user: string; pass: string },
): Promise<void> {
  const deno = (globalThis as { Deno?: { connectTls: (o: { hostname: string; port: number }) => Promise<TlsConn> } }).Deno
  if (!deno?.connectTls) {
    throw new Error('TLS SMTP is not available in this runtime')
  }
  if (!mail.to.length) {
    throw new Error('no recipients')
  }
  const conn = await deno.connectTls({ hostname: cfg.host, port: cfg.port })
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  let buffer = ''

  const readReply = async (): Promise<string> => {
    const lines: string[] = []
    for (;;) {
      while (!buffer.includes('\n')) {
        const chunk = new Uint8Array(4096)
        const n = await conn.read(chunk)
        if (n === null) throw new Error('SMTP connection closed')
        buffer += decoder.decode(chunk.subarray(0, n))
      }
      const idx = buffer.indexOf('\n')
      const line = buffer.slice(0, idx + 1)
      buffer = buffer.slice(idx + 1)
      lines.push(line)
      if (/^\d{3} /.test(line.replace(/\r?\n$/, ''))) return lines.join('')
    }
  }

  const expect = async (ok: number | number[], command?: string, label?: string) => {
    if (command !== undefined) {
      await conn.write(encoder.encode(command.endsWith('\r\n') ? command : `${command}\r\n`))
    }
    const reply = await readReply()
    const code = Number(reply.slice(0, 3))
    const allowed = Array.isArray(ok) ? ok : [ok]
    if (!allowed.includes(code)) {
      throw new Error(`SMTP ${label || 'reply'} failed (${code})`)
    }
    return reply
  }

  try {
    await expect(220, undefined, 'banner')
    const ehlo = await expect(250, 'EHLO partnersunlimited-apply', 'EHLO')
    if (/AUTH[^\n]*PLAIN/i.test(ehlo)) {
      await expect(235, `AUTH PLAIN ${btoa(`\0${cfg.user}\0${cfg.pass}`)}`, 'AUTH')
    } else {
      await expect(334, 'AUTH LOGIN', 'AUTH')
      await expect(334, btoa(cfg.user), 'AUTH')
      await expect(235, btoa(cfg.pass), 'AUTH')
    }
    await expect(250, `MAIL FROM:<${mail.fromAddress}>`, 'MAIL')
    for (const recipient of mail.to) {
      await expect([250, 251], `RCPT TO:<${recipient}>`, 'RCPT')
    }
    await expect(354, 'DATA', 'DATA')
    const data = formatMessage(mail)
      .split(/\r\n/)
      .map((line) => (line.startsWith('.') ? `.${line}` : line))
      .join('\r\n')
    await expect(250, `${data}\r\n.`, 'DATA')
    try {
      await expect(221, 'QUIT', 'QUIT')
    } catch {
      // Some servers close after the message is accepted.
    }
  } finally {
    try {
      conn.close()
    } catch {
      // ignore
    }
  }
}

type TlsConn = {
  read(p: Uint8Array): Promise<number | null>
  write(p: Uint8Array): Promise<number>
  close(): void
}
