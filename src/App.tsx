/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import * as React from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AdminWorkspace } from './components/admin/AdminWorkspace.tsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx';
import { CustomerPortal } from './components/customer/CustomerPortal.tsx';
import { AuthProvider } from './context/AuthContext.tsx';

function AppRoutes() {
  const navigate = useNavigate();

  const openAdmin = () => navigate('/admin');
  const backToCatalog = () => navigate('/');

  return (
    <Routes>
      <Route
        path="/admin"
        element={<AdminWorkspace onBackToCatalog={backToCatalog} />}
      />
      <Route
        path="/admin/:section"
        element={<AdminWorkspace onBackToCatalog={backToCatalog} />}
      />
      <Route
        path="/produk/:id"
        element={<CustomerPortal onOpenAdminWorkspace={openAdmin} />}
      />
      <Route
        path="/sewa"
        element={<CustomerPortal onOpenAdminWorkspace={openAdmin} />}
      />
      <Route
        path="/berhasil"
        element={<CustomerPortal onOpenAdminWorkspace={openAdmin} />}
      />
      <Route
        path="/lacak"
        element={<CustomerPortal onOpenAdminWorkspace={openAdmin} />}
      />
      <Route
        path="/lacak/:code"
        element={<CustomerPortal onOpenAdminWorkspace={openAdmin} />}
      />
      <Route
        path="/riwayat"
        element={<CustomerPortal onOpenAdminWorkspace={openAdmin} />}
      />
      <Route
        path="/akun"
        element={<CustomerPortal onOpenAdminWorkspace={openAdmin} />}
      />
      <Route
        path="/sop"
        element={<CustomerPortal onOpenAdminWorkspace={openAdmin} />}
      />
      <Route
        path="/"
        element={<CustomerPortal onOpenAdminWorkspace={openAdmin} />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </ErrorBoundary>
  );
}
