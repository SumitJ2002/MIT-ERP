const base = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api/v1';

export async function api(path, { token, ...options } = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const csrf = document.cookie.split('; ').find(row => row.startsWith('csrftoken='))?.split('=')[1];
  const response = await fetch(`${base}${path}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(csrf && !['GET', 'HEAD', 'OPTIONS'].includes(method) ? { 'X-CSRFToken': decodeURIComponent(csrf) } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options?.headers },
  });
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.detail || JSON.stringify(body) || `Request failed (${response.status})`);
  return body;
}
