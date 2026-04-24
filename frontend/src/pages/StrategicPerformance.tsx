import React, { useEffect, useState, useCallback } from 'react';
import { getDashboardSummary } from '../utils/api';
import { analytics } from '../utils/analytics';
import { KPI, SectionHeader, Spinner, T, cardStyle, ZONE_COLORS, Empty, SoftLoader } from '../components/UI';
import FilterBar from '../components/FilterBar';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, Cell, Area, AreaChart, ComposedChart, Treemap
} from 'recharts';
import { useFilters } from '../utils/FilterContext';

export default function StrategicPerformance() {
  const { filters, setFilters, dashboardData, setDashboardData } = useFilters();
  const [data, setData]       = useState<any>(dashboardData?.overview || null);
  const [trends, setTrends]   = useState<any[]>(dashboardData?.trends || []);
  const [loading, setLoading] = useState(!dashboardData);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDashboardSummary(filters);
      const summary = res.data;
      setData(summary.overview);
      setTrends(summary.trends || []);
      setDashboardData(summary);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, [filters, setDashboardData]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    analytics.track({ name: 'dashboard_viewed', properties: { page_name: 'strategic_audit' } });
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
      <SectionHeader title="Strategic Performance Audit" sub="Deep-dive into TAT risk concentration and operational pressure" />
      <FilterBar value={filters} onChange={setFilters} />

      {/* 1. KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16 }}>
        <KPI label="Total Orders" value={kpis.total_orders?.toLocaleString() ?? 0} color={T.blue} />
        <KPI label="IN TAT Orders" value={kpis.in_tat_orders?.toLocaleString() ?? 0} color={T.safe} />
        <KPI label="OUT TAT Orders" value={kpis.out_tat_orders?.toLocaleString() ?? 0} color={T.severe} />
        <KPI label="IN TAT Rate" value={`${(kpis.in_tat_rate ?? 0).toFixed(1)}%`} color={kpis.in_tat_rate > 90 ? T.safe : T.risk} />
        <KPI label="Warehouses Covered" value={kpis.warehouses ?? 0} color={T.purple} />
        <KPI label="Channels Covered" value={kpis.channels ?? 0} color={T.cyan} />
      </div>

      {/* 2. Trend & Pressure Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 16 }}>
        <div style={{ ...cardStyle }}>
           <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 16, fontFamily: 'monospace' }}>Orders vs IN TAT Rate (System Pressure)</div>
           <ResponsiveContainer width="100%" height={260}>
              <ComposedChart data={trends}>
                <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 10, fill: T.muted }} />
                <YAxis yAxisId="left" tick={{ fontSize: 10, fill: T.muted }} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 10, fill: T.muted }} unit="%" />
                <Tooltip 
                   contentStyle={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 11 }}
                   formatter={(v: any, n: string) => [
                     n === "IN TAT %" ? `${Number(v).toFixed(1)}%` : Number(v).toLocaleString(),
                     n
                   ]}
                 />
                <Bar yAxisId="left" dataKey="total_orders" fill={T.dim} barSize={20} name="Total Orders" radius={[4, 4, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="in_tat_percent" stroke={T.blue} strokeWidth={2} dot={false} name="IN TAT %" />
              </ComposedChart>
           </ResponsiveContainer>
        </div>

        <div style={{ ...cardStyle }}>
           <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 16, fontFamily: 'monospace' }}>OUT TAT Contribution (Risk Concentration)</div>
           <ResponsiveContainer width="100%" height={260}>
              {(charts.out_tat_contribution || []).filter((x:any) => x.value > 0).length > 0 ? (
                <Treemap
                  data={charts.out_tat_contribution.filter((x:any) => x.value > 0)}
                  dataKey="value"
                  aspectRatio={4/3}
                  stroke={T.card}
                  fill={T.severe}
                >
                  <Tooltip 
                     contentStyle={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 11 }}
                     formatter={(v: any) => [`${Number(v).toLocaleString()} Orders`, "Risk Volume"]}
                   />
                </Treemap>
              ) : <Empty label="No risk data" />}
           </ResponsiveContainer>
        </div>
      </div>

      {/* 3. Ranked Performance */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 12, fontFamily: 'monospace' }}>Warehouse Performance (IN TAT %)</div>
            <ResponsiveContainer width="100%" height={200}>
               <BarChart data={(charts.wh_perf || []).slice().sort((a:any, b:any) => b.rate - a.rate)} layout="vertical">
                 <XAxis type="number" hide domain={[0, 100]} />
                 <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: T.muted }} width={100} />
                 <Bar dataKey="rate" fill={T.safe} radius={[0, 4, 4, 0]} barSize={10}>
                    <Tooltip 
                       cursor={{ fill: 'transparent' }}
                       contentStyle={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 11 }}
                       formatter={(v: any) => [`${Number(v).toFixed(1)}%`, "IN TAT Rate"]}
                    />
                    {(charts.wh_perf || []).map((entry: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={entry.rate > 90 ? T.safe : entry.rate > 80 ? T.risk : T.severe} />
                    ))}
                 </Bar>
               </BarChart>
            </ResponsiveContainer>
          </div>

          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 12, fontFamily: 'monospace' }}>Channel Performance (IN TAT %)</div>
            <ResponsiveContainer width="100%" height={200}>
               <BarChart data={(charts.ch_perf || []).slice().sort((a:any, b:any) => b.rate - a.rate)} layout="vertical">
                 <XAxis type="number" hide domain={[0, 100]} />
                 <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: T.muted }} width={100} />
                 <Tooltip 
                   cursor={{ fill: 'transparent' }}
                   contentStyle={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 11 }}
                   formatter={(v: any) => [`${Number(v).toFixed(1)}%`, "IN TAT Rate"]}
                 />
                 <Bar dataKey="rate" fill={T.cyan} radius={[0, 4, 4, 0]} barSize={10} />
               </BarChart>
            </ResponsiveContainer>
          </div>
      </div>

      {/* 4. Hotspot Heatmap */}
      <div style={{ ...cardStyle }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 16, fontFamily: 'monospace' }}>Warehouse x Channel Hotspot Grid (Performance Density)</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8 }}>
            {(charts.heatmap || []).slice().sort((a:any, b:any) => a.rate - b.rate).map((item: any, i: number) => {
                const color = item.rate > 95 ? '#065f46' : item.rate > 90 ? '#047857' : item.rate > 85 ? '#b45309' : '#991b1b';
                return (
                  <div key={i} style={{
                    padding: '12px 16px', background: `${color}15`, border: `1px solid ${color}40`, borderLeft: `4px solid ${color}`,
                    borderRadius: 6, display: 'flex', flexDirection: 'column', gap: 4
                  }}>
                    <div style={{ fontSize: 9, fontWeight: 700, color: T.muted, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{item.wh}</div>
                    <div style={{ fontSize: 11, fontWeight: 600, color: T.text }}>{item.ch}</div>
                    <div style={{ fontSize: 14, fontWeight: 800, color }}>{item.rate.toFixed(1)}%</div>
                  </div>
                );
            })}
            {(!charts.heatmap || charts.heatmap.length === 0) && <Empty label="No hotspot data" />}
          </div>
      </div>

      {/* 5. Bottom Detail Table */}
      <div style={{ ...cardStyle }}>
        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted, marginBottom: 12, fontFamily: 'monospace' }}>Worst Performing Combinations (Root Cause Analysis)</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: T.muted, borderBottom: `1px solid ${T.border}` }}>
                <th style={{ padding: '12px 8px' }}>Warehouse</th>
                <th style={{ padding: '12px 8px' }}>Channel</th>
                <th style={{ padding: '12px 8px', textAlign: 'right' }}>IN TAT Rate</th>
                <th style={{ padding: '12px 8px', textAlign: 'right' }}>Total Volume</th>
                <th style={{ padding: '12px 8px', textAlign: 'right' }}>Out TAT Volume</th>
              </tr>
            </thead>
            <tbody>
              {(charts.low_perf_combos || []).slice().sort((a:any, b:any) => a.rate - b.rate).map((c: any, i: number) => (
                <tr key={i} style={{ borderBottom: `1px solid ${T.border}`, transition: 'background 0.1s' }}>
                  <td style={{ padding: '12px 8px', color: T.text, fontWeight: 600 }}>{c.wh}</td>
                  <td style={{ padding: '12px 8px', color: T.muted }}>{c.ch}</td>
                  <td style={{ padding: '12px 8px', textAlign: 'right', color: T.severe, fontWeight: 800 }}>{(c.rate || 0).toFixed(1)}%</td>
                  <td style={{ padding: '12px 8px', textAlign: 'right', color: T.dim }}>{c.total}</td>
                  <td style={{ padding: '12px 8px', textAlign: 'right', color: T.severe }}>{c.total - Math.round(c.total * (c.rate || 0) / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(!charts.low_perf_combos || charts.low_perf_combos.length === 0) && <Empty label="No performance outliers" />}
        </div>
      </div>
    </div>
  );
}
