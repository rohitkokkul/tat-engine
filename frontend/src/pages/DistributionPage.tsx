import React, { useEffect, useState, useCallback } from 'react';
import { getDistribution } from '../utils/api';
import type { Filters } from '../utils/api';
import { SectionHeader, Spinner, T, cardStyle, ZONE_COLORS, Empty, SoftLoader } from '../components/UI';
import FilterBar from '../components/FilterBar';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from 'recharts';

import { useFilters } from '../utils/FilterContext';

export default function DistributionPage() {
  const [data, setData]       = useState<any>(null);
  const { filters, setFilters } = useFilters();
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDistribution(filters);
      setData(res.data);
    } finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  const ChartCard = ({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) => (
    <div style={{ ...cardStyle }}>
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, fontFamily: 'monospace' }}>{title}</div>
        <div style={{ fontSize: 12, color: T.dim, marginTop: 3 }}>{sub}</div>
      </div>
      {children}
    </div>
  );

  return (
    <div style={{ position: 'relative', padding: '24px 28px' }}>
      <SoftLoader loading={loading} />
      <SectionHeader title="Risk & Distribution" sub="SLA utilization histogram, delay depth, and aging exposure" />
      <FilterBar value={filters} onChange={setFilters} />

      {(loading && !data) ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><Spinner size={36} /></div>
      ) : !data ? <Empty /> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* SLA Utilization Histogram */}
          <ChartCard
            title="SLA Utilization Histogram"
            sub="Distribution of sla_utilization across all orders. Red zones = breached. Orange = at risk."
          >
            {!data.sla_histogram?.length ? <Empty /> : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data.sla_histogram} margin={{ left: 0, right: 10, top: 5, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 9, fill: T.muted }} angle={-30} textAnchor="end" interval={1} />
                  <YAxis tick={{ fontSize: 11, fill: T.muted }} />
                  <Tooltip contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, fontSize: 12 }}
                    formatter={(v: number, _: string, props: any) => [
                      `${v} orders (${props.payload.zone?.replace('_',' ')})`, 'Count'
                    ]} />
                  <Bar dataKey="count" radius={[3,3,0,0]}>
                    {data.sla_histogram.map((b: any, i: number) => (
                      <Cell key={i} fill={ZONE_COLORS[b.zone] || T.muted} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
            {/* Zone legend */}
            <div style={{ display: 'flex', gap: 12, marginTop: 12, flexWrap: 'wrap' }}>
              {Object.entries(ZONE_COLORS).map(([zone, color]) => (
                <div key={zone} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: T.muted }}>
                  <div style={{ width: 10, height: 10, borderRadius: 2, background: color }} />
                  {zone.replace('_', ' ')}
                </div>
              ))}
            </div>
          </ChartCard>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {/* Delay histogram */}
            <ChartCard
              title="Delay Depth Distribution"
              sub="For breached orders only — how far beyond SLA?"
            >
              {!data.delay_histogram?.length ? <Empty msg="No breached orders" /> : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={data.delay_histogram} margin={{ left: 0, right: 10, top: 5, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: T.muted }} />
                    <YAxis tick={{ fontSize: 11, fill: T.muted }} />
                    <Tooltip contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, fontSize: 12 }} />
                    <Bar dataKey="count" name="Orders" fill={T.severe} radius={[3,3,0,0]}>
                      {data.delay_histogram.map((_: any, i: number) => {
                        const intensity = Math.min(1, i / (data.delay_histogram.length - 1));
                        const r = Math.round(220 + intensity * 35);
                        return <Cell key={i} fill={`rgb(${r}, ${40 - i*4}, ${30 - i*3})`} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartCard>

            {/* Aging buckets */}
            <ChartCard
              title="Active Order Aging Buckets"
              sub="Unprocessed orders grouped by how long they've been waiting"
            >
              {!data.aging_buckets?.length ? <Empty msg="No active orders" /> : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={data.aging_buckets} margin={{ left: 0, right: 10, top: 5, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: T.muted }} />
                    <YAxis tick={{ fontSize: 11, fill: T.muted }} />
                    <Tooltip contentStyle={{ background: T.raised, border: `1px solid ${T.border}`, fontSize: 12 }} />
                    <Bar dataKey="count" name="Active Orders" radius={[3,3,0,0]}>
                      {(data.aging_buckets || []).map((_: any, i: number) => {
                        const colors = [T.safe, T.safe, T.risk, T.risk, T.critical, T.severe];
                        return <Cell key={i} fill={colors[Math.min(i, colors.length-1)]} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartCard>
          </div>

          {/* Risk Score Table */}
          <div style={{ ...cardStyle }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 8, fontFamily: 'monospace' }}>
              SLA Zone Thresholds Reference
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
              {[
                { zone: 'SAFE',          range: '< 0.5',       meaning: 'Under half of SLA used' },
                { zone: 'RISK',          range: '0.5 – 0.9',   meaning: 'Approaching limit, monitor' },
                { zone: 'CRITICAL',      range: '0.9 – 1.0',   meaning: 'At the SLA edge, urgent' },
                { zone: 'MILD_DELAY',    range: '1.0 – 1.2',   meaning: 'Slight breach, act soon' },
                { zone: 'SEVERE_DELAY',  range: '1.2 – 2.0',   meaning: 'Significant breach, escalate' },
                { zone: 'EXTREME_DELAY', range: '> 2.0',       meaning: 'Critical breach, executive alert' },
              ].map(r => (
                <div key={r.zone} style={{
                  background: T.raised, borderRadius: 8, padding: '12px 14px',
                  borderLeft: `3px solid ${ZONE_COLORS[r.zone]}`,
                }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: ZONE_COLORS[r.zone], fontFamily: 'monospace', marginBottom: 4 }}>
                    {r.zone.replace('_', ' ')}
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: T.text, marginBottom: 4, fontFamily: 'monospace' }}>
                    {r.range}
                  </div>
                  <div style={{ fontSize: 12, color: T.muted }}>{r.meaning}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
