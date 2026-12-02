const base = import.meta.env.VITE_API_URL || '/api/v1';

const fieldLabels = {
  account_password: 'Account password',
  account_username: 'Account username',
  admission_number: 'Admission number',
  agreed_fee: 'Agreed fee',
  course: 'Course',
  department: 'Department',
  email: 'Email',
  enrollment_modules: 'Module enrollments',
  module_ids: 'Course modules',
  name: 'Name',
  package: 'Fixed package',
  student: 'Student',
};

function fieldLabel(field) {
  return fieldLabels[field] || field.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

function validationMessage(field, value) {
  const message = String(value);
  if (message.toLowerCase().includes('already exists in this department')) {
    return 'A course with this name already exists in the selected department. Choose another name or edit the existing course.';
  }
  if (message.toLowerCase().includes('account with this email already exists')) {
    return 'This email is already linked to an account. Use another email address, or leave the email blank to use the generated account address.';
  }
  if (field === 'admission_number' && message.toLowerCase().includes('already been used')) {
    return 'This admission number belongs to a previous student account and cannot be reused. Enter a new admission number to continue.';
  }
  if (message.toLowerCase() === 'this field is required.') {
    return 'This field is required. Enter a value before saving.';
  }
  return message;
}

function formatApiError(body, statusCode, retryAfter) {
  if (statusCode === 429) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return `Too many requests. Please wait ${Math.ceil(seconds)} second${Math.ceil(seconds) === 1 ? '' : 's'} before trying again.`;
    }
    return body?.detail || 'Too many requests. Please wait a moment before trying again.';
  }
  if (body?.detail) {
    const detail = String(body.detail);
    if (detail.startsWith('CSRF Failed:')) {
      return 'Your session could not be verified. Refresh the page, sign in again, and retry the action.';
    }
    return detail;
  }

  if (body && typeof body === 'object') {
    const messages = Object.entries(body).flatMap(([field, values]) => {
      const list = Array.isArray(values) ? values : [values];
      return list.map(value => {
        const label = field === 'non_field_errors' ? '' : `${fieldLabel(field)}: `;
        return `${label}${validationMessage(field, value)}`;
      });
    });
    if (messages.length) return messages.join('\n');
  }

  if (statusCode === 401) return 'Your session has expired or you are not signed in. Sign in again, then retry the action.';
  if (statusCode === 403) return 'You do not have permission to complete this action, or your session could not be verified. Refresh the page and sign in again.';
  if (statusCode === 404) return 'The requested record or page could not be found. Refresh the page and try again.';
  if (statusCode >= 500) return `The server encountered an unexpected error (HTTP ${statusCode}). Refresh the record list before retrying. If the problem continues, share this message with the administrator.`;
  return `The request could not be completed (HTTP ${statusCode}). Review the form fields and try again.`;
}

const listCache = new Map();
const LIST_CACHE_MAX = 60;
const LIST_CACHE_TTL_MS = 30000;

export function readApiCache(key, { allowStale = false } = {}) {
  const entry = listCache.get(key);
  if (!entry) return null;
  if (!allowStale && Date.now() - entry.ts > LIST_CACHE_TTL_MS) return null;
  return entry.data;
}

export function writeApiCache(key, data) {
  if (listCache.size >= LIST_CACHE_MAX) {
    const oldestKey = listCache.keys().next().value;
    if (oldestKey !== undefined) listCache.delete(oldestKey);
  }
  listCache.set(key, { ts: Date.now(), data });
}

export function invalidateApiCache(prefix = '') {
  if (!prefix) {
    listCache.clear();
    return;
  }
  for (const key of Array.from(listCache.keys())) {
    if (key.startsWith(prefix)) listCache.delete(key);
  }
}

export async function api(path, { token, ...options } = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const csrf = document.cookie.split('; ').find(row => row.startsWith('csrftoken='))?.split('=')[1];
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  let response;
  try {
    response = await fetch(`${base}${path}`, {
      ...options,
      credentials: 'include',
      headers: { ...(!isFormData ? { 'Content-Type': 'application/json' } : {}), ...(csrf && !['GET', 'HEAD', 'OPTIONS'].includes(method) ? { 'X-CSRFToken': decodeURIComponent(csrf) } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options?.headers },
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('Could not reach the ERP server. Check that the API is running, then refresh the page and retry.');
  }

  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(formatApiError(body, response.status, response.headers.get('Retry-After')));
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) invalidateApiCache();
  return body;
}
