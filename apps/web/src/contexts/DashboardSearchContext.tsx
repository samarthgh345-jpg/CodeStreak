import { createContext, useContext } from 'react';

export interface SearchContextType {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}

export const DashboardSearchContext = createContext<SearchContextType>({
  searchQuery: '',
  setSearchQuery: () => {},
});

export function useDashboardSearch() {
  return useContext(DashboardSearchContext);
}
