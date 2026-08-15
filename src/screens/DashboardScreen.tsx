import { useCallback, useEffect, useState } from 'react';
import { PackageCheck, Copy, Truck, CalendarCheck, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';


interface Stats {
  totalHariIni: number;
  siapKirim: number;
  duplicateHariIni: number;
  pengirimanHariIni: number;
}

const ZERO: Stats = { totalHariIni: 0, siapKirim: 0, duplicateHariIni: 0, pengirimanHariIni: 0 };

function startOfToday(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

export default function DashboardScreen() {
  const [stats, setStats] = useState<Stats>(ZERO);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (isInitial = false) => {
  // Hanya set loading true jika ini panggilan pertama kali
  if (isInitial) setLoading(true);
  const today = startOfToday();
  try {
    const [totalRes, siapRes, dupRes, kirimRes] = await Promise.all([
      supabase.from('resi_scan').select('id', { count: 'exact', head: true }).gte('created_at', today),
      supabase.from('resi_scan').select('id', { count: 'exact', head: true }).eq('status', 'siap_dikirim').gte('created_at', today),
      supabase.from('duplicate_scan').select('id', { count: 'exact', head: true }).gte('created_at', today),
      supabase.from('resi_scan').select('id', { count: 'exact', head: true }).eq('status', 'diserahkan').gte('updated_at', today),
    ]);
    setStats({
      totalHariIni: totalRes.count ?? 0,
      siapKirim: siapRes.count ?? 0,
      duplicateHariIni: dupRes.count ?? 0,
      pengirimanHariIni: kirimRes.count ?? 0,
    });
  } catch (err) {
    console.error('Error loading dashboard stats:', err);
  } finally {
    setLoading(false);
  }
}, []);

useEffect(() => {
  void load(true); // Panggilan pertama kali
  const ch = supabase
    .channel('dashboard_changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'resi_scan' }, () => void load(false))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'duplicate_scan' }, () => void load(false))
    .subscribe();
  return () => { void supabase.removeChannel(ch); };
}, [load]);

  const cards = [
    { label: 'Total Resi Hari Ini', value: stats.totalHariIni, icon: CalendarCheck, color: 'blue' },
    { label: 'Paket Siap Kirim', value: stats.siapKirim, icon: PackageCheck, color: 'emerald' },
    { label: 'Duplicate Scan', value: stats.duplicateHariIni, icon: Copy, color: 'red' },
    { label: 'Pengiriman Hari Ini', value: stats.pengirimanHariIni, icon: Truck, color: 'amber' },
  ] as const;

  return (
    <div className="p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Ringkasan operasional gudang hari ini</p>
      </div>

      {loading && stats.totalHariIni === 0 ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {cards.map((c) => (
            <Card key={c.label} className="relative overflow-hidden rounded-2xl p-4 border-0 shadow-md">
              <div className={cn('absolute inset-0 opacity-10', bgFor(c.color))} />
              <div className="relative">
                <div className={cn('h-10 w-10 rounded-xl flex items-center justify-center mb-3', solidFor(c.color))}>
                  <c.icon className="h-5 w-5 text-white" />
                </div>
                <p className="text-3xl font-bold tabular-nums">{c.value}</p>
                <p className="text-xs text-muted-foreground mt-1 leading-tight">{c.label}</p>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card className="rounded-2xl p-4">
        <h2 className="text-sm font-semibold mb-2">Tentang Aplikasi</h2>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Aplikasi scan resi Randumart memastikan setiap paket hanya dipindai satu kali sebelum diserahkan ke jasa ekspedisi.
          Sistem mendeteksi duplikasi secara real-time dan menyimpan riwayat lengkap setiap pemindaian beserta petugas dan waktu.
        </p>
      </Card>
    </div>
  );
}

function bgFor(color: string) {
  return {
    blue: 'bg-blue-500',
    emerald: 'bg-emerald-500',
    red: 'bg-red-500',
    amber: 'bg-amber-500',
  }[color] ?? 'bg-slate-500';
}
function solidFor(color: string) {
  return {
    blue: 'bg-blue-600',
    emerald: 'bg-emerald-600',
    red: 'bg-red-600',
    amber: 'bg-amber-600',
  }[color] ?? 'bg-slate-600';
}
