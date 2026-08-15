import { useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { History, LayoutDashboard, LogOut, Moon, ScanLine, Sun, Warehouse, User, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { ROLE_LABELS } from '@/lib/types';
import { cn } from '@/lib/utils';

type Tab = 'dashboard' | 'scan' | 'history' | 'admin';

interface Props {
  active: Tab;
  onChange: (t: Tab) => void;
  children: React.ReactNode;
}

const TABS: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'scan', label: 'Scan', icon: ScanLine },
  { id: 'history', label: 'History', icon: History },
  { id: 'admin', label: 'Admin', icon: ShieldCheck },
];

export default function AppShell({ active, onChange, children }: Props) {
  const { profile, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = profile?.role === 'admin';
  const visibleTabs = TABS.filter((t) => t.id !== 'admin' || isAdmin);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* top bar */}
      <header className="sticky top-0 z-40 bg-white/80 dark:bg-slate-900/80 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between px-4 h-14">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <Warehouse className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-bold">Randumart</p>
              <p className="text-[10px] text-muted-foreground -mt-0.5">Scan</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Button size="icon" variant="ghost" onClick={toggle} className="h-9 w-9">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <button
              onClick={() => setMenuOpen((p) => !p)}
              className="flex items-center gap-2 h-9 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <div className="h-7 w-7 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center">
                <User className="h-4 w-4 text-slate-600 dark:text-slate-300" />
              </div>
              <div className="text-left leading-tight hidden sm:block">
                <p className="text-xs font-semibold">{profile?.full_name ?? profile?.email ?? 'User'}</p>
                <p className="text-[10px] text-muted-foreground -mt-0.5">{profile ? ROLE_LABELS[profile.role] : ''}</p>
              </div>
            </button>
          </div>
        </div>

        {/* dropdown */}
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
            <div className="absolute right-3 top-12 z-40 w-56 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-2">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1">
                <p className="text-sm font-semibold">{profile?.full_name ?? profile?.email}</p>
                <p className="text-xs text-muted-foreground">{profile?.email}</p>
                <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400 font-medium">
                  {profile ? ROLE_LABELS[profile.role] : ''}
                </span>
              </div>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <button className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40">
                    <LogOut className="h-4 w-4" /> Keluar
                  </button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Keluar dari aplikasi?</AlertDialogTitle>
                    <AlertDialogDescription>Anda harus login kembali untuk menggunakan scanner.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Batal</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void signOut()} className="bg-red-600 hover:bg-red-700">
                      Keluar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </>
        )}
      </header>

      {/* content */}
      <main className="flex-1 overflow-y-auto pb-20">{children}</main>

      {/* bottom nav */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-md mx-auto grid grid-cols-4">
          {visibleTabs.map((t) => {
            const Icon = t.icon;
            const isActive = active === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onChange(t.id)}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-medium transition-colors',
                  isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400',
                )}
              >
                <span className={cn(
                  'flex h-9 w-9 items-center justify-center rounded-xl transition-all',
                  isActive ? 'bg-blue-100 dark:bg-blue-900/40 scale-105' : '',
                )}>
                  <Icon className="h-5 w-5" />
                </span>
                {t.label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
