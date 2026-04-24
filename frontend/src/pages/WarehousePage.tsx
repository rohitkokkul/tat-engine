import React, { useEffect, useState, useCallback } from 'react';
import { getWarehouse, exportCSV, api } from '../utils/api';
import type { Filters } from '../utils/api';
import { SectionHeader, Spinner, ZoneBadge, T, cardStyle, ZONE_COLORS, Empty, SoftLoader } from '../components/UI';
import FilterBar from '../components/FilterBar';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, LabelList,
} from 'recharts';
import { Download } from 'lucide-react';

type SortKey = 'efficiency_score' | 'out_tat_percent' | 'total_orders' | 'critical_percent';

import { useFilters } from '../utils/FilterContext';

export default function WarehousePage() {
  const [data, setData]       = useState<any[]>([]);
  const { filters, setFilters } = useFilters();
  const [loading, setLoading] = useState(true);
  const [sortKey, setSortKey] = useState<SortKey>('efficiency_score');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getWarehouse(filters);
      setData(res.data.warehouses || []);
    } catch (e) {
      console.error(e);
      setData([]);
    } finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  const sorted = [...data].sort((a, b) => {
    const av = a[sortKey] ?? 0, bv = b[sortKey] ?? 0;
    return sortDir === 'desc' ? bv - av : av - bv;
  });

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(k); setSortDir('desc'); }
  };

  const SortTh = ({ k, label }: { k: SortKey; label: string }) => (
    <th onClick={() => toggleSort(k)} style={{
      padding: '9px 10px', textAlign: 'right', background: '#1a2235',
      color: sortKey === k ? T.blue : T.muted,
      fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
      letterSpacing: '0.5px', borderBottom: `1px solid ${T.border}`,
      cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap', fontFamily: 'monospace',
    }}>
      {label} {sortKey === k ? (sortDir === 'desc' ? '↓' : '↑') : ''}
    </th>
  );

  // Stacked zone data
  const zoneStack = sorted.map(w => ({
    warehouse: w.warehouse.replace('-WH', '\nWH'),
    SAFE:    w.safe_percent,
    RISK:    w.risk_percent,
    CRITICAL:w.critical_percent,
    MILD_DELAY:   w.mild_delay_percent,
    SEVERE_DELAY: w.severe_delay_percent,
    EXTREME_DELAY:w.extreme_delay_percent,
  }));

  const [selectedWh, setSelectedWh] = useState<string | null>(null);
  const [drilldownData, setDrilldownData] = useState<any>(null);
  const [drillLoading, setDrillLoading] = useState(false);

  const fetchDrilldown = async (wh: string) => {
    setDrillLoading(true);
    setSelectedWh(wh);
    try {
      const res = await api.get('/dashboard/summary', { params: { ...filters, warehouse: wh } });
      setDrilldownData(res.data);
    } catch (e) { console.error(e); }
    finally { setDrillLoading(false); }
  };

  const sortedByInTat = [...data].sort((a, b) => b.in_tat_percent - a.in_tat_percent);
  const top3 = sortedByInTat.slice(0, 3);
  const bottom3 = sortedByInTat.slice(-3).reverse();

  return (
    <div style={{ position: 'relative', padding: '24px 28px' }}>
      <SoftLoader loading={loading} />
      <SectionHeader 
        title="Network Performance Audit" 
        sub="Best-to-Worst Warehouse rankings and bottleneck detection" 
        right={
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
            }}
          >
            <Download size={14} />
            Export Audit
          </button>
        }
      />
      <FilterBar value={filters} onChange={setFilters} />

      {loading && data.length === 0 ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><Spinner size={36} /></div>
      ) : data.length === 0 ? <Empty /> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          
          {/* LEADERBOARD SECTION */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div style={{ ...cardStyle, borderLeft: `4px solid ${T.safe}` }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.safe, marginBottom: 12 }}>Top Performers (Benchmark)</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {top3.map((w, i) => (
                  <div key={w.warehouse} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{i+1}. {w.warehouse}</span>
                    <span style={{ color: T.safe, fontWeight: 800, fontFamily: 'monospace' }}>{w.in_tat_percent.toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ ...cardStyle, borderLeft: `4px solid ${T.severe}` }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.severe, marginBottom: 12 }}>Bottom Performers (Risk Watch)</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {bottom3.map((w, i) => (
                  <div key={w.warehouse} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{i+1}. {w.warehouse}</span>
                    <span style={{ color: T.severe, fontWeight: 800, fontFamily: 'monospace' }}>{w.in_tat_percent.toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* BEST TO WORST CHART */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
              IN TAT % by Warehouse — Best to Worst Performance
            </div>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={sortedByInTat} margin={{ left: 0, right: 30, top: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                <XAxis dataKey="warehouse" tick={{ fontSize: 11, fill: T.muted }} />
                <YAxis tick={{ fontSize: 11, fill: T.muted }} unit="%" domain={[0, 100]} />
                <Tooltip 
                   contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 12 }}
                   formatter={(v: number) => [`${v.toFixed(1)}%`, 'IN TAT %']} 
                />
                <Bar dataKey="in_tat_percent" radius={[4,4,0,0]} onClick={(d) => fetchDrilldown(d.warehouse)}>
                  {sortedByInTat.map((w, i) => (
                    <Cell key={i} fill={w.in_tat_percent > 90 ? T.safe : w.in_tat_percent > 80 ? T.risk : T.severe} />
                  ))}
                  <LabelList dataKey="in_tat_percent" position="top"
                    formatter={(v: number) => `${v.toFixed(0)}%`}
                    style={{ fontSize: 10, fill: T.muted, fontFamily: 'monospace' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* DRILLDOWN SECTION */}
          {selectedWh && (
            <div style={{ ...cardStyle, border: `1px solid ${T.blue}40`, background: `${T.blue}05` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: T.blue }}>{selectedWh} — Deep Dive Audit</div>
                  <div style={{ fontSize: 11, color: T.muted }}>Analyzing specific client and channel bottlenecks for this hub</div>
                </div>
                <button onClick={() => setSelectedWh(null)} style={{ background: 'transparent', border: 'none', color: T.muted, cursor: 'pointer', fontSize: 20 }}>&times;</button>
              </div>

              {drillLoading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner size={24} /></div>
              ) : drilldownData ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                    {/* Client Perf in WH */}
                    <div style={{ background: T.raised, padding: 16, borderRadius: 12 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: T.muted, marginBottom: 12, textTransform: 'uppercase' }}>Client Contribution (IN TAT %)</div>
                      <ResponsiveContainer width="100%" height={150}>
                        <BarChart data={drilldownData.charts?.cl_perf?.slice(0, 5)} layout="vertical">
                          <XAxis type="number" hide domain={[0, 100]} />
                          <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: T.muted }} width={80} />
                          <Tooltip contentStyle={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 11 }} />
                          <Bar dataKey="rate" fill={T.blue} radius={[0, 4, 4, 0]} barSize={8} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    {/* Channel Perf in WH */}
                    <div style={{ background: T.raised, padding: 16, borderRadius: 12 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: T.muted, marginBottom: 12, textTransform: 'uppercase' }}>Channel Bottlenecks</div>
                      <ResponsiveContainer width="100%" height={150}>
                        <BarChart data={drilldownData.charts?.ch_perf} layout="vertical">
                          <XAxis type="number" hide domain={[0, 100]} />
                          <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: T.muted }} width={80} />
                          <Tooltip contentStyle={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 11 }} />
                          <Bar dataKey="rate" fill={T.cyan} radius={[0, 4, 4, 0]} barSize={8} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              ) : <Empty label="Click a warehouse to start analysis" />}
            </div>
          )}

          {/* Stacked zone chart */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
              Zone Composition per Warehouse (% stacked)
            </div>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={zoneStack} margin={{ left: 0, right: 10, top: 5, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                <XAxis dataKey="warehouse" tick={{ fontSize: 10, fill: T.muted }} />
                <YAxis tick={{ fontSize: 10, fill: T.muted }} unit="%" domain={[0, 100]} />
                <Tooltip 
                   contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 12 }}
                   formatter={(v: number, n: string) => [`${v.toFixed(1)}%`, n.replace('_', ' ')]} 
                />
                {['SAFE','RISK','CRITICAL','MILD_DELAY','SEVERE_DELAY','EXTREME_DELAY'].map(zone => (
                  <Bar key={zone} dataKey={zone} stackId="a" fill={ZONE_COLORS[zone]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Ranking table */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
              Performance Audit Table — Click row to drill down
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr>
                    <th style={{ padding: '9px 10px', textAlign: 'left', background: T.raised, color: T.muted, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: `1px solid ${T.border}`, fontFamily: 'monospace' }}>#</th>
                    <th style={{ padding: '9px 10px', textAlign: 'left', background: T.raised, color: T.muted, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: `1px solid ${T.border}`, fontFamily: 'monospace' }}>Warehouse</th>
                    <SortTh k="total_orders" label="Orders" />
                    <SortTh k="efficiency_score" label="Efficiency" />
                    <th style={{ padding: '9px 10px', textAlign: 'right', background: T.raised, color: T.muted, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: `1px solid ${T.border}`, fontFamily: 'monospace' }}>IN TAT %</th>
                    <SortTh k="out_tat_percent" label="OUT TAT %" />
                    <SortTh k="critical_percent" label="Critical %" />
                    <th style={{ padding: '9px 10px', textAlign: 'right', background: T.raised, color: T.muted, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: `1px solid ${T.border}`, fontFamily: 'monospace' }}>Near Breach %</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((w, i) => {
                    const isWeak = w.in_tat_percent < 80;
                    const isSelected = selectedWh === w.warehouse;
                    return (
                      <tr key={w.warehouse}
                        onClick={() => fetchDrilldown(w.warehouse)}
                        style={{ 
                          borderBottom: `1px solid ${T.border}`, 
                          background: isSelected ? `${T.blue}15` : (isWeak ? 'rgba(220,38,38,0.04)' : 'transparent'),
                          cursor: 'pointer'
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = isSelected ? `${T.blue}20` : T.raised)}
                        onMouseLeave={e => (e.currentTarget.style.background = isSelected ? `${T.blue}15` : (isWeak ? 'rgba(220,38,38,0.04)' : 'transparent'))}
                      >
                        <td style={{ padding: '9px 10px', color: T.muted, fontFamily: 'monospace', fontSize: 11 }}>{i+1}</td>
                        <td style={{ padding: '9px 10px', color: T.text, fontWeight: 700 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                             {w.warehouse}
                             {isSelected && <div style={{ width: 6, height: 6, borderRadius: 3, background: T.blue }} />}
                          </div>
                        </td>
                        <td style={{ padding: '9px 10px', textAlign: 'right', color: T.muted }}>{w.total_orders?.toLocaleString()}</td>
                        <td style={{ padding: '9px 10px', textAlign: 'right' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
                            <div style={{ width: 50, height: 5, background: T.raised, borderRadius: 3 }}>
                              <div style={{ width: `${w.efficiency_score}%`, height: '100%', background: isWeak ? T.severe : T.safe, borderRadius: 3 }} />
                            </div>
                            <span style={{ fontFamily: 'monospace', color: isWeak ? T.severe : T.safe, fontWeight: 700, fontSize: 12 }}>
                              {w.efficiency_score?.toFixed(1)}
                            </span>
                          </div>
                        </td>
                        <td style={{ padding: '9px 10px', textAlign: 'right', color: T.safe, fontFamily: 'monospace', fontWeight: 700 }}>{w.in_tat_percent?.toFixed(1)}%</td>
                        <td style={{ padding: '9px 10px', textAlign: 'right', fontFamily: 'monospace' }}>
                          <span style={{ color: w.out_tat_percent > 20 ? T.severe : T.muted }}>
                            {w.out_tat_percent?.toFixed(1)}%
                          </span>
                        </td>
                        <td style={{ padding: '9px 10px', textAlign: 'right', fontFamily: 'monospace' }}>
                          <span style={{ color: w.critical_percent > 20 ? T.critical : T.muted }}>
                            {w.critical_percent?.toFixed(1)}%
                          </span>
                        </td>
                        <td style={{ padding: '9px 10px', textAlign: 'right', color: w.near_breach_percent > 50 ? T.risk : T.muted, fontFamily: 'monospace' }}>
                          {w.near_breach_percent?.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
