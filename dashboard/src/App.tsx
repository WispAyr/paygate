import React, { useState, useEffect, useCallback } from 'react';
import { api } from './lib/api';

const formatGBP = (pence: number) => `£${(pence / 100).toFixed(2)}`;
const statusColors: Record<string, string> = {
  active: '#10b981', succeeded: '#10b981', pending: '#f59e0b', onboarding: '#3b82f6',
  processing: '#3b82f6', restricted: '#ef4444', disabled: '#6b7280', failed: '#ef4444',
  refunded: '#8b5cf6', partially_refunded: '#a78bfa',
};

function Badge({ status }: { status: string }) {
  return <span style={{
    background: (statusColors[status] || '#6b7280') + '20',
    color: statusColors[status] || '#6b7280',
    padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
  }}>{status}</span>;
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <div style={{ background: '#1e1e2e', borderRadius: 12, padding: 20, border: '1px solid #2a2a3e' }}>
    <h3 style={{ margin: '0 0 16px', color: '#a0a0c0', fontSize: 13, textTransform: 'uppercase', letterSpacing: 1 }}>{title}</h3>
    {children}
  </div>;
}

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <div style={{ background: '#1e1e2e', borderRadius: 12, padding: 20, border: '1px solid #2a2a3e', textAlign: 'center' }}>
    <div style={{ color: '#a0a0c0', fontSize: 12, marginBottom: 8 }}>{label}</div>
    <div style={{ color: '#e0e0ff', fontSize: 28, fontWeight: 700 }}>{value}</div>
    {sub && <div style={{ color: '#666', fontSize: 12, marginTop: 4 }}>{sub}</div>}
  </div>;
}

export default function App() {
  const [apiKey, setApiKey] = useState(localStorage.getItem('paygate_admin_key') || '');
  const [authed, setAuthed] = useState(!!apiKey);
  const [tab, setTab] = useState<'overview' | 'merchants' | 'transactions' | 'tenants'>('overview');
  const [stats, setStats] = useState<any>(null);
  const [merchants, setMerchants] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [tenants, setTenants] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      const [s, m, t, p, tn] = await Promise.all([
        api.stats(), api.merchants(), api.transactions(), api.payouts(), api.tenants().catch(() => []),
      ]);
      setStats(s); setMerchants(m); setTransactions(t); setPayouts(p); setTenants(tn);
    } catch (e: any) { setError(e.message); }
  }, []);

  useEffect(() => { if (authed) load(); }, [authed, load]);

  if (!authed) {
    return <div style={{ ...pageStyle, display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
      <div style={{ background: '#1e1e2e', padding: 40, borderRadius: 16, border: '1px solid #2a2a3e', width: 360 }}>
        <h1 style={{ color: '#e0e0ff', marginBottom: 24 }}>🔐 PayGate</h1>
        <input placeholder="Admin API Key" type="password" value={apiKey}
          onChange={e => setApiKey(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { localStorage.setItem('paygate_admin_key', apiKey); setAuthed(true); } }}
          style={inputStyle} />
        <button onClick={() => { localStorage.setItem('paygate_admin_key', apiKey); setAuthed(true); }}
          style={btnStyle}>Login</button>
      </div>
    </div>;
  }

  return <div style={pageStyle}>
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
      <div>
        <h1 style={{ color: '#e0e0ff', margin: 0 }}>💳 PayGate</h1>
        <p style={{ color: '#666', margin: '4px 0 0' }}>Shared Payment Service Dashboard</p>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        {(['overview', 'merchants', 'transactions', 'tenants'] as const).map(t =>
          <button key={t} onClick={() => setTab(t)}
            style={{ ...tabStyle, ...(tab === t ? { background: '#3b82f6', color: '#fff' } : {}) }}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        )}
        <button onClick={() => { localStorage.removeItem('paygate_admin_key'); setAuthed(false); }}
          style={{ ...tabStyle, color: '#ef4444' }}>Logout</button>
      </div>
    </header>

    {error && <div style={{ background: '#ef444420', color: '#ef4444', padding: 12, borderRadius: 8, marginBottom: 16 }}>{error}</div>}

    {tab === 'overview' && stats && <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, marginBottom: 24 }}>
        <StatCard label="Total Revenue" value={formatGBP(stats.transactions.total_revenue)} sub={`${stats.transactions.successful} successful`} />
        <StatCard label="Platform Fees" value={formatGBP(stats.transactions.total_fees)} />
        <StatCard label="Transactions" value={stats.transactions.total_transactions} sub={`${stats.transactions.failed} failed`} />
        <StatCard label="Merchants" value={stats.merchants.count} sub={`${stats.merchants.active} active`} />
      </div>
      <Card title="Merchant Payouts">
        <table style={tableStyle}><thead><tr>
          <th style={thStyle}>Merchant</th><th style={thStyle}>Status</th><th style={thStyle}>Transactions</th>
          <th style={thStyle}>Earned</th><th style={thStyle}>Fees Paid</th>
        </tr></thead><tbody>
          {payouts.map((p: any) => <tr key={p.id}>
            <td style={tdStyle}>{p.name}</td><td style={tdStyle}><Badge status={p.status} /></td>
            <td style={tdStyle}>{p.transaction_count}</td><td style={tdStyle}>{formatGBP(p.total_earned)}</td>
            <td style={tdStyle}>{formatGBP(p.total_fees_paid)}</td>
          </tr>)}
        </tbody></table>
      </Card>
    </div>}

    {tab === 'merchants' && <Card title="Connected Accounts">
      <table style={tableStyle}><thead><tr>
        <th style={thStyle}>ID</th><th style={thStyle}>Name</th><th style={thStyle}>Email</th>
        <th style={thStyle}>Stripe</th><th style={thStyle}>Status</th><th style={thStyle}>Created</th>
      </tr></thead><tbody>
        {merchants.map((m: any) => <tr key={m.id}>
          <td style={tdStyle}><code>{m.id}</code></td><td style={tdStyle}>{m.name}</td>
          <td style={tdStyle}>{m.email}</td><td style={tdStyle}><code>{m.stripe_account_id || '—'}</code></td>
          <td style={tdStyle}><Badge status={m.status} /></td>
          <td style={tdStyle}>{new Date(m.created_at).toLocaleDateString()}</td>
        </tr>)}
      </tbody></table>
    </Card>}

    {tab === 'transactions' && <Card title="Recent Transactions">
      <table style={tableStyle}><thead><tr>
        <th style={thStyle}>ID</th><th style={thStyle}>Merchant</th><th style={thStyle}>Amount</th>
        <th style={thStyle}>Fee</th><th style={thStyle}>Status</th><th style={thStyle}>Date</th>
      </tr></thead><tbody>
        {transactions.map((t: any) => <tr key={t.id}>
          <td style={tdStyle}><code>{t.id}</code></td><td style={tdStyle}>{t.merchant_id}</td>
          <td style={tdStyle}>{formatGBP(t.amount)}</td><td style={tdStyle}>{formatGBP(t.platform_fee)}</td>
          <td style={tdStyle}><Badge status={t.status} /></td>
          <td style={tdStyle}>{new Date(t.created_at).toLocaleString()}</td>
        </tr>)}
      </tbody></table>
    </Card>}

    {tab === 'tenants' && <Card title="Tenants">
      <table style={tableStyle}><thead><tr>
        <th style={thStyle}>ID</th><th style={thStyle}>Name</th><th style={thStyle}>Fee %</th>
        <th style={thStyle}>Callback</th><th style={thStyle}>Active</th>
      </tr></thead><tbody>
        {(Array.isArray(tenants) ? tenants : []).map((t: any) => <tr key={t.id}>
          <td style={tdStyle}><code>{t.id}</code></td><td style={tdStyle}>{t.name}</td>
          <td style={tdStyle}>{t.platform_fee_percent}%</td>
          <td style={tdStyle} title={t.webhook_callback_url}>{t.webhook_callback_url?.slice(0, 40) || '—'}</td>
          <td style={tdStyle}>{t.active ? '✅' : '❌'}</td>
        </tr>)}
      </tbody></table>
    </Card>}
  </div>;
}

const pageStyle: React.CSSProperties = { background: '#13131f', color: '#e0e0ff', minHeight: '100vh', padding: 32, fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' };
const inputStyle: React.CSSProperties = { width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #2a2a3e', background: '#13131f', color: '#e0e0ff', marginBottom: 12, fontSize: 14, boxSizing: 'border-box' };
const btnStyle: React.CSSProperties = { width: '100%', padding: '10px 14px', borderRadius: 8, border: 'none', background: '#3b82f6', color: '#fff', cursor: 'pointer', fontSize: 14, fontWeight: 600 };
const tabStyle: React.CSSProperties = { padding: '6px 16px', borderRadius: 8, border: '1px solid #2a2a3e', background: 'transparent', color: '#a0a0c0', cursor: 'pointer', fontSize: 13 };
const tableStyle: React.CSSProperties = { width: '100%', borderCollapse: 'collapse' };
const thStyle: React.CSSProperties = { textAlign: 'left', padding: '8px 12px', borderBottom: '1px solid #2a2a3e', color: '#666', fontSize: 12, fontWeight: 600 };
const tdStyle: React.CSSProperties = { padding: '10px 12px', borderBottom: '1px solid #1a1a2a', fontSize: 13 };
