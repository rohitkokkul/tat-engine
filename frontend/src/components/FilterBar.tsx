import React, { useEffect, useState } from 'react';
import { getFilters, exportCSV } from '../utils/api';
import type { Filters } from '../utils/api';
import { MultiSelect, FilterSelect, Btn, T } from './UI';
import { analytics } from '../utils/analytics';
import { Download, RotateCcw } from 'lucide-react';

interface Props {
  value: Filters;
  onChange: (f: Filters) => void;
  showDate?: boolean;
}

export default function FilterBar({ value, onChange, showDate = true }: Props) {
  const [opts, setOpts] = useState<Record<string, string[]>>({});

  useEffect(() => {
    // Fetch options once on mount to prevent flickering during selection
    getFilters({}).then(r => setOpts(r.data)).catch(() => {});
  }, []);

  const set = (k: keyof Filters, v: string) => {
    const newVal = v || undefined;
    onChange({ ...value, [k]: newVal });
    analytics.track({ 
      name: 'filter_applied', 
      properties: { filter_type: k, values: v ? v.split(',') : [] } 
    });
  };
  const reset = () => {
    onChange({});
    analytics.track({ name: 'filter_applied', properties: { filter_type: 'all', values: [] } });
  };

  const handleExport = () => {
    analytics.track({ name: 'report_exported', properties: { filters_active: Object.values(value).some(Boolean) } });
    exportCSV(value);
  };

  const user = JSON.parse(localStorage.getItem('tat_user') || '{}');
  const isWHUser = user.role === 'WH_USER';

  const anyActive = Object.values(value).some(Boolean);

  return (
    <div style={{
      background: '#0d1117', border: `1px solid ${T.border}`,
      borderRadius: 10, padding: '14px 18px',
      display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end',
      marginBottom: 20,
    }}>
      <MultiSelect label="Warehouse" value={value.warehouse || ''}
        options={opts.warehouse || []} onChange={v => set('warehouse', v)}
        disabled={isWHUser} />
      <MultiSelect label="Channel" value={value.channel || ''}
        options={opts.channel || []} onChange={v => set('channel', v)} />
      <MultiSelect label="Client" value={value.client || ''}
        options={opts.client || []} onChange={v => set('client', v)} />
      <MultiSelect label="Operation" value={value.operation_type || ''}
        options={opts.operation_type || []} onChange={v => set('operation_type', v)} />
      <MultiSelect label="Status" value={value.status || ''}
        options={opts.status || []} onChange={v => set('status', v)} />

      {showDate && (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: T.muted }}>From</label>
            <input type="date" value={value.date_from || ''} onChange={e => set('date_from', e.target.value)}
              style={{ background: '#1a2235', border: `1px solid ${T.border}`, borderRadius: 7, padding: '7px 10px', color: T.text, fontSize: 13, outline: 'none' }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: T.muted }}>To</label>
            <input type="date" value={value.date_to || ''} onChange={e => set('date_to', e.target.value)}
              style={{ background: '#1a2235', border: `1px solid ${T.border}`, borderRadius: 7, padding: '7px 10px', color: T.text, fontSize: 13, outline: 'none' }} />
          </div>
        </>
      )}

      <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
        <Btn variant="primary" onClick={handleExport} small>
          <Download size={13} /> Export CSV
        </Btn>
        {anyActive && (
          <Btn variant="ghost" onClick={reset} small>
            <RotateCcw size={13} /> Reset
          </Btn>
        )}
      </div>
    </div>
  );
}
