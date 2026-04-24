import axios from 'axios';

const BASE = 'http://localhost:8000/api';
export const api = axios.create({ baseURL: BASE });

api.interceptors.request.use(config => {
  const token = localStorage.getItem('tat_token');
  if (token) {
    config.headers.Authorization = token;
  }
  return config;
});

export type Filters = {
  warehouse?: string;
  channel?: string;
  client?: string;
  operation_type?: string;
  date_from?: string;
  date_to?: string;
  status?: string;
};

const qs = (f: Filters) =>
  Object.fromEntries(Object.entries(f).filter(([, v]) => v));

export const getOverview    = (f: Filters = {}) => api.get('/metrics/overview', { params: qs(f) });
export const getWarehouse   = (f: Filters = {}) => api.get('/metrics/warehouse', { params: qs(f) });
export const getDistribution = (f: Filters = {}) => api.get('/metrics/distribution', { params: qs(f) });
export const getTrends      = (p: { group_by?: string; warehouse?: string; date_from?: string; date_to?: string } = {}) =>
  api.get('/metrics/trends', { params: p });
export const getRootCause   = (group_by: string, f: Filters = {}) =>
  api.get('/metrics/root-cause', { params: { group_by, ...qs(f) } });
export const getRiskOrders  = (limit = 50, f: Filters = {}) =>
  api.get('/risk/orders', { params: { limit, ...qs(f) } });
export const getExecutive   = (f: Filters = {}) => api.get('/metrics/executive', { params: qs(f) });
export const getFilters     = (f: Filters = {}) => api.get('/filters', { params: qs(f) });
export const getHealth      = () => api.get('/health');
export const getReportcard  = (date: string) => api.get('/metrics/reportcard', { params: { date } });

export const uploadFile = (file: File, dryRun = false) => {
  const fd = new FormData();
  fd.append('file', file);
  return api.post(`/upload${dryRun ? '?dry_run=true' : ''}`, fd);
};

export const exportCSV = async (f: Filters = {}) => {
  const res = await api.get('/export', { params: qs(f), responseType: 'blob' });
  const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'tat_export.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 100);
};

export const wipeData = () => api.delete('/data/wipe');

// Admin - User Management
export const getUsers = () => api.get('/admin/users');
export const registerUser = (data: any) => api.post('/admin/users', data);
export const updateUser = (id: number, data: any) => api.put(`/admin/users/${id}`, data);
export const deleteUser = (id: number) => api.delete(`/admin/users/${id}`);
export const getWarehouses = () => api.get('/admin/warehouses');
export const getUploadHistory = () => api.get('/upload/history');
export const getDashboardSummary = (f: Filters) => api.get('/dashboard/summary', { params: f });
export const getKamDashboard = (f: Filters) => api.get('/kam/dashboard', { params: f });

export default api;
