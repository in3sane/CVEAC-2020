// Resend transactional email service
// Sends Founding Hosts beta approval emails. Gracefully no-ops when API key
// is missing (admin gets a clear "email delivery failed" toast instead).

import { Resend } from 'resend'

const FROM = process.env.RESEND_FROM || 'StayPilot <onboarding@resend.dev>'
let _client = null

function getClient() {
  const key = process.env.RESEND_API_KEY
  if (!key) return null
  if (!_client) _client = new Resend(key)
  return _client
}

export function isEmailConfigured() {
  return !!process.env.RESEND_API_KEY
}

function appUrl() {
  return process.env.NEXT_PUBLIC_BASE_URL || 'https://staypilot.app'
}

function firstName(name = '') {
  return (name || '').toString().trim().split(/\s+/)[0] || 'there'
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]))
}

/* ============================================================
   Founding Host PRO approval email
   ============================================================ */
function approvalEmailHtml({ name, loginUrl }) {
  const fname = escapeHtml(firstName(name))
  const url = escapeHtml(loginUrl)
  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f6f6f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
    <div style="text-align:center;margin-bottom:28px;">
      <div style="display:inline-block;background:linear-gradient(135deg,#fde68a,#fbcfe8);padding:8px 14px;border-radius:999px;font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#78350f;">Founding Host · Beta</div>
    </div>
    <h1 style="font-size:28px;line-height:1.2;font-weight:700;margin:0 0 14px;letter-spacing:-0.02em;">🎉 Your PRO Beta access is live</h1>
    <p style="font-size:16px;line-height:1.65;color:#3f3f46;margin:0 0 18px;">Hi ${fname},</p>
    <p style="font-size:16px;line-height:1.65;color:#3f3f46;margin:0 0 18px;">Welcome to <strong>StayPilot Founding Hosts</strong> 🙌</p>
    <p style="font-size:16px;line-height:1.65;color:#3f3f46;margin:0 0 22px;">Your <strong>FREE PRO beta access</strong> has been approved and activated for <strong>30 days</strong>.</p>

    <div style="background:#fafaf9;border:1px solid #e7e5e4;border-radius:16px;padding:20px 22px;margin:0 0 26px;">
      <div style="font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#71717a;margin-bottom:10px;">You now have access to</div>
      <ul style="margin:0;padding:0;list-style:none;font-size:15px;line-height:1.9;color:#27272a;">
        <li>✅ AI Concierge</li>
        <li>✅ Up to 5 properties</li>
        <li>✅ Local recommendations</li>
        <li>✅ Multilingual support</li>
        <li>✅ Analytics</li>
        <li>✅ Premium guest experience features</li>
      </ul>
    </div>

    <div style="text-align:center;margin:0 0 26px;">
      <a href="${url}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:999px;font-size:15px;font-weight:600;">Activate your account</a>
      <div style="font-size:12px;color:#a1a1aa;margin-top:10px;">First time? Click the button above, switch to <strong>"Activate beta"</strong> and set your password.<br/><a href="${url}" style="color:#71717a;text-decoration:underline;">${url}</a></div>
    </div>

    <p style="font-size:15px;line-height:1.65;color:#3f3f46;margin:0 0 14px;">We would love your feedback during beta.</p>
    <p style="font-size:15px;line-height:1.65;color:#3f3f46;margin:0 0 14px;">If you need help setting up your first property, simply reply to this email.</p>
    <p style="font-size:15px;line-height:1.65;color:#3f3f46;margin:0 0 30px;">Thank you for helping shape StayPilot 🙌</p>

    <div style="border-top:1px solid #e7e5e4;padding-top:18px;text-align:center;color:#a1a1aa;font-size:12px;">— The StayPilot Team</div>
  </div>
</body></html>`
}

function approvalEmailText({ name, loginUrl }) {
  const fname = firstName(name)
  return `🎉 Your StayPilot PRO Beta Access Has Been Activated

Hi ${fname},

Welcome to StayPilot Founding Hosts 🎉

Your FREE PRO beta access has been approved and activated for 30 days.

You now have access to:
✅ AI Concierge
✅ Up to 5 properties
✅ Local recommendations
✅ Multilingual support
✅ Analytics
✅ Premium guest experience features

Activate your account here: ${loginUrl}
(First time? Switch to the "Activate beta" tab and set your password.)

We would love your feedback during beta.

If you need help setting up your first property, simply reply to this email.

Thank you for helping shape StayPilot 🙌

— StayPilot Team`
}

export async function sendBetaApprovalEmail({ to, name }) {
  const client = getClient()
  if (!client) {
    return { ok: false, skipped: true, error: 'RESEND_API_KEY is not configured' }
  }
  try {
    const loginUrl = appUrl()
    const subject = '🎉 Your StayPilot PRO Beta Access Has Been Activated'
    const html = approvalEmailHtml({ name, loginUrl })
    const text = approvalEmailText({ name, loginUrl })
    const { data, error } = await client.emails.send({
      from: FROM,
      to: [to],
      subject,
      html,
      text,
      replyTo: 'hello@staypilot.app',
    })
    if (error) {
      console.error('[resend] email send error:', error)
      return { ok: false, error: error.message || String(error) }
    }
    return { ok: true, messageId: data?.id }
  } catch (e) {
    console.error('[resend] exception:', e)
    return { ok: false, error: e?.message || String(e) }
  }
}
