/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import * as React from 'react';
import { AdminWorkspace } from './components/admin/AdminWorkspace.tsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx';
import { CustomerPortal } from './components/customer/CustomerPortal.tsx';
import { AuthProvider } from './context/AuthContext.tsx';

export default function App() {
  const [workspaceMode, setWorkspaceMode] = React.useState<'customer' | 'admin'>(() => {
    try {
      const saved = window.sessionStorage.getItem('bumb_workspace_mode');
      return saved === 'admin' ? 'admin' : 'customer';
    } catch {
      return 'customer';
    }
  });

  const switchMode = (next: 'customer' | 'admin') => {
    setWorkspaceMode(next);
    try {
      window.sessionStorage.setItem('bumb_workspace_mode', next);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <ErrorBoundary>
      <AuthProvider>
        {workspaceMode === 'admin' ? (
          <AdminWorkspace onBackToCatalog={() => switchMode('customer')} />
        ) : (
          <CustomerPortal onOpenAdminWorkspace={() => switchMode('admin')} />
        )}
      </AuthProvider>
    </ErrorBoundary>
  );
}
