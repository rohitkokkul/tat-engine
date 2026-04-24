import React from 'react';

// ─── Design System ───────────────────────────────────────────────────────────
export const T = {
  bg:      '#07090f',
  surface: '#0d1117',
  card:    '#111827',
  raised:  '#1a2235',
  border:  'rgba(148,163,184,0.08)',
  borderHi:'rgba(148,163,184,0.18)',
  text:    '#f1f5f9',
  muted:   '#64748b',
  dim:     '#374151',

  safe:    '#10b981',
  risk:    '#f59e0b',
  critical:'#f97316',
  mild:    '#ef4444',
  severe:  '#dc2626',
  extreme: '#991b1b',
  blue:    '#3b82f6',
  purple:  '#8b5cf6',
  cyan:    '#06b6d4',
  orange:  '#f97316',
};

export const ZONE_COLORS: Record<string, string> = {
  SAFE:          T.safe,
  RISK:          T.risk,
  CRITICAL:      T.critical,
  MILD_DELAY:    T.mild,
  SEVERE_DELAY:  T.severe,
  EXTREME_DELAY: T.extreme,
};

// ─── Shared styles ────────────────────────────────────────────────────────────
export const cardStyle: React.CSSProperties = {
  background: T.card,
  border: `1px solid ${T.border}`,
  borderRadius: 10,
  padding: 20,
};

export const sectionTitle: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.8px',
  color: T.muted,
  marginBottom: 14,
  fontFamily: "'IBM Plex Mono', monospace",
};

// ─── KPI Card ─────────────────────────────────────────────────────────────────
export const KPI = ({
  label, value, sub, color = T.blue, delta, alert, tooltip,
}: {
  label: string; value: string | number; sub?: string;
  color?: string; delta?: string; alert?: boolean; tooltip?: string;
}) => (
  <div style={{
    ...cardStyle,
    borderLeft: `3px solid ${alert ? T.severe : color}`,
    background: alert ? 'rgba(220,38,38,0.06)' : T.card,
    padding: '16px 20px',
  }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 8, fontFamily: 'monospace' }}>
        {label}
      </div>
      {tooltip && (
        <div title={tooltip} style={{ cursor: 'help', opacity: 0.5 }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
        </div>
      )}
    </div>
    <div style={{ fontSize: 30, fontWeight: 800, color: alert ? T.severe : color, lineHeight: 1, letterSpacing: '-1px' }}>
      {value}
    </div>
    {sub && <div style={{ fontSize: 12, color: T.muted, marginTop: 6 }}>{sub}</div>}
    {delta && <div style={{ fontSize: 11, color: T.risk, marginTop: 4 }}>{delta}</div>}
  </div>
);

// ─── Zone Badge ───────────────────────────────────────────────────────────────
export const ZoneBadge = ({ zone }: { zone: string }) => {
  const c = ZONE_COLORS[zone] || T.muted;
  return (
    <span style={{
      background: `${c}18`, color: c,
      border: `1px solid ${c}40`,
      padding: '2px 8px', borderRadius: 99,
      fontSize: 10, fontWeight: 800,
      fontFamily: 'monospace', letterSpacing: '0.5px',
      whiteSpace: 'nowrap',
    }}>
      {zone?.replace('_', ' ')}
    </span>
  );
};

// ─── Alert Banner ─────────────────────────────────────────────────────────────
export const AlertBanners = ({ alerts }: { alerts: Array<{ level: string; message: string }> }) => {
  if (!alerts?.length) return null;
  const levelColor: Record<string, string> = { CRITICAL: T.severe, HIGH: T.critical, MEDIUM: T.risk };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 20 }}>
      {alerts.map((a, i) => (
        <div key={i} style={{
          display: 'flex', gap: 12, alignItems: 'center',
          background: `${levelColor[a.level] || T.risk}10`,
          border: `1px solid ${levelColor[a.level] || T.risk}40`,
          borderLeft: `3px solid ${levelColor[a.level] || T.risk}`,
          borderRadius: 8, padding: '10px 16px',
        }}>
          <span style={{ fontWeight: 800, fontSize: 11, color: levelColor[a.level], fontFamily: 'monospace' }}>
            ⚡ {a.level}
          </span>
          <span style={{ fontSize: 13, color: T.text }}>{a.message}</span>
        </div>
      ))}
    </div>
  );
};

// ─── Soft Loader ─────────────────────────────────────────────────────────────
export const SoftLoader = ({ loading }: { loading: boolean }) => (
  <div style={{
    position: 'absolute', top: 0, left: 0, right: 0, height: 2,
    zIndex: 100, overflow: 'hidden', pointerEvents: 'none',
    opacity: loading ? 1 : 0, transition: 'opacity 0.3s',
    background: 'rgba(59, 130, 246, 0.1)',
  }}>
    <div style={{
      height: '100%', background: T.blue,
      width: '30%', borderRadius: 1,
      animation: loading ? 'glide 1.5s infinite linear' : 'none',
    }} />
  </div>
);

// ─── Spinner ──────────────────────────────────────────────────────────────────
export const Spinner = ({ size = 28 }: { size?: number }) => (
  <div style={{
    width: size, height: size,
    border: `2px solid ${T.border}`,
    borderTopColor: T.blue,
    borderRadius: '50%',
    animation: 'spin 0.7s linear infinite',
  }} />
);

// ─── Section Header ───────────────────────────────────────────────────────────
export const SectionHeader = ({ title, sub, right }: {
  title: string; sub?: string; right?: React.ReactNode;
}) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
    <div>
      <h2 style={{ fontSize: 18, fontWeight: 800, color: T.text, margin: 0, letterSpacing: '-0.4px' }}>{title}</h2>
      {sub && <p style={{ fontSize: 13, color: T.muted, margin: '4px 0 0' }}>{sub}</p>}
    </div>
    {right}
  </div>
);

// ─── Btn ──────────────────────────────────────────────────────────────────────
export const Btn = ({
  children, onClick, variant = 'primary', disabled, small, style, icon,
}: {
  children: React.ReactNode; onClick?: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean; small?: boolean; style?: React.CSSProperties;
  icon?: React.ReactNode;
}) => {
  const vs = {
    primary: { background: T.blue, color: '#fff', border: 'none' },
    ghost:   { background: 'transparent', color: T.muted, border: `1px solid ${T.border}` },
    danger:  { background: T.severe, color: '#fff', border: 'none' },
  };
  return (
    <button onClick={onClick} disabled={disabled} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
      padding: small ? '5px 12px' : '10px 20px',
      borderRadius: 7, cursor: disabled ? 'not-allowed' : 'pointer',
      fontSize: small ? 12 : 13, fontWeight: 700, opacity: disabled ? 0.5 : 1,
      fontFamily: "'DM Sans', sans-serif", transition: 'all 0.15s',
      ...vs[variant], ...style,
    }}>
      {icon && <span style={{ display: 'flex' }}>{icon}</span>}
      {children}
    </button>
  );
};

// ─── MultiSelect / Filter ───────────────────────────────────────────────────
export const MultiSelect = ({
  label, value, options, onChange, disabled
}: {
  label: string; value: string; options: string[]; onChange: (v: string) => void; disabled?: boolean;
}) => {
  const [open, setOpen] = React.useState(false);
  const selected = value ? value.split(',') : [];
  
  const toggle = (opt: string) => {
    if (disabled) return;
    let next = selected.includes(opt) 
      ? selected.filter(s => s !== opt)
      : [...selected, opt];
    onChange(next.join(','));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, position: 'relative', width: 160, opacity: disabled ? 0.6 : 1 }}>
      <label style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: T.muted }}>
        {label}
      </label>
      <div 
        onClick={() => !disabled && setOpen(!open)}
        style={{
          background: T.raised, border: `1px solid ${T.border}`, borderRadius: 7,
          padding: '7px 10px', color: value ? T.text : T.muted,
          fontSize: 12, cursor: disabled ? 'not-allowed' : 'pointer', display: 'flex', justifyContent: 'space-between',
          alignItems: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
        }}
      >
        <span>{selected.length === 0 ? `All ${label}s` : selected.length === 1 ? selected[0] : `${selected.length} Selected`}</span>
        {!disabled && <span style={{ fontSize: 8 }}>▼</span>}
      </div>
      
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 998 }} />
          <div style={{
            position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4,
            background: T.card, border: `1px solid ${T.borderHi}`, borderRadius: 8,
            zIndex: 999, maxHeight: 200, overflowY: 'auto', boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
            padding: 4
          }}>
            <div 
              onClick={() => { onChange(''); setOpen(false); }}
              style={{ padding: '6px 10px', fontSize: 12, cursor: 'pointer', color: !value ? T.blue : T.text, fontWeight: !value ? 700 : 400 }}
            >
              All {label}s
            </div>
            {options.map(o => (
              <div 
                key={o} 
                onClick={() => toggle(o)}
                style={{ 
                  padding: '6px 10px', fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8,
                  background: selected.includes(o) ? `${T.blue}15` : 'transparent',
                  color: selected.includes(o) ? T.blue : T.text,
                  borderRadius: 4
                }}
              >
                <input type="checkbox" checked={selected.includes(o)} readOnly style={{ pointerEvents: 'none' }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{o}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export const FilterSelect = ({
  label, value, options, onChange,
}: {
  label: string; value: string; options: string[]; onChange: (v: string) => void;
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    <label style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: T.muted }}>
      {label}
    </label>
    <select value={value} onChange={e => onChange(e.target.value)} style={{
      background: T.raised, border: `1px solid ${T.border}`, borderRadius: 7,
      padding: '7px 10px', color: value ? T.text : T.muted,
      fontSize: 13, outline: 'none', fontFamily: 'inherit',
    }}>
      <option value="">All {label}s</option>
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  </div>
);

// ─── Empty State ──────────────────────────────────────────────────────────────
export const Empty = ({ msg = "No data available" }: { msg?: string }) => (
  <div style={{ textAlign: 'center', padding: '48px 20px', color: T.muted }}>
    <div style={{ fontSize: 32, marginBottom: 10 }}>◌</div>
    <div style={{ fontSize: 13 }}>{msg}</div>
  </div>
);

// ─── Inject global CSS ────────────────────────────────────────────────────────
const style = document.createElement('style');
style.textContent = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  html, body, #root { height: 100%; background: #07090f; }
  body { font-family: 'DM Sans', sans-serif; color: #f1f5f9; }
  @keyframes spin { to { transform: rotate(360deg); } }
  ::-webkit-scrollbar { width: 5px; height: 5px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: rgba(148,163,184,0.15); border-radius: 99px; }
  input[type=date]::-webkit-calendar-picker-indicator { filter: invert(0.5); }
  select option { background: #1a2235; }
  * { transition: background 0.12s, border-color 0.12s; }
  @keyframes glide {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(400%); }
  }
`;
document.head.appendChild(style);
