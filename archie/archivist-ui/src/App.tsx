import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ArchieAppShell } from './layouts/ArchieAppShell';
import { SettingsProvider } from './contexts/SettingsContext';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import FileVaultPage from './pages/FileVaultPage';
import MemoriesPage from './pages/MemoriesPage';
import SystemPage from './pages/SystemPage';
import SecurityPage from './pages/SecurityPage';
import AccountSettingsPage from './pages/AccountSettingsPage';
import SearchPage from './pages/SearchPage';
import BackupsPage from './pages/BackupsPage';
import VaultPage from './pages/VaultPage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  return (
    <BrowserRouter basename="/archivist">
      <SettingsProvider>
      <Routes>
        {/* Login route - outside main layout */}
        <Route path="/login" element={<LoginPage />} />

        {/* Main app routes with sidebar */}
        <Route element={<ArchieAppShell />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/files" element={<FileVaultPage />} />
          <Route path="/memories" element={<MemoriesPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/backups" element={<BackupsPage />} />
          <Route path="/system" element={<SystemPage />} />
          <Route path="/security" element={<SecurityPage />} />
          <Route path="/vault" element={<VaultPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/account" element={<AccountSettingsPage />} />
        </Route>
      </Routes>
      </SettingsProvider>
    </BrowserRouter>
  );
}
