// ─── TRENDS PAGE ──────────────────────────────────────────────────────────────
import React, { useEffect, useState, useCallback } from 'react';
import { getTrends, getRootCause, getWarehouse, uploadFile, api, getKamDashboard, getReportcard } from '../utils/api';
import { useNavigate } from 'react-router-dom';
import type { Filters } from '../utils/api';
import { useFilters } from '../utils/FilterContext';
import { SectionHeader, Spinner, T, cardStyle, ZONE_COLORS, Empty, Btn, ZoneBadge, SoftLoader } from '../components/UI';
import FilterBar from '../components/FilterBar';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, Cell, Area, AreaChart,
} from 'recharts';
import { 
  Upload, CheckCircle, AlertTriangle, RefreshCw, Download, ArrowRight, 
  FileText, Calendar, AlertCircle, Info, ShieldAlert, Target, TrendingDown, CheckCircle2 
} from 'lucide-react';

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
      setData(res.data.trends || []);
    } catch (e) {
      console.error(e);
      setData([]);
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
      setData(res.data.segments || []);
    } catch (e) {
      console.error(e);
      setData([]);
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
    getWarehouse(filters)
      .then(res => { 
        setData(res.data.warehouses || []); 
        setLoading(false); 
      })
      .catch(() => {
        setData([]);
        setLoading(false);
      });
  }, [filters]);

  const sorted = [...data].sort((a, b) => b.efficiency_score - a.efficiency_score);
  const best  = sorted.length > 0 ? sorted[0] : null;
  const worst = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const imbalance = best && worst ? (best.efficiency_score - worst.efficiency_score) : 0;

  const actions = [
    { condition: imbalance > 40, level: 'CRITICAL', action: `Load imbalance of ${imbalance.toFixed(0)} pts between ${best?.warehouse} and ${worst?.warehouse}. Reroute orders from ${worst?.warehouse} immediately.` },
    { condition: (worst?.out_tat_percent ?? 0) > 40, level: 'HIGH', action: `${worst?.warehouse} has ${worst?.out_tat_percent?.toFixed(1)}% OUT TAT. Assign surge capacity and investigate bottleneck.` },
    { condition: (worst?.critical_percent ?? 0) > 25, level: 'HIGH', action: `${worst?.warehouse} has ${worst?.critical_percent?.toFixed(1)}% orders in CRITICAL zone. Fast-track SLA review needed.` },
    { condition: imbalance > 20 && imbalance <= 40, level: 'MEDIUM', action: `Moderate imbalance (${imbalance.toFixed(0)} pts). Consider redistributing OUTBOUND operations to higher-efficiency warehouses.` },
    { condition: (data.filter(w => w.near_breach_percent > 60)).length > 2, level: 'MEDIUM', action: 'Multiple warehouses have >60% near-breach orders. System-wide capacity review needed.' },
    { condition: !!best, level: 'INFO', action: `Best performer: ${best?.warehouse} (Eff: ${best?.efficiency_score?.toFixed(1)}). Use as benchmark for process standardization.` },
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
              <BarChart data={sorted} margin={{ left: 0, right: 20, top: 5, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                <XAxis dataKey="warehouse" tick={{ fontSize: 11, fill: T.muted }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: T.muted }} />
                <Tooltip contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, fontSize: 12 }}
                  formatter={(v: number) => [`${v.toFixed(1)}`, 'Efficiency Score']} />
                <Bar dataKey="efficiency_score" name="Efficiency" radius={[4,4,0,0]}>
                  {sorted.map((w: any, i: number) => (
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
import { getUploadHistory } from '../utils/api';

export function UploadPage() {
  const [file, setFile]       = useState<File | null>(null);
  const [result, setResult]   = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [step, setStep] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await getUploadHistory();
      setHistory(res.data.history || []);
    } catch (e) { console.error(e); }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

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
      if (isFinal && res.data.status === 'SUCCESS') {
        loadHistory();
      }
    } catch (e: any) {
      setResult({ status: 'ERROR', message: e.response?.data?.message || String(e) });
    } finally { setLoading(false); }
  };

  const downloadErrors = async () => {
    if (result?.error_file) {
      try {
        const token = localStorage.getItem('tat_token');
        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'}/api/download/error/${result.error_file}`, {
          headers: { 'Authorization': token || '' }
        });
        if (!response.ok) throw new Error('Download failed');
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `error_report_${result.error_file}`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 100);
      } catch (e) {
        console.error("Failed to download backend error file", e);
      }
      return;
    }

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
          ...cardStyle, borderLeft: `4px solid ${result.status === 'SUCCESS' || result.status === 'READY_FOR_CONFIRM' ? T.safe : T.severe}`,
          background: result.status === 'SUCCESS' ? 'rgba(16,185,129,0.05)' : result.status === 'READY_FOR_CONFIRM' ? 'rgba(59,130,246,0.05)' : 'rgba(220,38,38,0.05)',
        }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12 }}>
            {result.status === 'SUCCESS' || result.status === 'READY_FOR_CONFIRM'
              ? <CheckCircle size={22} color={result.status === 'SUCCESS' ? T.safe : T.blue} />
              : <AlertTriangle size={22} color={T.severe} />}
            <span style={{ fontWeight: 800, color: result.status === 'SUCCESS' ? T.safe : result.status === 'READY_FOR_CONFIRM' ? T.blue : T.severe, fontSize: 16, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              {result.status.replace(/_/g, ' ')}
            </span>
          </div>
          <p style={{ fontSize: 14, color: T.text, marginBottom: 16, lineHeight: 1.5 }}>{result.message}</p>
          
          {result.status === 'READY_FOR_CONFIRM' && (
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', background: 'rgba(255,255,255,0.03)', padding: 16, borderRadius: 8, border: `1px solid ${T.border}` }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 18, fontWeight: 800, color: T.text }}>{result.inserted}</div>
                <div style={{ fontSize: 10, color: T.muted, textTransform: 'uppercase', fontWeight: 700 }}>Orders Validated</div>
              </div>
              <Btn onClick={() => file && handle(file, true)} icon={<RefreshCw size={16}/>} style={{ height: 44 }}>
                Confirm & Start Processing
              </Btn>
            </div>
          )}

          {result.status === 'SUCCESS' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div style={{ display: 'flex', gap: 32 }}>
                {[['Inserted', result.inserted], ['Skipped', result.skipped], ['Errors', result.errors]].map(([k, v]) => (
                  <div key={k}>
                    <div style={{ fontSize: 28, fontWeight: 900, color: T.text, letterSpacing: '-0.5px' }}>{v}</div>
                    <div style={{ fontSize: 11, color: T.muted, textTransform: 'uppercase', letterSpacing: '0.6px', fontWeight: 700, fontFamily: 'monospace' }}>{k}</div>
                  </div>
                ))}
              </div>
              <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 16 }}>
                 <Btn onClick={() => navigate('/')} variant="ghost" icon={<ArrowRight size={16}/>}>
                    Go to Executive Command Center
                 </Btn>
              </div>
            </div>
          )}

           {result.error_detail?.length > 0 && (
            <div style={{ marginTop: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontSize: 11, color: T.muted, fontFamily: 'monospace', fontWeight: 700 }}>VALIDATION FAILURE REPORT ({result.error_detail.length} ISSUES):</div>
                <Btn onClick={downloadErrors} variant="ghost" small icon={<Download size={12}/>}>Download CSV Report</Btn>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {result.error_detail.slice(0, 5).map((e: any, i: number) => (
                  <div key={i} style={{ fontSize: 12, color: T.text, background: T.raised, borderRadius: 6, padding: '8px 12px', border: `1px solid ${T.border}` }}>
                    <span style={{ color: T.severe, fontFamily: 'monospace', fontWeight: 700, marginRight: 8 }}>ROW {e.row}:</span>
                    {e.reason}
                  </div>
                ))}
              </div>
              {result.error_detail.length > 5 && (
                <div style={{ fontSize: 11, color: T.muted, textAlign: 'center', marginTop: 10, fontStyle: 'italic' }}>
                  ... and {result.error_detail.length - 5} more issues. Please fix and re-upload the corrected file.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Ingestion History */}
      <div style={{ ...cardStyle, marginTop: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, fontFamily: 'monospace' }}>
            Ingestion History & Audit Trail
          </div>
          <Btn onClick={loadHistory} variant="ghost" small icon={<RefreshCw size={12}/>}>Refresh Audit</Btn>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: T.raised }}>
                {['Filename', 'Uploaded By', 'Success', 'Errors', 'Timestamp'].map(h => (
                  <th key={h} style={{ padding: '9px 10px', textAlign: 'left', color: T.muted, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: `1px solid ${T.border}`, fontFamily: 'monospace' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr><td colSpan={5} style={{ padding: 20, textAlign: 'center', color: T.muted }}>No upload history available.</td></tr>
              ) : history.map((log: any, i: number) => (
                <tr key={i} style={{ borderBottom: `1px solid ${T.border}` }}>
                  <td style={{ padding: '9px 10px', color: T.text, fontWeight: 600 }}>{log.file_name}</td>
                  <td style={{ padding: '9px 10px' }}>
                    <span style={{ background: log.uploaded_by === 'admin' ? `${T.blue}20` : T.raised, color: log.uploaded_by === 'admin' ? T.blue : T.text, padding: '2px 8px', borderRadius: 4, fontSize: 10, fontWeight: 700 }}>
                      {log.uploaded_by.toUpperCase()}
                    </span>
                  </td>
                  <td style={{ padding: '9px 10px', color: T.safe, fontFamily: 'monospace' }}>{log.success_rows}</td>
                  <td style={{ padding: '9px 10px', color: log.error_rows > 0 ? T.severe : T.muted, fontFamily: 'monospace' }}>{log.error_rows}</td>
                  <td style={{ padding: '9px 10px', color: T.muted }}>{new Date(log.timestamp).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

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

// ─── WAREHOUSE REPORTCARD ──────────────────────────────────────────────────

export function ReportcardPage() {
  const [data, setData] = useState<any>(null);
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getReportcard(date);
      setData(res.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => { load(); }, [load]);

  const getCellColor = (val: any) => {
    if (val === undefined || val === null || isNaN(val)) return T.muted;
    const num = parseFloat(val);
    if (num >= 90) return '#10b981'; // Green
    if (num >= 75) return '#f59e0b'; // Orange
    return '#ef4444'; // Red
  };

  const warehouses = data?.wh_overalls?.map((w: any) => w.warehouse) || [];
  const findVal = (wh: string, op: string, field: string) => {
    const row = data?.daily_rows?.find((r: any) => r.warehouse === wh && r.op_type === op);
    return row ? row[field] : 0;
  };

  const renderRow = (label: string, op: string, field: string, isPercent = false) => (
    <tr style={{ borderBottom: `1px solid ${T.border}` }}>
      <td style={{ padding: '10px 14px', color: T.text, fontSize: 13, background: T.surface, position: 'sticky', left: 0, zIndex: 10, borderRight: `1px solid ${T.border}` }}>
        {label}
      </td>
      <td style={{ padding: '10px 14px', textAlign: 'right', color: T.text, fontWeight: 700, background: `${T.raised}80` }}>
        {isPercent ? `${data?.mtd_global?.toFixed(1)}%` : '-'}
      </td>
      <td style={{ padding: '10px 14px', textAlign: 'right', color: T.text, fontWeight: 700, background: `${T.raised}80` }}>
        {isPercent ? `${data?.daily_overall?.toFixed(1)}%` : '-'}
      </td>
      {warehouses.map((wh: string) => {
        const val = findVal(wh, op, field);
        return (
          <td key={wh} style={{ padding: '10px 14px', textAlign: 'right', color: isPercent ? getCellColor(val) : T.text, fontWeight: isPercent ? 800 : 400, fontFamily: 'monospace' }}>
            {isPercent ? `${val?.toFixed(1)}%` : val?.toLocaleString()}
          </td>
        );
      })}
    </tr>
  );

  return (
    <div style={{ padding: '24px 28px' }}>
      <SoftLoader loading={loading} />
      <SectionHeader 
        title="Warehouse Reportcard" 
        sub="Daily operational health matrix with MTD performance benchmarks"
        right={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: T.raised, padding: '6px 12px', borderRadius: 8, border: `1px solid ${T.border}` }}>
            <Calendar size={14} color={T.blue} />
            <input 
              type="date" 
              value={date} 
              onChange={e => setDate(e.target.value)}
              style={{ background: 'transparent', border: 'none', color: T.text, fontSize: 13, outline: 'none', cursor: 'pointer' }}
            />
          </div>
        }
      />

      {!data ? <Empty /> : (
        <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto', maxHeight: 'calc(100vh - 200px)' }}>
            <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr>
                  <th style={{ padding: '12px 14px', textAlign: 'left', background: T.raised, color: T.muted, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', position: 'sticky', top: 0, left: 0, zIndex: 20, borderBottom: `2px solid ${T.border}`, borderRight: `1px solid ${T.border}` }}>Metric</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right', background: T.raised, color: T.blue, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', position: 'sticky', top: 0, zIndex: 15, borderBottom: `2px solid ${T.border}` }}>MTD Global</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right', background: T.raised, color: T.blue, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', position: 'sticky', top: 0, zIndex: 15, borderBottom: `2px solid ${T.border}` }}>Daily Overall</th>
                  {warehouses.map((wh: string) => (
                    <th key={wh} style={{ padding: '12px 14px', textAlign: 'right', background: T.raised, color: T.text, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', position: 'sticky', top: 0, zIndex: 15, borderBottom: `2px solid ${T.border}`, minWidth: 120 }}>
                      {wh}
                    </th>
                  ))}
                </tr>
                {/* Users Row */}
                <tr>
                  <td style={{ padding: '8px 14px', color: T.muted, fontSize: 11, background: T.surface, position: 'sticky', left: 0, zIndex: 10, borderRight: `1px solid ${T.border}`, fontStyle: 'italic' }}>Mapped User</td>
                  <td style={{ background: `${T.raised}40` }}></td>
                  <td style={{ background: `${T.raised}40` }}></td>
                  {warehouses.map((wh: string) => (
                    <td key={wh} style={{ padding: '8px 14px', textAlign: 'right', color: T.cyan, fontSize: 11, fontWeight: 600 }}>
                      {data.user_mapping[wh] || 'Unassigned'}
                    </td>
                  ))}
                </tr>
                {/* Overall % Row */}
                <tr style={{ background: `${T.blue}08` }}>
                  <td style={{ padding: '10px 14px', color: T.text, fontWeight: 800, fontSize: 12, background: T.surface, position: 'sticky', left: 0, zIndex: 10, borderRight: `1px solid ${T.border}` }}>Overall Performance %</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', color: getCellColor(data.mtd_global), fontWeight: 900 }}>{data.mtd_global?.toFixed(1)}%</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', color: getCellColor(data.daily_overall), fontWeight: 900 }}>{data.daily_overall?.toFixed(1)}%</td>
                  {warehouses.map((wh: string) => {
                    const ov = data.wh_overalls?.find((w: any) => w.warehouse === wh);
                    return (
                      <td key={wh} style={{ padding: '10px 14px', textAlign: 'right', color: getCellColor(ov?.in_tat_pct), fontWeight: 900 }}>
                        {ov ? `${ov.in_tat_pct.toFixed(1)}%` : '0.0%'}
                      </td>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {/* MARKETPLACE SECTION */}
                <tr style={{ background: T.raised }}><td colSpan={warehouses.length + 3} style={{ padding: '6px 14px', fontSize: 10, fontWeight: 800, color: T.blue, textTransform: 'uppercase', letterSpacing: 1 }}>Marketplace Outward</td></tr>
                {renderRow("# orders received", "MARKETPLACE", "received")}
                {renderRow("# orders in TAT", "MARKETPLACE", "in_tat")}
                {renderRow("% processed in TAT", "MARKETPLACE", "in_tat_pct", true)}

                {/* SHOPIFY SECTION */}
                <tr style={{ background: T.raised }}><td colSpan={warehouses.length + 3} style={{ padding: '6px 14px', fontSize: 10, fontWeight: 800, color: T.blue, textTransform: 'uppercase', letterSpacing: 1 }}>Shopify Outward</td></tr>
                {renderRow("# orders received", "SHOPIFY", "received")}
                {renderRow("# orders in TAT", "SHOPIFY", "in_tat")}
                {renderRow("% processed in TAT", "SHOPIFY", "in_tat_pct", true)}

                {/* B2B SECTION */}
                <tr style={{ background: T.raised }}><td colSpan={warehouses.length + 3} style={{ padding: '6px 14px', fontSize: 10, fontWeight: 800, color: T.blue, textTransform: 'uppercase', letterSpacing: 1 }}>B2B Outward</td></tr>
                {renderRow("# orders received", "B2B", "received")}
                {renderRow("# orders in TAT", "B2B", "in_tat")}
                {renderRow("% processed in TAT", "B2B", "in_tat_pct", true)}

                {/* INWARD SECTION (PLACEHOLDER) */}
                <tr style={{ background: T.raised }}><td colSpan={warehouses.length + 3} style={{ padding: '6px 14px', fontSize: 10, fontWeight: 800, color: T.blue, textTransform: 'uppercase', letterSpacing: 1 }}>Inward Operations</td></tr>
                <tr style={{ borderBottom: `1px solid ${T.border}` }}>
                   <td style={{ padding: '10px 14px', color: T.muted, fontSize: 13, background: T.surface, position: 'sticky', left: 0, zIndex: 10, borderRight: `1px solid ${T.border}` }}># cases inwarded</td>
                   <td colSpan={warehouses.length + 2} style={{ textAlign: 'center', color: T.dim, fontSize: 11, fontStyle: 'italic' }}>Pending inward data upload</td>
                </tr>
                <tr style={{ borderBottom: `1px solid ${T.border}` }}>
                   <td style={{ padding: '10px 14px', color: T.muted, fontSize: 13, background: T.surface, position: 'sticky', left: 0, zIndex: 10, borderRight: `1px solid ${T.border}` }}>RTO Received</td>
                   <td colSpan={warehouses.length + 2} style={{ textAlign: 'center', color: T.dim, fontSize: 11, fontStyle: 'italic' }}>Pending RTO data upload</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── KAM BOARD PAGE ────────────────────────────────────────────────────────

export function KamBoardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const { filters, setFilters } = useFilters();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getKamDashboard(filters);
      setData(res.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  if (!data && !loading) return <Empty />;

  return (
    <div style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <SoftLoader loading={loading} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <SectionHeader 
          title="KAM Board" 
          sub="Decision Intelligence Engine for Client Performance & Risk Mitigation"
        />
        <FilterBar value={filters} onChange={setFilters} />
      </div>

      {/* 1. KPI HEADER */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20 }}>
        <MetricCard label="Total Orders (Today)" value={data?.kpi?.total_orders} icon={<Target size={18} color={T.blue} />} />
        <MetricCard label="Overall IN TAT %" value={`${data?.kpi?.in_tat_percent?.toFixed(1)}%`} color={data?.kpi?.in_tat_percent < 85 ? T.severe : T.cyan} />
        <MetricCard label="Critical Clients" value={data?.kpi?.critical_clients} color={data?.kpi?.critical_clients > 0 ? T.severe : T.text} />
        <MetricCard label="At-Risk Orders" value={data?.kpi?.at_risk_count} color={T.warning} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '350px 1fr', gap: 24 }}>
        {/* 2. ALERT PANEL */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: T.text, textTransform: 'uppercase', letterSpacing: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldAlert size={16} color={T.severe} /> Alert Engine
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 'calc(100vh - 400px)', overflowY: 'auto', paddingRight: 4 }}>
            {data?.alerts?.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: T.muted, fontSize: 12, border: `1px dashed ${T.border}`, borderRadius: 12 }}>No active alerts</div>}
            {data?.alerts?.map((alert: any, i: number) => (
              <div key={i} style={{ 
                padding: 16, borderRadius: 12, background: alert.priority === 'P1' ? `${T.severe}10` : alert.priority === 'P2' ? `${T.warning}10` : `${T.cyan}10`,
                borderLeft: `4px solid ${alert.priority === 'P1' ? T.severe : alert.priority === 'P2' ? T.warning : T.cyan}`,
                borderRight: `1px solid ${T.border}`, borderTop: `1px solid ${T.border}`, borderBottom: `1px solid ${T.border}`
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  {alert.priority === 'P1' ? <AlertCircle size={16} color={T.severe} /> : <AlertTriangle size={16} color={T.warning} />}
                  <span style={{ fontSize: 11, fontWeight: 900, color: alert.priority === 'P1' ? T.severe : alert.priority === 'P2' ? T.warning : T.cyan }}>{alert.priority} ALERT</span>
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, color: T.text, lineHeight: 1.4, marginBottom: 8 }}>{alert.message}</div>
                {alert.impact > 0 && <div style={{ fontSize: 11, color: T.muted, marginBottom: 12 }}>Impact: <b style={{ color: T.text }}>{alert.impact}</b> orders affected</div>}
                <div style={{ background: T.raised, padding: '8px 10px', borderRadius: 6, fontSize: 11, color: T.cyan }}>
                  <b style={{ color: T.text }}>Action:</b> {alert.action}
                </div>
              </div>
            ))}
          </div>

          {/* 6. DAILY SUMMARY */}
          <div style={{ ...cardStyle, padding: 16, background: `${T.blue}05` }}>
             <div style={{ fontSize: 12, fontWeight: 800, color: T.blue, marginBottom: 12, textTransform: 'uppercase' }}>Daily Executive Summary</div>
             <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12, color: T.text, lineHeight: 1.6 }}>
                <div style={{ borderBottom: `1px solid ${T.border}`, paddingBottom: 6 }}>• Total Volume: <b>{data?.kpi?.total_orders}</b> orders</div>
                <div style={{ borderBottom: `1px solid ${T.border}`, paddingBottom: 6 }}>• Service Level: <b>{data?.kpi?.in_tat_percent?.toFixed(1)}%</b> IN TAT</div>
                <div style={{ borderBottom: `1px solid ${T.border}`, paddingBottom: 6 }}>• Risk Focus: <b>{data?.kpi?.critical_clients}</b> clients in RED zone</div>
                <div style={{ borderBottom: `1px solid ${T.border}`, paddingBottom: 6 }}>• Top Bottleneck: <b>{data?.alerts?.[0]?.message?.split(':')[1] || 'None detected'}</b></div>
                <div style={{ fontSize: 11, color: T.cyan, fontWeight: 700, marginTop: 4 }}>GOAL: Prioritize {data?.kpi?.at_risk_count} at-risk shipments.</div>
             </div>
          </div>
        </div>

        {/* RIGHT COLUMN: TABLES */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          
          {/* 3. CLIENT HEALTH TABLE */}
          <div style={{ ...cardStyle, padding: 0 }}>
            <div style={{ padding: '16px 20px', borderBottom: `1px solid ${T.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
               <div style={{ fontSize: 14, fontWeight: 800, color: T.text }}>Client Health Matrix</div>
            </div>
            <div style={{ maxHeight: 300, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: T.raised, borderBottom: `1px solid ${T.border}`, position: 'sticky', top: 0 }}>
                    <th style={{ padding: '12px 20px', textAlign: 'left', fontSize: 11, color: T.muted }}>Client</th>
                    <th style={{ padding: '12px 20px', textAlign: 'right', fontSize: 11, color: T.muted }}>Total Orders</th>
                    <th style={{ padding: '12px 20px', textAlign: 'right', fontSize: 11, color: T.muted }}>IN TAT %</th>
                    <th style={{ padding: '12px 20px', textAlign: 'center', fontSize: 11, color: T.muted }}>Risk Level</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.client_health?.map((c: any, i: number) => (
                    <tr key={i} style={{ borderBottom: `1px solid ${T.border}` }}>
                      <td style={{ padding: '12px 20px', fontSize: 13, fontWeight: 700, color: T.text }}>{c.client}</td>
                      <td style={{ padding: '12px 20px', textAlign: 'right', fontSize: 13, color: T.text }}>{c.total_orders}</td>
                      <td style={{ padding: '12px 20px', textAlign: 'right', fontSize: 13, fontWeight: 800, color: c.in_tat_pct < 80 ? T.severe : c.in_tat_pct < 90 ? T.warning : T.cyan }}>{c.in_tat_pct?.toFixed(1)}%</td>
                      <td style={{ padding: '12px 20px', textAlign: 'center' }}>
                        <span style={{ 
                          padding: '3px 8px', borderRadius: 4, fontSize: 10, fontWeight: 900, 
                          background: c.risk_level === 'RED' ? `${T.severe}20` : c.risk_level === 'AMBER' ? `${T.warning}20` : `${T.cyan}20`,
                          color: c.risk_level === 'RED' ? T.severe : c.risk_level === 'AMBER' ? T.warning : T.cyan
                        }}>{c.risk_level}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 5. AT-RISK ORDERS TABLE */}
          <div style={{ ...cardStyle, padding: 0 }}>
             <div style={{ padding: '16px 20px', borderBottom: `1px solid ${T.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: T.text }}>Predictive Risk Engine (Top 100)</div>
             </div>
             <div style={{ maxHeight: 400, overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: T.raised, borderBottom: `1px solid ${T.border}`, position: 'sticky', top: 0 }}>
                      <th style={{ padding: '12px 20px', textAlign: 'left', fontSize: 11, color: T.muted }}>Order Code</th>
                      <th style={{ padding: '12px 20px', textAlign: 'left', fontSize: 11, color: T.muted }}>Client</th>
                      <th style={{ padding: '12px 20px', textAlign: 'left', fontSize: 11, color: T.muted }}>Channel</th>
                      <th style={{ padding: '12px 20px', textAlign: 'right', fontSize: 11, color: T.muted }}>Risk Score</th>
                      <th style={{ padding: '12px 20px', textAlign: 'center', fontSize: 11, color: T.muted }}>Prediction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.at_risk_orders?.map((o: any, i: number) => (
                      <tr key={i} style={{ borderBottom: `1px solid ${T.border}` }}>
                        <td style={{ padding: '12px 20px', fontSize: 12, fontFamily: 'monospace', color: T.text }}>{o.order_code}</td>
                        <td style={{ padding: '12px 20px', fontSize: 12, color: T.muted }}>{o.client}</td>
                        <td style={{ padding: '12px 20px', fontSize: 12, color: T.muted }}>{o.channel}</td>
                        <td style={{ padding: '12px 20px', textAlign: 'right', fontSize: 12, fontWeight: 700, color: o.risk_score > 25 ? T.severe : o.risk_score > 15 ? T.warning : T.cyan }}>{o.risk_score?.toFixed(1)}</td>
                        <td style={{ padding: '12px 20px', textAlign: 'center', fontSize: 11, fontWeight: 800, color: o.predicted_status.includes('🔴') ? T.severe : o.predicted_status.includes('🟡') ? T.warning : T.cyan }}>
                          {o.predicted_status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
             </div>
          </div>

        </div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, icon, color }: { label: string, value: any, icon?: any, color?: string }) {
  return (
    <div style={{ ...cardStyle, padding: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 12, color: T.muted, fontWeight: 600 }}>{label}</span>
        {icon}
      </div>
      <div style={{ fontSize: 24, fontWeight: 900, color: color || T.text }}>{value}</div>
    </div>
  );
}
