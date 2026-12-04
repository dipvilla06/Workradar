import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ScenarioProvider } from './context/ScenarioContext';
import { AppShell } from './components/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { PriorityFeedPage } from './pages/PriorityFeedPage';
import { ItemDetailsPage } from './pages/ItemDetailsPage';
import { SearchPage } from './pages/SearchPage';
import { NotFoundPage } from './pages/NotFoundPage';

export const App: React.FC = () => {
  return (
    <ScenarioProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/priority-feed" element={<PriorityFeedPage />} />
            <Route path="/item/:id" element={<ItemDetailsPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ScenarioProvider>
  );
};

export default App;
