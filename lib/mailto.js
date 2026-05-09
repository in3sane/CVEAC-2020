// Robust mailto helper — opens default mail client.
// Uses an anchor click instead of window.location to bypass issues
// inside preview iframes where location changes can be silently blocked.
export function openMailto({ to = '', subject = '', body = '', cc = '', bcc = '' } = {}) {
  if (typeof window === 'undefined') return false
  const params = []
  if (subject) params.push('subject=' + encodeURIComponent(subject))
  if (body) params.push('body=' + encodeURIComponent(body))
  if (cc) params.push('cc=' + encodeURIComponent(cc))
  if (bcc) params.push('bcc=' + encodeURIComponent(bcc))
  const href = `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}${params.length ? '?' + params.join('&') : ''}`
  try {
    const a = document.createElement('a')
    a.href = href
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    document.body.appendChild(a)
    a.click()
    setTimeout(() => { try { document.body.removeChild(a) } catch {} }, 200)
    return true
  } catch {
    try { window.location.href = href; return true } catch { return false }
  }
}

// Try to copy email payload to clipboard for cases where the OS has
// no default mail handler. Returns true on success.
export async function copyEmailPayload({ to = '', subject = '', body = '' }) {
  if (typeof window === 'undefined') return false
  const text = `To: ${to}\nSubject: ${subject}\n\n${body}`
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
