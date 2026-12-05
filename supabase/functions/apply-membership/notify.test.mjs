import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ADMIN_APPLICATIONS_URL,
  DEFAULT_NOTIFY_SEED,
  buildNotifyEmail,
  noticeFromPayload,
  normalizeRecipientList,
  notifyInfoOfNewApplication,
  oneLine,
  resolveSmtpConfig,
} from './notify.ts'

const payload = {
  company_name: 'Harbor Line Freight Ltd',
  country: 'Hong Kong',
  coordinator: {
    full_name: 'Jane Chan',
    email: 'jane@harbor-line.example',
  },
}

test('builds the TEST subject and body with a staging Applications link', () => {
  const notice = noticeFromPayload(payload, 114)
  const mail = buildNotifyEmail(notice)
  assert.equal(mail.subject, '[TEST] New membership application: Harbor Line Freight Ltd')
  assert.match(mail.text, /staging\/TEST website, not the live site/)
  assert.match(mail.text, /Company: Harbor Line Freight Ltd/)
  assert.match(mail.text, /Country \/ Territory: Hong Kong/)
  assert.match(mail.text, /Coordinator: Jane Chan/)
  assert.match(mail.text, /Coordinator email: jane@harbor-line\.example/)
  assert.match(
    mail.text,
    new RegExp(`${ADMIN_APPLICATIONS_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\?id=114`),
  )
  assert.match(mail.text, /does not by itself send the applicant a login invite/)
})

test('strips CR/LF from fields so they cannot break headers', () => {
  const notice = noticeFromPayload({
    company_name: 'Evil\r\nBcc: someone@example.com',
    country: 'Singapore\nX-Injected: 1',
    coordinator: { full_name: 'Pat\rLee', email: 'pat@example.com\nTo: other@example.com' },
  }, 9)
  assert.equal(notice.companyName, 'Evil Bcc: someone@example.com')
  assert.equal(notice.country, 'Singapore X-Injected: 1')
  assert.equal(notice.coordinatorName, 'Pat Lee')
  assert.equal(notice.coordinatorEmail, 'pat@example.com To: other@example.com')
  const mail = buildNotifyEmail(notice)
  assert.equal(mail.subject.includes('\n'), false)
  assert.equal(mail.subject.includes('\r'), false)
})

test('oneLine trims and caps length', () => {
  assert.equal(oneLine('  Acme  Freight  ', 20), 'Acme Freight')
  assert.equal(oneLine('A'.repeat(50), 10), 'A'.repeat(10))
  assert.equal(oneLine(12, 10), '')
})

test('normalizeRecipientList lowercases, validates, and dedupes', () => {
  assert.deepEqual(
    normalizeRecipientList(['Info@PartnersUnlimited.net', ' info@partnersunlimited.net ', 'bad', 'ops@partnersunlimited.net']),
    [DEFAULT_NOTIFY_SEED, 'ops@partnersunlimited.net'],
  )
  assert.deepEqual(normalizeRecipientList(null), [])
})

test('resolveSmtpConfig stays skipped until the enable flag and SMTP_PASS are set', () => {
  assert.equal(resolveSmtpConfig({}).ok, false)
  assert.equal(resolveSmtpConfig({ APPLY_NOTIFY_ENABLED: 'true' }).ok, false)
  assert.equal(resolveSmtpConfig({ SMTP_PASS: 'x' }).ok, false)
  assert.equal(resolveSmtpConfig({ APPLY_NOTIFY_ENABLED: 'true', SMTP_PORT: '587', SMTP_PASS: 'x' }).ok, false)
  const ok = resolveSmtpConfig({ APPLY_NOTIFY_ENABLED: 'true', SMTP_PASS: 'x' })
  assert.equal(ok.ok, true)
  if (ok.ok) {
    assert.equal(ok.host, 'smtp.larksuite.com')
    assert.equal(ok.port, 465)
    assert.equal(ok.user, 'it@partnersunlimited.net')
    assert.equal(ok.fromAddress, 'it@partnersunlimited.net')
  }
})

test('notify skips without secrets and does not call the sender', async () => {
  let called = 0
  const result = await notifyInfoOfNewApplication(payload, 114, {
    env: {},
    recipients: [DEFAULT_NOTIFY_SEED],
    send: async () => {
      called += 1
    },
  })
  assert.equal(result, 'skipped')
  assert.equal(called, 0)
})

test('notify fails when the recipient list cannot be loaded, without throwing', async () => {
  const result = await notifyInfoOfNewApplication(payload, 114, {
    env: { APPLY_NOTIFY_ENABLED: 'true', SMTP_PASS: 'not-a-real-secret-for-tests' },
    listRecipients: async () => {
      throw new Error('rpc down')
    },
    send: async () => {
      throw new Error('should not send')
    },
  })
  assert.equal(result, 'failed')
})

test('notify fails when the recipient list is empty, without emailing the applicant', async () => {
  let called = 0
  const result = await notifyInfoOfNewApplication(payload, 114, {
    env: { APPLY_NOTIFY_ENABLED: 'true', SMTP_PASS: 'not-a-real-secret-for-tests' },
    recipients: [],
    send: async () => {
      called += 1
    },
  })
  assert.equal(result, 'failed')
  assert.equal(called, 0)
})

test('notify uses the admin-managed recipient list, not the applicant email', async () => {
  const seen = []
  const result = await notifyInfoOfNewApplication(payload, 114, {
    env: { APPLY_NOTIFY_ENABLED: 'true', SMTP_PASS: 'not-a-real-secret-for-tests' },
    recipients: ['Ops@PartnersUnlimited.net', DEFAULT_NOTIFY_SEED],
    send: async (mail) => {
      seen.push(mail)
      throw new Error('boom')
    },
  })
  assert.equal(result, 'failed')
  assert.equal(seen.length, 1)
  assert.deepEqual(seen[0].to, [DEFAULT_NOTIFY_SEED, 'ops@partnersunlimited.net'])
  assert.ok(!seen[0].to.includes(payload.coordinator.email))
  assert.equal(seen[0].fromAddress, 'it@partnersunlimited.net')
  assert.equal(seen[0].subject, '[TEST] New membership application: Harbor Line Freight Ltd')
})

test('notify returns sent when the injected sender succeeds', async () => {
  const result = await notifyInfoOfNewApplication(payload, 114, {
    env: { APPLY_NOTIFY_ENABLED: 'true', SMTP_PASS: 'not-a-real-secret-for-tests' },
    listRecipients: async () => [DEFAULT_NOTIFY_SEED],
    send: async () => {},
  })
  assert.equal(result, 'sent')
})
