import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';

import Layout from './components/Layout';
import Home from './pages/Home';
import Birds from './pages/Birds';
import BirdProfile from './pages/BirdProfile';
import Simulator from './pages/Simulator';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import AdminGate from './components/AdminGate';
import Account from './pages/Account';
import GeneticsGuide from './pages/GeneticsGuide';
import Credits from './pages/Credits';
import Privacy from './pages/Privacy';
import RootErrorBoundary from './components/RootErrorBoundary';

import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/space-grotesk';
import './styles/index.css';
import './styles/features.css';
import './styles/account.css';
import './styles/dark.css';
import './styles/interactions.css';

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
        {/* Respect the visitor's reduced-motion setting in every Motion animation. */}
        <MotionConfig reducedMotion="user">
          <BrowserRouter>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="birds" element={<Birds />} />
                <Route path="birds/:id" element={<BirdProfile />} />
                <Route path="birds/:id/pedigree" element={<BirdProfile />} />
                <Route path="simulator" element={<Simulator />} />
                <Route path="genetics" element={<GeneticsGuide />} />
                <Route path="credits" element={<Credits />} />
                <Route path="privacy" element={<Privacy />} />
                <Route path="login" element={<Auth kind="login" />} />
                <Route path="register" element={<Auth kind="register" />} />
                <Route path="staff/sign-in" element={<Auth kind="staff" />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="account" element={<Account />} />
                <Route path="admin" element={<AdminGate />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </MotionConfig>
      </QueryClientProvider>
    </RootErrorBoundary>
  </React.StrictMode>,
);

// Notify the startup diagnostics that React has initialized.
window.dispatchEvent(new Event('avigen:boot'));
