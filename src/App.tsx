import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import { ThemeProvider } from '@/hooks/use-theme';
import { Toaster } from '@/components/ui/sonner';
import { Loader2 } from 'lucide-react';
import LoginScreen from '@/screens/LoginScreen';
import AppShell from '@/components/AppShell';
import DashboardScreen from '@/screens/DashboardScreen';
import ScanScreen from '@/screens/ScanScreen';
import HistoryScreen from '@/screens/HistoryScreen';
import AdminScreen from '@/screens/AdminScreen';

type Tab = 'dashboard' | 'scan' | 'history' | 'admin';

function ProtectedApp() {
  const { session, profile, loading } = useAuth();
  const [tab, setTab] = useState<Tab>('scan');

  useEffect(() => {
    if (profile?.role === 'admin') {
      setTab('admin');
    } else if (profile) {
      setTab('scan');
    }
  }, [profile]);

  // 1. Tampilkan loader saat masih mengunduh/mengecek sesi
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  // 2. Redirect ke Login jika tidak ada session sama sekali
  if (!session) {
    return (
      <Routes>
        <Route path="/login" element={<LoginScreen />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  // 3. Tampilkan status penyiapan jika session ada tetapi data profile belum siap
  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <p className="text-sm text-muted-foreground animate-pulse">
            Menyiapkan profil Anda...
          </p>
        </div>
      </div>
    );
  }

  // 4. Render UI aplikasi utama (profile dijamin bernilai valid)
  return (
    <AppShell active={tab} onChange={setTab}>
      {tab === 'dashboard' && <DashboardScreen />}
      {tab === 'scan' && <ScanScreen />}
      {tab === 'history' && <HistoryScreen />}
      {tab === 'admin' && (
        profile.role === 'admin' ? (
          <AdminScreen />
        ) : (
          <DashboardScreen /> // Fallback ke Dashboard jika user biasa memaksa akses tab admin
        )
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <ProtectedApp />
          <Toaster richColors position="top-center" />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}