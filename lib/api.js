// Lightweight API client used by frontend
// Supports custom timeout for slow AI calls
// Preserves backend error code + requiredPlan metadata so the UI can show upgrade modals.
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
    if (!res.ok) {
      const err = new Error(data.message || data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.code = data.code;
      err.requiredPlan = data.requiredPlan;
      err.payload = data;
      throw err;
    }
    return data;
  } catch (e) {
    if (e.name === 'AbortError') {
      const err = new Error('Request timed out — try again');
      err.status = 0;
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export default api;
