// Robust mailto helper.
// Strategy:
// 1) ALWAYS copy the email address to the clipboard up front (automatic fallback).
// 2) Trigger the mailto: via window.location.href so it does not open about:blank
//    and never opens a new tab.
// If the OS has no default mail handler, the URL change quietly no-ops but the
// caller can still show a toast like: "Email copied: tfrancet1985@gmail.com"
// so the user has the address ready to paste anywhere.

export async function copyText(text) {
  if (typeof window === 'undefined') return false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return !!ok
  } catch { return false }
}

function buildMailtoHref({ to = '', subject = '', body = '', cc = '', bcc = '' }) {
  const params = []
  if (subject) params.push('subject=' + encodeURIComponent(subject))
  if (body) params.push('body=' + encodeURIComponent(body))
  if (cc) params.push('cc=' + encodeURIComponent(cc))
  if (bcc) params.push('bcc=' + encodeURIComponent(bcc))
  return `mailto:${to}${params.length ? '?' + params.join('&') : ''}`
}

/**
 * Opens the user's default email client and copies the address to clipboard
 * as an automatic fallback for environments without a mail handler.
 *
 * Returns: { copied: boolean, to: string }
 */
export async function openMailto({ to = '', subject = '', body = '', cc = '', bcc = '' } = {}) {
  if (typeof window === 'undefined') return { copied: false, to }
  const copied = await copyText(to)
  const href = buildMailtoHref({ to, subject, body, cc, bcc })
  try {
    // Use location.href so the browser hands the URL to the OS mail handler
    // without ever spawning an about:blank tab.
    window.location.href = href
  } catch {
    /* ignore — clipboard fallback already done */
  }
  return { copied, to }
}

/**
 * Copy a full email payload (To/Subject/Body) to clipboard. Used by admin
 * activation flow when the agent wants to paste a full message into Gmail.
 */
export async function copyEmailPayload({ to = '', subject = '', body = '' }) {
  return await copyText(`To: ${to}\nSubject: ${subject}\n\n${body}`)
}
