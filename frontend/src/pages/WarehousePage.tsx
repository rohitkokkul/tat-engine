import React, { useEffect, useState, useCallback } from 'react';
import { getWarehouse, exportCSV } from '../utils/api';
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
      setData(res.data.warehouses);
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
    MILD_DELAY:   ((w.mild_delay_count ?? 0) / (w.total_orders || 1) * 100),
    SEVERE_DELAY: ((w.severe_delay_count ?? 0) / (w.total_orders || 1) * 100),
    EXTREME_DELAY:((w.extreme_delay_count ?? 0) / (w.total_orders || 1) * 100),
  }));

  return (
    <div style={{ position: 'relative', padding: '24px 28px' }}>
      <SoftLoader loading={loading} />
      <SectionHeader 
        title="Warehouse Performance" 
        sub="Efficiency scores, zone breakdown, and TAT ranking" 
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
              transition: 'all 0.2s'
            }}
            onMouseEnter={e => e.currentTarget.style.background = `${T.blue}25`}
            onMouseLeave={e => e.currentTarget.style.background = `${T.blue}15`}
          >
            <Download size={14} />
            Export CSV
          </button>
        }
      />
      <FilterBar value={filters} onChange={setFilters} />

      {(loading && data.length === 0) ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><Spinner size={36} /></div>
      ) : data.length === 0 ? <Empty /> : (
        <>
          {/* OUT TAT % Bar chart */}
          <div style={{ ...cardStyle, marginBottom: 16 }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
              OUT TAT % by Warehouse — Worst to Best
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={[...sorted].sort((a, b) => b.out_tat_percent - a.out_tat_percent)}
                margin={{ left: 0, right: 30, top: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                <XAxis dataKey="warehouse" tick={{ fontSize: 11, fill: T.muted }} />
                <YAxis tick={{ fontSize: 11, fill: T.muted }} unit="%" domain={[0, 100]} />
                <Tooltip contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, fontSize: 12 }}
                  formatter={(v: number) => [`${v.toFixed(1)}%`, 'OUT TAT %']} />
                <Bar dataKey="out_tat_percent" radius={[4,4,0,0]}>
                  {[...sorted].sort((a,b) => b.out_tat_percent - a.out_tat_percent).map((w, i) => (
                    <Cell key={i} fill={w.out_tat_percent > 30 ? T.severe : w.out_tat_percent > 15 ? T.risk : T.safe} />
                  ))}
                  <LabelList dataKey="out_tat_percent" position="top"
                    formatter={(v: number) => `${v.toFixed(0)}%`}
                    style={{ fontSize: 11, fill: T.muted, fontFamily: 'monospace' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Stacked zone chart */}
          <div style={{ ...cardStyle, marginBottom: 16 }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
              Zone Composition per Warehouse (% stacked)
            </div>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={zoneStack} margin={{ left: 0, right: 10, top: 5, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                <XAxis dataKey="warehouse" tick={{ fontSize: 10, fill: T.muted }} />
                <YAxis tick={{ fontSize: 10, fill: T.muted }} unit="%" domain={[0, 100]} />
                <Tooltip contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, fontSize: 12 }}
                  formatter={(v: number, n: string) => [`${v.toFixed(1)}%`, n.replace('_', ' ')]} />
                {['SAFE','RISK','CRITICAL','MILD_DELAY','SEVERE_DELAY','EXTREME_DELAY'].map(zone => (
                  <Bar key={zone} dataKey={zone} stackId="a" fill={ZONE_COLORS[zone]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Ranking table */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 14, fontFamily: 'monospace' }}>
              Efficiency Ranking Table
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
                    <th style={{ padding: '9px 10px', textAlign: 'right', background: T.raised, color: T.muted, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: `1px solid ${T.border}`, fontFamily: 'monospace' }}>Load Factor</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((w, i) => {
                    const isWeak = w.efficiency_score < 40;
                    return (
                      <tr key={w.warehouse}
                        style={{ borderBottom: `1px solid ${T.border}`, background: isWeak ? 'rgba(220,38,38,0.04)' : 'transparent' }}
                        onMouseEnter={e => (e.currentTarget.style.background = T.raised)}
                        onMouseLeave={e => (e.currentTarget.style.background = isWeak ? 'rgba(220,38,38,0.04)' : 'transparent')}
                      >
                        <td style={{ padding: '9px 10px', color: T.muted, fontFamily: 'monospace', fontSize: 11 }}>{i+1}</td>
                        <td style={{ padding: '9px 10px', color: T.text, fontWeight: 700 }}>{w.warehouse}</td>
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
                        <td style={{ padding: '9px 10px', textAlign: 'right', color: T.safe, fontFamily: 'monospace' }}>{w.in_tat_percent?.toFixed(1)}%</td>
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
                        <td style={{ padding: '9px 10px', textAlign: 'right', color: T.muted, fontFamily: 'monospace' }}>
                          {(w.load_factor * 100)?.toFixed(0)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
