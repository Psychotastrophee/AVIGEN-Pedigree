
import React from 'react';
import ReactDOM from 'react-dom/client';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import Layout from './components/Layout';
import Home from './pages/Home';
import Birds from './pages/Birds';
import BirdProfile from './pages/BirdProfile';
import Simulator from './pages/Simulator';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Admin from './pages/Admin';
import GeneticsGuide from './pages/GeneticsGuide';
import RootErrorBoundary from './components/RootErrorBoundary';

import './styles/index.css';
import './styles/pedigree-overrides.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RootErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter
          future={{
            v7_startTransition: true,
            v7_relativeSplatPath: true,
          }}
        >
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="birds" element={<Birds />} />
              <Route path="birds/:id" element={<BirdProfile />} />
              <Route
                path="birds/:id/pedigree"
                element={<BirdProfile />}
              />
              <Route path="simulator" element={<Simulator />} />
              <Route path="genetics" element={<GeneticsGuide />} />
              <Route path="login" element={<Auth kind="login" />} />
              <Route
                path="register"
                element={<Auth kind="register" />}
              />
              <Route
                path="staff/sign-in"
                element={<Auth kind="staff" />}
              />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="admin" element={<Admin />} />
              <Route
                path="*"
                element={<Navigate to="/" replace />}
              />
            </Route>
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </RootErrorBoundary>
  </React.StrictMode>
);

// Notify the startup diagnostics that React has initialized.
window.dispatchEvent(new Event('avigen:boot'));
