// ─── TRENDS PAGE ──────────────────────────────────────────────────────────────
import React, { useEffect, useState, useCallback } from 'react';
import { getTrends, getRootCause, getWarehouse, uploadFile, api } from '../utils/api';
import { useNavigate } from 'react-router-dom';
import type { Filters } from '../utils/api';
import { useFilters } from '../utils/FilterContext';
import { SectionHeader, Spinner, T, cardStyle, ZONE_COLORS, Empty, Btn, ZoneBadge, SoftLoader } from '../components/UI';
import FilterBar from '../components/FilterBar';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, Cell, Area, AreaChart,
} from 'recharts';
import { Upload, CheckCircle, AlertTriangle, RefreshCw, Download } from 'lucide-react';

// ─── Trends ───────────────────────────────────────────────────────────────────
export function TrendsPage() {
  const [data, setData]       = useState<any[]>([]);
  const [groupBy, setGroupBy] = useState<'date' | 'hour'>('date');
  const { filters, setFilters } = useFilters();
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getTrends({ group_by: groupBy, ...filters });
      setData(res.data.trends);
    } finally { setLoading(false); }
  }, [groupBy, filters]);

  useEffect(() => { load(); }, [load]);

  return (
    <div style={{ position: 'relative', padding: '24px 28px' }}>
      <SoftLoader loading={loading} />
      <SectionHeader
        title="Trends & Cohorts"
        sub="Time-series of TAT performance and zone distribution"
        right={
          <div style={{ display: 'flex', gap: 6 }}>
            {(['date', 'hour'] as const).map(g => (
              <Btn key={g} onClick={() => setGroupBy(g)} variant={groupBy === g ? 'primary' : 'ghost'} small>
                By {g}
              </Btn>
            ))}
          </div>
        }
      />
      <FilterBar value={filters} onChange={setFilters} />

      {(loading && data.length === 0) ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><Spinner size={36} /></div>
      ) : data.length === 0 ? <Empty msg="No trend data. Upload data with timestamps." /> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* IN/OUT TAT % line chart */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
              IN TAT % vs OUT TAT % Over Time
            </div>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={data} margin={{ left: 0, right: 20, top: 5, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={T.border} />
                <XAxis dataKey="period" tick={{ fontSize: 10, fill: T.muted }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: T.muted }} unit="%" />
                <Tooltip contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, fontSize: 12 }}
                  formatter={(v: number, n: string) => [`${v.toFixed(1)}%`, n]} />
                <Legend wrapperStyle={{ fontSize: 12, color: T.muted }} />
                <Line type="monotone" dataKey="in_tat_percent" name="IN TAT %" stroke={T.safe} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="out_tat_percent" name="OUT TAT %" stroke={T.severe} strokeWidth={2} dot={false} strokeDasharray="5 4" />
                <Line type="monotone" dataKey="critical_pct" name="Critical %" stroke={T.critical} strokeWidth={1.5} dot={false} strokeDasharray="3 3" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Zone stacked area */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
              Zone Distribution Trend (Stacked Area)
            </div>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={data} margin={{ left: 0, right: 20, top: 5, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={T.border} />
                <XAxis dataKey="period" tick={{ fontSize: 10, fill: T.muted }} />
                <YAxis tick={{ fontSize: 10, fill: T.muted }} unit="%" />
                <Tooltip contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, fontSize: 12 }}
                  formatter={(v: number, n: string) => [`${v.toFixed(1)}%`, n.replace('_pct','').replace('_',' ')]} />
                {['safe_pct','risk_pct','critical_pct','mild_delay_pct','severe_delay_pct','extreme_delay_pct'].map((key, i) => {
                  const zones = ['SAFE','RISK','CRITICAL','MILD_DELAY','SEVERE_DELAY','EXTREME_DELAY'];
                  return (
                    <Area key={key} type="monotone" dataKey={key} name={zones[i]}
                      stackId="1" stroke={ZONE_COLORS[zones[i]]} fill={`${ZONE_COLORS[zones[i]]}60`} strokeWidth={1} />
                  );
                })}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Root Cause Explorer ──────────────────────────────────────────────────────
export function RootCausePage() {
  const [data, setData]       = useState<any[]>([]);
  const [groupBy, setGroupBy] = useState('warehouse');
  const { filters, setFilters } = useFilters();
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getRootCause(groupBy, filters);
      setData(res.data.segments);
    } finally { setLoading(false); }
  }, [groupBy, filters]);

  useEffect(() => { load(); }, [load]);

  const dims = ['warehouse', 'channel', 'operation_type', 'client'];

  return (
    <div style={{ position: 'relative', padding: '24px 28px' }}>
      <SoftLoader loading={loading} />
      <SectionHeader
        title="Root Cause Explorer"
        sub="Identify which dimension is driving TAT breaches"
        right={
          <div style={{ display: 'flex', gap: 6 }}>
            {dims.map(d => (
              <Btn key={d} onClick={() => setGroupBy(d)} variant={groupBy === d ? 'primary' : 'ghost'} small>
                {d.replace('_', ' ')}
              </Btn>
            ))}
          </div>
        }
      />
      <FilterBar value={filters} onChange={setFilters} />

      {(loading && data.length === 0) ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><Spinner size={36} /></div>
      ) : data.length === 0 ? <Empty /> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {/* OUT TAT % bar */}
            <div style={{ ...cardStyle }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
                OUT TAT % by {groupBy.replace('_', ' ')}
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data} layout="vertical" margin={{ left: 10, right: 20, top: 5, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={T.border} horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: T.muted }} unit="%" />
                  <YAxis type="category" dataKey="segment" tick={{ fontSize: 10, fill: T.muted }} width={110} />
                  <Tooltip contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, fontSize: 12 }}
                    formatter={(v: number) => [`${v.toFixed(1)}%`, 'OUT TAT %']} />
                  <Bar dataKey="out_tat_percent" name="OUT TAT %" radius={[0,4,4,0]}>
                    {data.map((d: any, i: number) => (
                      <Cell key={i} fill={d.out_tat_percent > 30 ? T.severe : d.out_tat_percent > 15 ? T.risk : T.safe} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Critical % bar */}
            <div style={{ ...cardStyle }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
                CRITICAL % by {groupBy.replace('_', ' ')}
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data} layout="vertical" margin={{ left: 10, right: 20, top: 5, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={T.border} horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: T.muted }} unit="%" />
                  <YAxis type="category" dataKey="segment" tick={{ fontSize: 10, fill: T.muted }} width={110} />
                  <Tooltip contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, fontSize: 12 }}
                    formatter={(v: number) => [`${v.toFixed(1)}%`, 'Critical %']} />
                  <Bar dataKey="critical_percent" name="Critical %" fill={T.critical} radius={[0,4,4,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Segment table */}
          <div style={{ ...cardStyle }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr>
                    {['Segment','Orders','IN TAT %','OUT TAT %','Critical %','Near Breach %','Efficiency'].map(h => (
                      <th key={h} style={{ padding: '9px 10px', textAlign: h === 'Segment' ? 'left' : 'right', background: T.raised, color: T.muted, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: `1px solid ${T.border}`, fontFamily: 'monospace' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.map((seg: any, i: number) => (
                    <tr key={i} style={{ borderBottom: `1px solid ${T.border}` }}
                      onMouseEnter={e => (e.currentTarget.style.background = T.raised)}
                      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '9px 10px', color: T.text, fontWeight: 600 }}>{seg.segment}</td>
                      <td style={{ padding: '9px 10px', textAlign: 'right', color: T.muted }}>{seg.total?.toLocaleString()}</td>
                      <td style={{ padding: '9px 10px', textAlign: 'right', color: T.safe, fontFamily: 'monospace' }}>{seg.in_tat_percent?.toFixed(1)}%</td>
                      <td style={{ padding: '9px 10px', textAlign: 'right', fontFamily: 'monospace' }}>
                        <span style={{ color: seg.out_tat_percent > 20 ? T.severe : T.muted }}>{seg.out_tat_percent?.toFixed(1)}%</span>
                      </td>
                      <td style={{ padding: '9px 10px', textAlign: 'right', fontFamily: 'monospace' }}>
                        <span style={{ color: seg.critical_percent > 15 ? T.critical : T.muted }}>{seg.critical_percent?.toFixed(1)}%</span>
                      </td>
                      <td style={{ padding: '9px 10px', textAlign: 'right', fontFamily: 'monospace', color: T.muted }}>{seg.near_breach_percent?.toFixed(1)}%</td>
                      <td style={{ padding: '9px 10px', textAlign: 'right' }}>
                        <span style={{ color: seg.efficiency_score < 40 ? T.severe : T.safe, fontFamily: 'monospace', fontWeight: 700 }}>
                          {seg.efficiency_score?.toFixed(1)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Optimization Panel ───────────────────────────────────────────────────────
export function OptimizationPage() {
  const [data, setData]       = useState<any[]>([]);
  const { filters, setFilters } = useFilters();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getWarehouse(filters).then(res => { setData(res.data.warehouses); setLoading(false); }).catch(() => setLoading(false));
  }, [filters]);

  const best  = data[0];
  const worst = data[data.length - 1];
  const imbalance = best && worst ? (best.efficiency_score - worst.efficiency_score) : 0;

  const actions = [
    { condition: imbalance > 40, level: 'CRITICAL', action: `Load imbalance of ${imbalance.toFixed(0)} pts between ${best?.warehouse} and ${worst?.warehouse}. Reroute orders from ${worst?.warehouse} immediately.` },
    { condition: (worst?.out_tat_percent ?? 0) > 40, level: 'HIGH', action: `${worst?.warehouse} has ${worst?.out_tat_percent?.toFixed(1)}% OUT TAT. Assign surge capacity and investigate bottleneck.` },
    { condition: (worst?.critical_percent ?? 0) > 25, level: 'HIGH', action: `${worst?.warehouse} has ${worst?.critical_percent?.toFixed(1)}% orders in CRITICAL zone. Fast-track SLA review needed.` },
    { condition: imbalance > 20 && imbalance <= 40, level: 'MEDIUM', action: `Moderate imbalance (${imbalance.toFixed(0)} pts). Consider redistributing OUTBOUND operations to higher-efficiency warehouses.` },
    { condition: (data.filter(w => w.near_breach_percent > 60)).length > 2, level: 'MEDIUM', action: 'Multiple warehouses have >60% near-breach orders. System-wide capacity review needed.' },
    { condition: true, level: 'INFO', action: `Best performer: ${best?.warehouse} (Eff: ${best?.efficiency_score?.toFixed(1)}). Use as benchmark for process standardization.` },
  ].filter(a => a.condition);

  const levelColor: Record<string, string> = { CRITICAL: T.severe, HIGH: T.critical, MEDIUM: T.risk, INFO: T.blue };

  return (
    <div style={{ position: 'relative', padding: '24px 28px' }}>
      <SoftLoader loading={loading} />
      <SectionHeader title="Optimization Panel" sub="Load imbalance detection, best/worst comparison, and action recommendations" />
      <FilterBar value={filters} onChange={setFilters} />

      {(loading && data.length === 0) ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><Spinner size={36} /></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Best vs worst */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {[{ label: '🏆 Best Performer', wh: best, color: T.safe },
              { label: '⚠ Needs Attention', wh: worst, color: T.severe }].map(({ label, wh, color }) => (
              <div key={label} style={{ ...cardStyle, borderLeft: `3px solid ${color}` }}>
                <div style={{ fontSize: 11, fontWeight: 700, color, marginBottom: 12, fontFamily: 'monospace' }}>{label}</div>
                {wh ? (
                  <>
                    <div style={{ fontSize: 20, fontWeight: 800, color: T.text, marginBottom: 14 }}>{wh.warehouse}</div>
                    {[
                      ['Efficiency Score', `${wh.efficiency_score?.toFixed(1)} / 100`],
                      ['IN TAT %',         `${wh.in_tat_percent?.toFixed(1)}%`],
                      ['OUT TAT %',        `${wh.out_tat_percent?.toFixed(1)}%`],
                      ['Critical %',       `${wh.critical_percent?.toFixed(1)}%`],
                      ['Near Breach %',    `${wh.near_breach_percent?.toFixed(1)}%`],
                      ['Load Factor',      `${(wh.load_factor * 100)?.toFixed(0)}%`],
                    ].map(([k, v]) => (
                      <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: `1px solid ${T.border}`, fontSize: 13 }}>
                        <span style={{ color: T.muted }}>{k}</span>
                        <span style={{ color: T.text, fontFamily: 'monospace', fontWeight: 600 }}>{v}</span>
                      </div>
                    ))}
                  </>
                ) : <div style={{ color: T.muted }}>No data</div>}
              </div>
            ))}
          </div>

          {/* Load imbalance chart */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
              Efficiency Score Comparison — Load Imbalance: {imbalance.toFixed(1)} pts
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={data} margin={{ left: 0, right: 20, top: 5, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                <XAxis dataKey="warehouse" tick={{ fontSize: 11, fill: T.muted }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: T.muted }} />
                <Tooltip contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, fontSize: 12 }}
                  formatter={(v: number) => [`${v.toFixed(1)}`, 'Efficiency Score']} />
                <Bar dataKey="efficiency_score" name="Efficiency" radius={[4,4,0,0]}>
                  {data.map((w: any, i: number) => (
                    <Cell key={i} fill={w.efficiency_score < 40 ? T.severe : w.efficiency_score < 60 ? T.risk : T.safe} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Action recommendations */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
              Recommended Actions — Priority Ordered
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {actions.map((a, i) => (
                <div key={i} style={{
                  display: 'flex', gap: 12, alignItems: 'flex-start',
                  background: T.raised, borderRadius: 8, padding: '12px 14px',
                  borderLeft: `3px solid ${levelColor[a.level]}`,
                }}>
                  <span style={{ fontWeight: 800, fontSize: 10, color: levelColor[a.level], fontFamily: 'monospace', flexShrink: 0, marginTop: 2 }}>
                    {a.level}
                  </span>
                  <span style={{ fontSize: 13, color: T.text, lineHeight: 1.5 }}>{a.action}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Upload Page ──────────────────────────────────────────────────────────────
export function UploadPage() {
  const [file, setFile]       = useState<File | null>(null);
  const [result, setResult]   = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [step, setStep] = useState(0);
  const [dragging, setDragging] = useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const steps = [
    "Reading file structure...",
    "Validating row schemas...",
    "Computing TAT breaches...",
    "Normalizing warehouse data...",
    "Analyzing operational risks...",
    "Finalizing ingestion..."
  ];

  useEffect(() => {
    let timer: any;
    if (loading) {
      timer = setInterval(() => {
        setUploadProgress(p => (p < 92 ? p + (95 - p) * 0.1 : p));
        setStep(s => (s + 1) % steps.length);
      }, 1500);
    } else {
      setUploadProgress(0);
      setStep(0);
    }
    return () => clearInterval(timer);
  }, [loading]);

  const handle = async (f: File, isFinal = false) => {
    if (!isFinal) setFile(f);
    setResult(null); 
    setLoading(true);
    try {
      const res = await uploadFile(f, !isFinal);
      setResult(res.data);
    } catch (e: any) {
      setResult({ status: 'ERROR', message: e.response?.data?.message || String(e) });
    } finally { setLoading(false); }
  };

  const downloadErrors = () => {
    if (!result?.error_detail) return;
    const csvHeader = "Row,Error Reason\n";
    const csvRows = result.error_detail.map((e: any) => `${e.row},"${String(e.reason).replace(/"/g, '""')}"`).join("\n");
    const blob = new Blob([csvHeader + csvRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'tat_validation_errors.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 100);
  };

  return (
    <div style={{ padding: '24px 28px' }}>
      <SectionHeader title="Data Upload" sub="Upload CSV or Excel. All derived fields computed automatically on ingest." />

      <div
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) handle(f); }}
        onClick={() => fileRef.current?.click()}
        style={{
          border: `2px dashed ${dragging ? T.blue : T.borderHi}`,
          borderRadius: 12, padding: '56px 32px', textAlign: 'center', cursor: 'pointer',
          background: dragging ? `${T.blue}08` : T.surface, marginBottom: 20,
          transition: 'all 0.2s',
        }}
      >
        <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }}
          onChange={e => { const f = e.target.files?.[0]; if (f) handle(f); }} />
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
            <div style={{ position: 'relative', width: 60, height: 60 }}>
              <Spinner size={60} />
              <div style={{ 
                position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', 
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, fontWeight: 800, color: T.blue, fontFamily: 'monospace'
              }}>
                {Math.round(uploadProgress)}%
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
              <div style={{ color: T.text, fontSize: 16, fontWeight: 600 }}>Processing Engine Active</div>
              <div style={{ color: T.muted, fontSize: 13, fontFamily: 'monospace' }}>
                <span style={{ color: T.blue }}>➜</span> {steps[step]}
              </div>
              
              <div style={{ 
                width: 300, height: 4, background: T.raised, borderRadius: 2, 
                overflow: 'hidden', marginTop: 8, border: `1px solid ${T.border}` 
              }}>
                <div style={{ 
                  width: `${uploadProgress}%`, height: '100%', 
                  background: `linear-gradient(90deg, ${T.blue}, #818cf8)`,
                  boxShadow: `0 0 10px ${T.blue}40`,
                  transition: 'all 0.4s cubic-bezier(0.4, 0, 0.2, 1)' 
                }} />
              </div>
            </div>
            <div style={{ color: T.dim, fontSize: 11 }}>Uploading: {file?.name}</div>
          </div>
        ) : (
          <>
            <Upload size={44} color={T.blue} style={{ marginBottom: 14, opacity: 0.7 }} />
            <div style={{ fontSize: 18, fontWeight: 700, color: T.text, marginBottom: 6 }}>Drop file here or click to browse</div>
            <div style={{ fontSize: 13, color: T.muted, marginBottom: 16 }}>Supports .csv, .xlsx, .xls</div>
            <div style={{ display: 'inline-block', background: T.raised, border: `1px solid ${T.border}`, borderRadius: 99, padding: '5px 16px', fontSize: 11, color: T.muted, fontFamily: 'monospace' }}>
              Required: order_code · tat_date · warehouse · operation_type · status · units
            </div>
          </>
        )}
      </div>

      {result && (
        <div style={{
          ...cardStyle,
          borderLeft: `3px solid ${result.status === 'SUCCESS' ? T.safe : T.severe}`,
          background: result.status === 'SUCCESS' ? 'rgba(16,185,129,0.05)' : 'rgba(220,38,38,0.05)',
        }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10 }}>
            {result.status === 'SUCCESS' || result.status === 'READY_FOR_CONFIRM'
              ? <CheckCircle size={20} color={T.safe} />
              : <AlertTriangle size={20} color={T.severe} />}
            <span style={{ fontWeight: 700, color: result.status === 'SUCCESS' || result.status === 'READY_FOR_CONFIRM' ? T.safe : T.severe, fontSize: 15 }}>
              {result.status.replace(/_/g, ' ')}
            </span>
          </div>
          <p style={{ fontSize: 13, color: T.text, marginBottom: 10 }}>{result.message}</p>
          
          {result.status === 'READY_FOR_CONFIRM' && (
            <div style={{ marginBottom: 16 }}>
              <Btn onClick={() => file && handle(file, true)} icon={<RefreshCw size={14}/>}>Finalize Ingest & Refresh Dashboards</Btn>
            </div>
          )}
          {result.status === 'SUCCESS' && (
            <div style={{ display: 'flex', gap: 20 }}>
              {[['Inserted', result.inserted], ['Skipped', result.skipped], ['Errors', result.errors]].map(([k, v]) => (
                <div key={k}>
                  <div style={{ fontSize: 22, fontWeight: 800, color: T.text }}>{v}</div>
                  <div style={{ fontSize: 11, color: T.muted, textTransform: 'uppercase', letterSpacing: '0.4px', fontFamily: 'monospace' }}>{k}</div>
                </div>
              ))}
            </div>
          )}
           {result.error_detail?.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div style={{ fontSize: 11, color: T.muted, fontFamily: 'monospace' }}>VALIDATION ERRORS ({result.error_detail.length}):</div>
                <Btn onClick={downloadErrors} variant="ghost" small icon={<Download size={12}/>}>Download Error File</Btn>
              </div>
              {result.error_detail.slice(0, 10).map((e: any, i: number) => (
                <div key={i} style={{ fontSize: 12, color: T.muted, background: T.raised, borderRadius: 6, padding: '5px 10px', marginBottom: 4 }}>
                  <span style={{ color: T.critical, fontFamily: 'monospace', marginRight: 8 }}>Row {e.row}:</span>
                  {e.reason}
                </div>
              ))}
              {result.error_detail.length > 10 && <div style={{ fontSize: 11, color: T.dim, textAlign: 'center', marginTop: 4 }}>... and {result.error_detail.length - 10} more errors</div>}
            </div>
          )}
        </div>
      )}

      {/* Column reference */}
      <div style={{ ...cardStyle, marginTop: 20 }}>
        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
          Column Reference
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
          {[
            ['order_code','string','Unique identifier (alias: order_id)'],
            ['tat_date','datetime','Order date (alias: created_at)'],
            ['warehouse','string','Warehouse name'],
            ['channel','string','Sales channel'],
            ['client','string','Client name'],
            ['operation_type','string','Type of operation (Marketplace, etc.)'],
            ['status','string','IN TAT / OUT TAT (automatic analytics)'],
            ['units','number','Quantity of items'],
            ['remarks','string','Additional notes'],
          ].map(([col, type, desc]) => (
            <div key={col} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', background: T.raised, borderRadius: 7, padding: '8px 10px' }}>
              <code style={{ color: '#a5b4fc', fontFamily: 'monospace', flexShrink: 0, fontSize: 12 }}>{col}</code>
              <div>
                <span style={{ fontSize: 10, color: T.cyan, fontFamily: 'monospace', marginRight: 6 }}>{type}</span>
                <span style={{ color: T.muted, fontSize: 11 }}>{desc}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Login Page ───────────────────────────────────────────────────────────────
export function LoginPage() {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/login', { username: user, password: pass });
      localStorage.setItem('tat_token', res.data.token);
      localStorage.setItem('tat_user', JSON.stringify(res.data.user));
      navigate('/');
    } catch (err: any) {
      setError('Invalid credentials. Hint: admin / password123');
    }
  };

  return (
    <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: T.bg }}>
      <div style={{ ...cardStyle, width: 340, padding: 32 }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ fontSize: 24, fontWeight: 900, color: T.text, letterSpacing: '-0.5px' }}>TAT ENGINE</div>
          <div style={{ fontSize: 12, color: T.muted, marginTop: 4 }}>Analytics Control Tower</div>
        </div>
        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <input type="text" placeholder="Username" value={user} onChange={e => setUser(e.target.value)}
            style={{ background: T.raised, border: `1px solid ${T.border}`, borderRadius: 8, padding: '12px 14px', color: T.text, outline: 'none' }} />
          <input type="password" placeholder="Password" value={pass} onChange={e => setPass(e.target.value)}
            style={{ background: T.raised, border: `1px solid ${T.border}`, borderRadius: 8, padding: '12px 14px', color: T.text, outline: 'none' }} />
          {error && <div style={{ color: T.severe, fontSize: 12, textAlign: 'center' }}>{error}</div>}
          <Btn type="submit" variant="primary">Sign In</Btn>
        </form>
      </div>
    </div>
  );
}
