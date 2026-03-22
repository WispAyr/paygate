const API_KEY = localStorage.getItem('paygate_admin_key') || '';

async function apiFetch(path: string) {
  const res = await fetch(path, { headers: { 'x-api-key': API_KEY } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

export const api = {
  stats: () => apiFetch('/api/stats'),
  merchants: () => apiFetch('/api/merchants'),
  transactions: (params = '') => apiFetch(`/api/transactions${params ? '?' + params : ''}`),
  payouts: () => apiFetch('/api/payouts'),
  tenants: () => apiFetch('/api/tenants'),
  health: () => apiFetch('/api/health'),
};
