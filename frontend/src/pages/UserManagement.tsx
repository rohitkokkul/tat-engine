import React, { useEffect, useState } from 'react';
import { getUsers, registerUser, updateUser, deleteUser, getWarehouses } from '../utils/api';
import { SectionHeader, Spinner, T, cardStyle, Btn, SoftLoader, Empty } from '../components/UI';
import { User, Shield, Warehouse, Key, Save, Trash2, Plus } from 'lucide-react';

export default function UserManagement() {
  const [users, setUsers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    username: '',
    password: '',
    role: 'WH_USER',
    assigned_warehouse: '',
    allowed_pages: 'dashboard,warehouse,distribution,kam-board'
  });

  const load = async () => {
    setLoading(true);
    try {
      const [uRes, wRes] = await Promise.all([getUsers(), getWarehouses()]);
      setUsers(uRes.data || []);
      setWarehouses(wRes.data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSave = async () => {
    try {
      if (editing) {
        await updateUser(editing.id, form);
      } else {
        await registerUser(form);
      }
      setEditing(null);
      setForm({ username: '', password: '', role: 'WH_USER', assigned_warehouse: '', allowed_pages: 'dashboard,warehouse,distribution,kam-board' });
      load();
    } catch (e) {
      alert('Failed to save user');
    }
  };

  const handleEdit = (u: any) => {
    setEditing(u);
    setForm({
      username: u.username,
      password: '',
      role: u.role,
      assigned_warehouse: u.assigned_warehouse,
      allowed_pages: u.allowed_pages
    });
  };

  const pageOptions = [
    { key: 'dashboard', label: 'Command Center' },
    { key: 'kam-board', label: 'KAM Board (Alert Engine)' },
    { key: 'reportcard', label: 'Warehouse Reportcard' },
    { key: 'warehouse', label: 'WH Performance' },
    { key: 'distribution', label: 'Risk & Distribution' },
    { key: 'trends', label: 'Trends & Cohorts' },
    { key: 'root-cause', label: 'Root Cause Explorer' },
    { key: 'optimization', label: 'Optimization Panel' },
    { key: 'upload', label: 'Data Upload' },
    { key: 'users', label: 'User Management' },
  ];

  const togglePage = (p: string) => {
    const pages = form.allowed_pages.split(',').filter(x => x);
    if (pages.includes(p)) {
      setForm({ ...form, allowed_pages: pages.filter(x => x !== p).join(',') });
    } else {
      setForm({ ...form, allowed_pages: [...pages, p].join(',') });
    }
  };

  return (
    <div style={{ padding: '24px 28px' }}>
      <SoftLoader loading={loading} />
      <SectionHeader title="User Management" sub="Register users, map them to warehouses, and control feature access." />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 20 }}>
        {/* User List */}
        <div style={{ ...cardStyle }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: T.muted, marginBottom: 16, fontFamily: 'monospace' }}>
            System Users ({users.length})
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${T.border}` }}>
                  <th style={{ textAlign: 'left', padding: '12px 10px', color: T.muted }}>Username</th>
                  <th style={{ textAlign: 'left', padding: '12px 10px', color: T.muted }}>Role</th>
                  <th style={{ textAlign: 'left', padding: '12px 10px', color: T.muted }}>Warehouse Mapping</th>
                  <th style={{ textAlign: 'right', padding: '12px 10px', color: T.muted }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u: any) => (
                  <tr key={u.id} style={{ borderBottom: `1px solid ${T.border}` }}>
                    <td style={{ padding: '12px 10px', fontWeight: 600 }}>{u.username}</td>
                    <td style={{ padding: '12px 10px' }}>
                      <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 4, background: u.role === 'ADMIN' ? `${T.severe}20` : `${T.blue}20`, color: u.role === 'ADMIN' ? T.severe : T.blue, fontWeight: 800 }}>
                        {u.role}
                      </span>
                    </td>
                    <td style={{ padding: '12px 10px', color: T.muted, fontSize: 12 }}>
                      {u.assigned_warehouse || <span style={{ opacity: 0.5 }}>GLOBAL (All)</span>}
                    </td>
                    <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                      <Btn small variant="ghost" onClick={() => handleEdit(u)} style={{ marginRight: 6 }}>Edit</Btn>
                      <Btn small variant="ghost" onClick={() => { if(confirm('Delete user?')) deleteUser(u.id).then(load); }} style={{ color: T.severe }}>Delete</Btn>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Edit/Add Form */}
        <div style={{ ...cardStyle, background: T.raised }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: T.blue, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
            {editing ? <User size={16}/> : <Plus size={16}/>}
            {editing ? 'EDIT USER' : 'REGISTER NEW USER'}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={{ fontSize: 11, color: T.muted, display: 'block', marginBottom: 4 }}>Username</label>
              <input 
                type="text" 
                value={form.username} 
                onChange={e => setForm({...form, username: e.target.value})}
                disabled={!!editing}
                style={{ width: '100%', background: T.surface, border: `1px solid ${T.border}`, padding: '10px 12px', borderRadius: 8, color: T.text }} 
              />
            </div>

            <div>
              <label style={{ fontSize: 11, color: T.muted, display: 'block', marginBottom: 4 }}>{editing ? 'New Password (Leave blank to keep)' : 'Password'}</label>
              <input 
                type="password" 
                value={form.password} 
                onChange={e => setForm({...form, password: e.target.value})}
                style={{ width: '100%', background: T.surface, border: `1px solid ${T.border}`, padding: '10px 12px', borderRadius: 8, color: T.text }} 
              />
            </div>

            <div>
              <label style={{ fontSize: 11, color: T.muted, display: 'block', marginBottom: 4 }}>System Role</label>
              <select 
                value={form.role} 
                onChange={e => setForm({...form, role: e.target.value})}
                style={{ width: '100%', background: T.surface, border: `1px solid ${T.border}`, padding: '10px 12px', borderRadius: 8, color: T.text }}
              >
                <option value="WH_USER">Warehouse User (Mapped Data Only)</option>
                <option value="KAM">KAM (Client Specific - Planned)</option>
                <option value="ADMIN">Administrator (Global Access)</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: 11, color: T.muted, display: 'block', marginBottom: 4 }}>Assigned Warehouse</label>
              <select 
                value={form.assigned_warehouse} 
                onChange={e => setForm({...form, assigned_warehouse: e.target.value})}
                style={{ width: '100%', background: T.surface, border: `1px solid ${T.border}`, padding: '10px 12px', borderRadius: 8, color: T.text }}
              >
                <option value="">Global / Not Assigned</option>
                {warehouses.map(w => <option key={w} value={w}>{w}</option>)}
              </select>
            </div>

            <div>
              <label style={{ fontSize: 11, color: T.muted, display: 'block', marginBottom: 8 }}>Allowed Features</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 6 }}>
                {pageOptions.map(p => (
                  <div key={p.key} onClick={() => togglePage(p.key)} style={{
                    display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px',
                    background: form.allowed_pages.includes(p.key) ? `${T.blue}15` : T.surface,
                    borderRadius: 6, cursor: 'pointer', border: `1px solid ${form.allowed_pages.includes(p.key) ? T.blue : T.border}`,
                    transition: 'all 0.2s'
                  }}>
                    <div style={{ 
                      width: 14, height: 14, borderRadius: 3, border: `1px solid ${T.muted}`,
                      background: form.allowed_pages.includes(p.key) ? T.blue : 'transparent',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      {form.allowed_pages.includes(p.key) && <div style={{ width: 6, height: 6, background: '#fff', borderRadius: 1 }} />}
                    </div>
                    <span style={{ fontSize: 12, color: form.allowed_pages.includes(p.key) ? T.text : T.muted }}>{p.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
              <Btn onClick={handleSave} style={{ flex: 1 }} icon={<Save size={16}/>}>
                {editing ? 'Update User' : 'Register User'}
              </Btn>
              {editing && <Btn onClick={() => setEditing(null)} variant="ghost">Cancel</Btn>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
