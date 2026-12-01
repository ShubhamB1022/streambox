// One place for every call to the backend: adds the login token and turns errors into exceptions.
const TOKEN_KEY = 'streambox_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

// Error that also carries the server's per-field messages (used by the admin form).
export class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.status = status;
    this.fields = fields ?? {};
  }
}

/**
 * @param path    e.g. '/titles/home' (the '/api' prefix is added here)
 * @param options method, body (sent as JSON), file (sent as raw bytes), keepalive
 *                (lets a request finish while the page is closing, used to save progress)
 */
export async function api(path, { method = 'GET', body, file, keepalive } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (file) {
    headers['Content-Type'] = file.type;
    payload = file;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch('/api' + path, { method, headers, body: payload, keepalive });
  const data = res.status === 204 ? {} : await res.json().catch(() => ({}));

  // Our token was rejected: the session expired. Forget it and tell the app, which
  // sends the user back to the login page.
  if (res.status === 401 && token) {
    setToken(null);
    window.dispatchEvent(new Event('streambox:session-expired'));
  }
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.fields);
  return data;
}
