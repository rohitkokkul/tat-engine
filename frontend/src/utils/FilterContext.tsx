import React, { createContext, useContext, useState, ReactNode } from 'react';
import type { Filters } from './api';

interface FilterContextType {
  filters: Filters;
  setFilters: (f: Filters) => void;
  dashboardData: any;
  setDashboardData: (data: any) => void;
}

const FilterContext = createContext<FilterContextType | undefined>(undefined);

export const FilterProvider = ({ children }: { children: ReactNode }) => {
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [filters, setFilters] = useState<Filters>(() => {
    const userStr = localStorage.getItem('tat_user');
    if (userStr) {
      const user = JSON.parse(userStr);
      if (user.role === 'WH_USER' && user.assigned_warehouse) {
        return { warehouse: user.assigned_warehouse };
      }
    }
    return {};
  });

  return (
    <FilterContext.Provider value={{ filters, setFilters, dashboardData, setDashboardData }}>
      {children}
    </FilterContext.Provider>
  );
};

export const useFilters = () => {
  const context = useContext(FilterContext);
  if (context === undefined) {
    throw new Error('useFilters must be used within a FilterProvider');
  }
  return context;
};
