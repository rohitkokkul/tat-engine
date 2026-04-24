import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import CommandCenter from './pages/CommandCenter';
import WarehousePage from './pages/WarehousePage';
import DistributionPage from './pages/DistributionPage';
import { TrendsPage, RootCausePage, OptimizationPage, UploadPage, LoginPage, ReportcardPage, KamBoardPage } from './pages/OtherPages';
import ClientPage from './pages/ClientPage';
import StrategicPerformance from './pages/StrategicPerformance';
import UserManagement from './pages/UserManagement';

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const token = localStorage.getItem('tat_token');
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

import { FilterProvider } from './utils/FilterContext';

export default function App() {
  return (
    <FilterProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route index               element={<CommandCenter />} />
            <Route path="strategic"     element={<StrategicPerformance />} />
            <Route path="warehouse"    element={<WarehousePage />} />
            <Route path="distribution" element={<DistributionPage />} />
            <Route path="trends"       element={<TrendsPage />} />
            <Route path="root-cause"   element={<RootCausePage />} />
            <Route path="client"       element={<ClientPage />} />
            <Route path="optimization" element={<OptimizationPage />} />
            <Route path="upload"       element={<UploadPage />} />
            <Route path="users"        element={<UserManagement />} />
            <Route path="reportcard"   element={<ReportcardPage />} />
            <Route path="kam-board"    element={<KamBoardPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </FilterProvider>
  );
}
