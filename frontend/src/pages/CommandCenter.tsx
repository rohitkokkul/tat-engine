import React, { useEffect, useState, useCallback } from 'react';
import { getExecutive, getTrends, wipeData, exportCSV } from '../utils/api';
import { analytics } from '../utils/analytics';
import type { Filters } from '../utils/api';
import { KPI, SectionHeader, Spinner, T, cardStyle, ZONE_COLORS, Empty, SoftLoader } from '../components/UI';
import FilterBar from '../components/FilterBar';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, Cell, Area, AreaChart,
} from 'recharts';
import { Download, RotateCcw } from 'lucide-react';
import { useFilters } from '../utils/FilterContext';

export default function CommandCenter() {
  const [data, setData]       = useState<any>(null);
  const [trends, setTrends]   = useState<any[]>([]);
  const { filters, setFilters } = useFilters();
  const [loading, setLoading] = useState(true);
  const [wiping, setWiping] = useState(false);

  const user = JSON.parse(localStorage.getItem('tat_user') || '{}');
  const isAdmin = user.role === 'ADMIN';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [execRes, trendRes] = await Promise.all([
        getExecutive(filters),
        getTrends({ group_by: 'date', ...filters })
      ]);
      setData(execRes.data);
      setTrends(trendRes.data.trends || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, [filters]);

  const handleWipe = async () => {
    if (!window.confirm("WARNING: This will permanently delete all order data and logs. Are you sure you want to reset the engine?")) return;
    setWiping(true);
    try {
      await wipeData();
      setData(null);
      load();
      alert("Engine reset successfully.");
    } catch (e) { console.error(e); alert("Failed to reset engine."); }
    finally { setWiping(false); }
  };

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    analytics.track({ name: 'dashboard_viewed', properties: { page_name: 'command_center' } });
  }, []);

  if (!data) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '80vh' }}>
      <Spinner size={40} />
    </div>
  );

  const kpis = data?.kpis || {};
  const charts = data?.charts || {};

  return (
    <div style={{ position: 'relative', padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <SoftLoader loading={loading} />
      <SectionHeader 
        title="Executive Command Center" 
        sub="TAT performance monitoring and strategic operation metrics" 
        right={
          <div style={{ display: 'flex', gap: 10 }}>
            <button 
              onClick={() => exportCSV(filters)}
              style={{
                background: `${T.blue}15`,
                border: `1px solid ${T.blue}40`,
                color: T.blue,
                padding: '6px 12px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                transition: 'all 0.2s'
              }}
              onMouseEnter={e => e.currentTarget.style.background = `${T.blue}25`}
              onMouseLeave={e => e.currentTarget.style.background = `${T.blue}15`}
            >
              <Download size={14} />
              Export CSV
            </button>
            {isAdmin && (
              <button 
                onClick={handleWipe}
                disabled={wiping}
                style={{
                  background: wiping ? T.dim : `${T.severe}15`,
                  border: `1px solid ${T.severe}40`,
                  color: T.severe,
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: wiping ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  transition: 'all 0.2s'
                }}
                onMouseEnter={e => e.currentTarget.style.background = `${T.severe}25`}
                onMouseLeave={e => e.currentTarget.style.background = `${T.severe}15`}
              >
                <RotateCcw size={14} />
                {wiping ? 'Resetting...' : 'Reset Engine'}
              </button>
            )}
          </div>
        }
      />
      <FilterBar value={filters} onChange={setFilters} />

      {/* KPI Top Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16 }}>
        <KPI label="Total Orders" value={kpis.total_orders?.toLocaleString() ?? 0} color={T.blue} />
        <KPI label="IN TAT Orders" value={kpis.in_tat_orders?.toLocaleString() ?? 0} color={T.safe} />
        <KPI label="OUT TAT Orders" value={kpis.out_tat_orders?.toLocaleString() ?? 0} color={T.severe} />
        <KPI label="IN TAT Rate" value={`${(kpis.in_tat_rate ?? 0).toFixed(1)}%`} color={kpis.in_tat_rate > 90 ? T.safe : T.risk} />
        <KPI label="Warehouses" value={kpis.warehouses ?? 0} color={T.purple} />
        <KPI label="Channels" value={kpis.channels ?? 0} color={T.cyan} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 16 }}>
        {/* Trend Chart */}
        <div style={{ ...cardStyle }}>
           <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 16, fontFamily: 'monospace' }}>IN TAT Rate Over Time</div>
           <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={trends}>
                <defs>
                  <linearGradient id="colorRate" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={T.blue} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={T.blue} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 10, fill: T.muted }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: T.muted }} unit="%" />
                <Tooltip contentStyle={{ background: T.surface, border: `1px solid ${T.border}` }} />
                <Area type="monotone" dataKey="in_tat_percent" stroke={T.blue} fillOpacity={1} fill="url(#colorRate)" strokeWidth={2} name="IN TAT %" />
              </AreaChart>
           </ResponsiveContainer>
        </div>

        {/* Heatmap (Simulation with Grid) */}
        <div style={{ ...cardStyle }}>
           <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 16, fontFamily: 'monospace' }}>WH-Channel Heatmap (IN TAT %)</div>
           <div style={{ height: 260, overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))', gap: 4 }}>
                {charts.heatmap?.map((item: any, i: number) => {
                   const color = item.rate > 95 ? '#065f46' : item.rate > 90 ? '#047857' : item.rate > 80 ? '#92400e' : '#991b1b';
                   return (
                     <div key={i} title={`${item.wh} x ${item.ch}: ${item.rate.toFixed(1)}%`} style={{
                       height: 50, background: color, borderRadius: 4, display: 'flex', flexDirection: 'column',
                       justifyContent: 'center', alignItems: 'center', padding: 4, textAlign: 'center', fontSize: 8, color: '#fff'
                     }}>
                        <div style={{ fontWeight: 800 }}>{item.rate.toFixed(0)}%</div>
                        <div style={{ opacity: 0.7, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}>{item.ch}</div>
                     </div>
                   );
                })}
              </div>
           </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
          {/* Top Warehouses */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 12, fontFamily: 'monospace' }}>Top Warehouses</div>
            <ResponsiveContainer width="100%" height={200}>
               <BarChart data={charts.wh_perf?.sort((a:any, b:any) => b.rate - a.rate).slice(0, 5)} layout="vertical">
                 <XAxis type="number" hide domain={[0, 100]} />
                 <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: T.muted }} width={80} />
                 <Bar dataKey="rate" fill={T.safe} radius={[0, 4, 4, 0]} barSize={12} />
               </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Top Channels */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 12, fontFamily: 'monospace' }}>Top Channels</div>
            <ResponsiveContainer width="100%" height={200}>
               <BarChart data={charts.ch_perf?.sort((a:any, b:any) => b.rate - a.rate).slice(0, 5)} layout="vertical">
                 <XAxis type="number" hide domain={[0, 100]} />
                 <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: T.muted }} width={80} />
                 <Bar dataKey="rate" fill={T.cyan} radius={[0, 4, 4, 0]} barSize={12} />
               </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Top Clients */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 12, fontFamily: 'monospace' }}>Top Clients</div>
            <ResponsiveContainer width="100%" height={200}>
               <BarChart data={charts.cl_perf?.sort((a:any, b:any) => b.rate - a.rate).slice(0, 5)} layout="vertical">
                 <XAxis type="number" hide domain={[0, 100]} />
                 <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: T.muted }} width={80} />
                 <Bar dataKey="rate" fill={T.purple} radius={[0, 4, 4, 0]} barSize={12} />
               </BarChart>
            </ResponsiveContainer>
          </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          {/* Status Mix */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 12, fontFamily: 'monospace' }}>Status Mix by Operation</div>
            <ResponsiveContainer width="100%" height={240}>
               <BarChart data={charts.op_status}>
                 <XAxis dataKey="op" tick={{ fontSize: 10, fill: T.muted }} />
                 <YAxis hide />
                 <Tooltip contentStyle={{ background: T.surface, border: `1px solid ${T.border}` }} />
                 <Bar dataKey="Delivered" stackId="a" fill={T.safe} />
                 <Bar dataKey="Out for Delivery" stackId="a" fill={T.cyan} />
                 <Bar dataKey="Shipped" stackId="a" fill={T.blue} />
                 <Bar dataKey="Pending" stackId="a" fill={T.risk} />
                 <Bar dataKey="In Transit" stackId="a" fill={T.orange} />
               </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Detail Table */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 12, fontFamily: 'monospace' }}>Low Performing WH-Channel Combos</div>
            <div style={{ overflowY: 'auto', maxHeight: 240 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: T.muted, borderBottom: `1px solid ${T.border}` }}>
                    <th style={{ padding: '8px 4px' }}>Warehouse</th>
                    <th style={{ padding: '8px 4px' }}>Channel</th>
                    <th style={{ padding: '8px 4px', textAlign: 'right' }}>Rate</th>
                    <th style={{ padding: '8px 4px', textAlign: 'right' }}>Volume</th>
                  </tr>
                </thead>
                <tbody>
                  {(charts.low_perf_combos || []).slice().sort((a:any, b:any) => a.rate - b.rate).map((c: any, i: number) => (
                    <tr key={i} style={{ borderBottom: `1px solid ${T.border}` }}>
                      <td style={{ padding: '8px 4px', color: T.text, fontWeight: 600 }}>{c.wh}</td>
                      <td style={{ padding: '8px 4px', color: T.muted }}>{c.ch}</td>
                      <td style={{ padding: '8px 4px', textAlign: 'right', color: T.severe, fontWeight: 800 }}>{(c.rate || 0).toFixed(1)}%</td>
                      <td style={{ padding: '8px 4px', textAlign: 'right', color: T.dim }}>{c.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
      </div>
    </div>
  );
}
