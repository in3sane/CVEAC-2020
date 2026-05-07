// Lightweight API client used by frontend
// Supports custom timeout for slow AI calls
async function api(path, { method = 'GET', body, token, headers = {}, timeout = 60000 } = {}) {
  const h = { 'Content-Type': 'application/json', ...headers };
  if (token) h.Authorization = 'Bearer ' + token;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch('/api/' + path.replace(/^\//, ''), {
      method,
      headers: h,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `Request failed (${res.status})`);
    return data;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Request timed out — try again');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export default api;
