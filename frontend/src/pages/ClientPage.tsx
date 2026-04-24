import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../utils/api';
import type { Filters } from '../utils/api';
import { SectionHeader, Spinner, T, cardStyle, Empty } from '../components/UI';
import FilterBar from '../components/FilterBar';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, Legend
} from 'recharts';

import { useFilters } from '../utils/FilterContext';

export default function ClientPage() {
  const [data, setData]       = useState<any>(null);
  const { filters, setFilters } = useFilters();
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/metrics/client', { params: filters });
      setData(res.data || { clients: [] });
    } catch (e) { 
      console.error(e); 
      setData({ clients: [] });
    }
    finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  if (loading && !data) return <div style={{ padding: 40, textAlign: 'center' }}><Spinner size={30} /></div>;

  return (
    <div style={{ padding: '24px 28px' }}>
      <SectionHeader title="Client Performance View" sub="KAM Analysis: Client-level TAT trends and channel distribution" />
      <FilterBar value={filters} onChange={setFilters} />

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><Spinner size={36} /></div>
      ) : !data?.clients?.length ? <Empty /> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
           <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(450px, 1fr))', gap: 16 }}>
              {data.clients.map((c: any) => (
                <div key={c.client} style={{ ...cardStyle }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: T.muted }}>Client</div>
                      <div style={{ fontSize: 18, fontWeight: 800, color: T.text }}>{c.client}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 24, fontWeight: 900, color: c.in_tat_percent > 90 ? T.safe : c.in_tat_percent > 80 ? T.risk : T.severe }}>
                        {c.in_tat_percent.toFixed(1)}%
                      </div>
                      <div style={{ fontSize: 10, color: T.muted, textTransform: 'uppercase' }}>IN TAT SCORE</div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
                    <div style={{ background: T.raised, padding: 12, borderRadius: 8 }}>
                      <div style={{ fontSize: 18, fontWeight: 800, color: T.text }}>{c.total_orders}</div>
                      <div style={{ fontSize: 10, color: T.muted }}>TOTAL ORDERS</div>
                    </div>
                    <div style={{ background: T.raised, padding: 12, borderRadius: 8 }}>
                      <div style={{ fontSize: 18, fontWeight: 800, color: T.text }}>{c.total_units}</div>
                      <div style={{ fontSize: 10, color: T.muted }}>TOTAL UNITS</div>
                    </div>
                  </div>

                  <div style={{ height: 120 }}>
                    <div style={{ fontSize: 10, color: T.muted, marginBottom: 8, fontWeight: 700 }}>PERFORMANCE TREND</div>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={c.trend}>
                        <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
                        <XAxis dataKey="date" hide />
                        <YAxis domain={[0, 100]} hide />
                        <Tooltip />
                        <Line type="monotone" dataKey="pct" stroke={T.blue} strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ))}
           </div>
        </div>
      )}
    </div>
  );
}
