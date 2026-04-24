import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { T } from './UI';
import {
  Radar, Upload, BarChart3, GitBranch,
  TrendingUp, Search, Zap, ChevronLeft, ChevronRight, LogOut, User, FileText, ShieldAlert
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const NAV = [
  { to: '/kam-board',   icon: <ShieldAlert size={17} />,label: 'KAM Board',            key: 'kam-board' },
  { to: '/',            icon: <Radar size={17} />,     label: 'Command Center',       key: 'dashboard' },
  { to: '/strategic',    icon: <TrendingUp size={17} />,label: 'Strategic Audit',      key: 'dashboard' },
  { to: '/warehouse',   icon: <BarChart3 size={17} />, label: 'Warehouse Performance',key: 'warehouse' },
  { to: '/reportcard',  icon: <FileText size={17} />,   label: 'Warehouse Reportcard', key: 'reportcard' },
  { to: '/distribution',icon: <GitBranch size={17} />, label: 'Risk & Distribution',  key: 'distribution' },
  { to: '/trends',      icon: <TrendingUp size={17} />,label: 'Trends & Cohorts',     key: 'trends' },
  { to: '/root-cause',  icon: <Search size={17} />,    label: 'Root Cause Explorer',  key: 'root-cause' },
  { to: '/client',      icon: <User size={17} />,      label: 'Client View',          key: 'dashboard' },
  { to: '/optimization',icon: <Zap size={17} />,       label: 'Optimization Panel',   key: 'optimization' },
  { to: '/upload',      icon: <Upload size={17} />,    label: 'Data Upload',          key: 'upload' },
  { to: '/users',       icon: <User size={17} />,      label: 'User Management',      key: 'users' },
];

export default function Layout() {
  const [collapsed, setCollapsed] = useState(false);
  const W = collapsed ? 56 : 218;

  const user = JSON.parse(localStorage.getItem('tat_user') || '{}');
  const allowed = (user.allowed_pages || '').split(',').filter((x: string) => x);

  const filteredNav = NAV.filter(item => {
    if (user.role === 'ADMIN') return true;
    return allowed.includes(item.key);
  });

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: T.bg }}>
      {/* Sidebar */}
      <nav style={{
        width: W, flexShrink: 0, background: T.surface,
        borderRight: `1px solid ${T.border}`,
        display: 'flex', flexDirection: 'column',
        transition: 'width 0.2s ease', overflow: 'hidden',
      }}>
        {/* Logo */}
        <div style={{
          padding: collapsed ? '16px 0' : '16px 14px',
          borderBottom: `1px solid ${T.border}`,
          display: 'flex', alignItems: 'center', gap: 10,
          justifyContent: collapsed ? 'center' : 'flex-start',
        }}>
          <div style={{
            width: 28, height: 28, borderRadius: 7,
            background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Radar size={16} color="#fff" />
          </div>
          {!collapsed && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: T.text, whiteSpace: 'nowrap', lineHeight: 1 }}>
                TAT Engine
              </div>
              <div style={{ fontSize: 9, color: T.muted, fontFamily: 'monospace', marginTop: 2 }}>
                BREACH PREVENTION v2
              </div>
            </div>
          )}
        </div>

        {/* Nav */}
        <div style={{ flex: 1, padding: '10px 6px', display: 'flex', flexDirection: 'column', gap: 2, overflowY: 'auto' }}>
          {filteredNav.map(item => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} style={({ isActive }) => ({
              display: 'flex', alignItems: 'center',
              gap: 10, padding: collapsed ? '9px 0' : '9px 10px',
              justifyContent: collapsed ? 'center' : 'flex-start',
              borderRadius: 8, textDecoration: 'none',
              color: isActive ? T.blue : T.muted,
              background: isActive ? `${T.blue}14` : 'transparent',
              fontSize: 13, fontWeight: isActive ? 600 : 400,
              whiteSpace: 'nowrap', overflow: 'hidden',
            })}>
              <span style={{ flexShrink: 0 }}>{item.icon}</span>
              {!collapsed && item.label}
            </NavLink>
          ))}
        </div>

        {/* User profile */}
        <div style={{ padding: '12px 10px', borderTop: `1px solid ${T.border}`, background: T.raised }}>
          {!collapsed ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 32, height: 32, borderRadius: '50%', background: T.border, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <User size={16} color={T.muted} />
              </div>
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: T.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {JSON.parse(localStorage.getItem('tat_user') || '{}').username || 'User'}
                </div>
                <div style={{ fontSize: 9, color: T.blue, fontWeight: 700, textTransform: 'uppercase' }}>
                  {JSON.parse(localStorage.getItem('tat_user') || '{}').role || 'Guest'}
                </div>
              </div>
              <button onClick={() => { localStorage.clear(); window.location.href = '/login'; }} 
                style={{ background: 'transparent', border: 'none', color: T.dim, cursor: 'pointer', padding: 4 }}>
                <LogOut size={14} />
              </button>
            </div>
          ) : (
             <button onClick={() => { localStorage.clear(); window.location.href = '/login'; }} 
               style={{ width: '100%', background: 'transparent', border: 'none', color: T.dim, cursor: 'pointer', padding: '8px 0', display: 'flex', justifyContent: 'center' }}>
               <LogOut size={16} />
             </button>
          )}
        </div>

        {/* Collapse toggle */}
        <div style={{ padding: '6px', borderTop: `1px solid ${T.border}` }}>
          <button onClick={() => setCollapsed(c => !c)} style={{
            width: '100%', display: 'flex', alignItems: 'center',
            justifyContent: 'center', padding: 8,
            background: 'transparent', border: 'none',
            color: T.dim, cursor: 'pointer', borderRadius: 6,
          }}>
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
      </nav>

      {/* Main */}
      <main style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        <Outlet />
      </main>
    </div>
  );
}
