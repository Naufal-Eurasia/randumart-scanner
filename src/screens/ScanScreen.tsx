import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, Wifi, WifiOff, CloudUpload, Loader2, Keyboard, Camera, CameraOff } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useOnlineStatus } from '@/hooks/use-online-status';
import BarcodeScanner from '@/components/BarcodeScanner';
import { Button } from '@/components/ui/button';
import { playSuccessBeep, playAlarm, vibrate } from '@/lib/feedback';
import {
  processScan,
  logDuplicateAttempt,
  syncQueue,
  queueLength,
  type ScanResult,
} from '@/lib/scan-service';
import { supabase } from '@/lib/supabase';
import { formatJam, formatTanggal } from '@/lib/scan-service';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function ScanScreen() {
  const { profile } = useAuth();
  const online = useOnlineStatus();
  const [paused, setPaused] = useState(false);
  const [success, setSuccess] = useState<ScanResult | null>(null);
  const [successOffline, setSuccessOffline] = useState(false);
  const [duplicate, setDuplicate] = useState<ScanResult | null>(null);
  const [processing, setProcessing] = useState(false);
  const [pending, setPending] = useState(0);
  const [cameraOn, setCameraOn] = useState(true); // default true (menyala)
  const [showManual, setShowManual] = useState(false);
  const [manualResi, setManualResi] = useState('');
  const [manualProduk, setManualProduk] = useState('');
  const [manualJumlah, setManualJumlah] = useState('1');

  const refreshPending = useCallback(() => setPending(queueLength()), []);
  useEffect(() => { refreshPending(); }, [refreshPending]);

  // Realtime: if another device inserts a resi we don't need to act, but we
  // subscribe to keep the "already scanned" check as fresh as possible.
  useEffect(() => {
    const ch = supabase
      .channel('resi_scan_changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'resi_scan' }, () => {})
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, []);

  // Auto-sync when coming back online
  useEffect(() => {
    if (!online || !profile) return;
    let cancelled = false;
    (async () => {
      const report = await syncQueue();
      if (cancelled) return;
      refreshPending();
      if (report.synced.length > 0) {
        toast.success(`${report.synced.length} scan disinkronkan`, {
          description: 'Data offline berhasil dikirim ke server.',
        });
      }
      for (const d of report.duplicates) {
        // surface late duplicates
        setDuplicate({
          type: 'duplicate',
          nomor_resi: d.queued.nomor_resi,
          petugas: 'Perangkat lain',
          tanggal: formatTanggal(new Date(d.existing.created_at)),
          jam: formatJam(new Date(d.existing.created_at)),
          status: d.existing.status,
        });
        playAlarm();
        vibrate(1000);
        setPaused(true);
        break; // show one at a time
      }
    })();
    return () => { cancelled = true; };
  }, [online, profile, refreshPending]);

  const handleDetected = useCallback(async (code: string) => {
    if (processing || paused || !profile) return;
    setProcessing(true);
    try {
      const { result, offline } = await processScan(code, profile.id, online);
      if (offline) {
        refreshPending();
        playSuccessBeep();
        vibrate(80);
        setSuccessOffline(true);
        setSuccess(result);
        return;
      }
      if (result.type === 'success') {
        playSuccessBeep();
        vibrate(80);
        setSuccessOffline(false);
        setSuccess(result);
      } else {
        // duplicate
        playAlarm();
        vibrate(1000);
        setPaused(true);
        setDuplicate(result);
        void logDuplicateAttempt(code, profile.id, result.originalScan?.id);
      }
    } catch (err) {
      toast.error('Gagal memproses scan', { description: (err as Error).message });
    } finally {
      setProcessing(false);
    }
  }, [processing, paused, profile, online, refreshPending]);

  const submitManual = useCallback(async () => {
    if (!manualResi.trim() || !profile) return;
    setProcessing(true);
    try {
      const { result, offline } = await processScan(
        manualResi.trim(),
        profile.id,
        online,
        manualProduk.trim() || undefined,
        parseInt(manualJumlah) || 1,
      );
      if (offline) {
        refreshPending();
        playSuccessBeep();
        vibrate(80);
        setSuccessOffline(true);
        setSuccess(result);
      } else if (result.type === 'success') {
        playSuccessBeep();
        vibrate(80);
        setSuccessOffline(false);
        setSuccess(result);
      } else {
        playAlarm();
        vibrate(1000);
        setPaused(true);
        setDuplicate(result);
        void logDuplicateAttempt(manualResi.trim(), profile.id, result.originalScan?.id);
      }
      setManualResi('');
      setManualProduk('');
      setManualJumlah('1');
      setShowManual(false);
    } catch (err) {
      toast.error('Gagal memproses scan', { description: (err as Error).message });
    } finally {
      setProcessing(false);
    }
  }, [manualResi, manualProduk, manualJumlah, profile, online, processing, paused, refreshPending]);

  const dismissSuccess = useCallback(() => { setSuccess(null); setSuccessOffline(false); }, []);
  const dismissDuplicate = useCallback(() => {
    setDuplicate(null);
    setPaused(false);
  }, []);

  return (
    <div className="fixed inset-0 bg-black flex flex-col">
      {/* status bar */}
      <div className="absolute top-14 inset-x-0 z-10 flex justify-center pointer-events-none">
        <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${online ? 'bg-emerald-500/90 text-white' : 'bg-amber-500/90 text-white'} pointer-events-auto`}>
          {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
          {online ? 'Online' : 'Offline'}
          {pending > 0 && <span className="ml-1">· {pending} menunggu</span>}
        </div>
      </div>

      {/* Barcode Scanner (Hanya dirender jika kamera ON) */}
      {cameraOn ? (
        <BarcodeScanner onDetected={handleDetected} paused={paused || processing || showManual} />
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-3 p-4">
          <CameraOff className="h-16 w-16 opacity-40" />
          <p className="text-sm">Kamera dimatikan</p>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setCameraOn(true)}
            className="border-white/20 text-white hover:bg-white/10"
          >
            <Camera className="h-4 w-4 mr-2" /> Nyalakan Kamera
          </Button>
        </div>
      )}

      {/* Action Buttons Header (Kamera On/Off & Input Manual) */}
      <div className="absolute top-24 right-3 z-10 flex items-center gap-2">
        {/* Tombol Toggle Kamera On/Off */}
        <button
          type="button"
          onClick={() => setCameraOn((v) => !v)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium backdrop-blur transition ${
            cameraOn 
              ? 'bg-red-500/80 text-white hover:bg-red-600/80' 
              : 'bg-emerald-500/80 text-white hover:bg-emerald-600/80'
          }`}
        >
          {cameraOn ? (
            <>
              <CameraOff className="h-3.5 w-3.5" /> Matikan Kamera
            </>
          ) : (
            <>
              <Camera className="h-3.5 w-3.5" /> Nyalakan Kamera
            </>
          )}
        </button>

        {/* Tombol Input Manual */}
        <button
          type="button"
          onClick={() => setShowManual((v) => !v)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 backdrop-blur text-white text-xs font-medium hover:bg-white/25 transition"
        >
          <Keyboard className="h-3.5 w-3.5" /> Input Manual
        </button>
      </div>

      {/* Manual entry panel */}
      {showManual && (
        <div className="absolute inset-0 z-15 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 shadow-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Input Manual Resi</h2>
            <div className="space-y-2">
              <Label htmlFor="manual-resi">Nomor Resi</Label>
              <Input id="manual-resi" value={manualResi} onChange={(e) => setManualResi(e.target.value)} placeholder="SPX123456789012" className="font-mono" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-produk">Nama Produk (opsional)</Label>
              <Input id="manual-produk" value={manualProduk} onChange={(e) => setManualProduk(e.target.value)} placeholder="Kaos Polos Hitam" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-jumlah">Jumlah Produk</Label>
              <Input id="manual-jumlah" type="number" min="1" value={manualJumlah} onChange={(e) => setManualJumlah(e.target.value)} />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setShowManual(false)}>Batal</Button>
              <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700" onClick={submitManual} disabled={!manualResi.trim() || processing}>
                {processing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
                Proses
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* processing indicator */}
      {processing && (
        <div className="absolute bottom-24 inset-x-0 flex justify-center pointer-events-none">
          <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/15 backdrop-blur text-white text-sm">
            <Loader2 className="h-4 w-4 animate-spin" /> Memproses…
          </div>
        </div>
      )}

      {/* SUCCESS popup */}
      {success && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-emerald-500 px-6 py-8 text-center text-white">
              <CheckCircle2 className="h-16 w-16 mx-auto mb-3 drop-shadow" />
              <h2 className="text-xl font-bold">RESI BERHASIL DIPROSES</h2>
              <p className="text-emerald-100 text-sm mt-1">Siap dikirim ke ekspedisi</p>
            </div>
            <div className="p-6 space-y-3 text-sm">
              <Row label="Nomor Resi" value={success.nomor_resi} mono />
              <Row label="Status" value="Siap Dikirim" />
              <Row label="Petugas" value={profile?.full_name ?? profile?.email ?? '—'} />
              <Row label="Jam" value={success.jam ?? formatJam(new Date())} />
              {successOffline && <p className="text-xs text-amber-600 dark:text-amber-400 pt-1">Tersimpan offline. Akan disinkronkan saat online.</p>}
            </div>
            <div className="p-4 pt-0">
              <Button onClick={dismissSuccess} className="w-full bg-emerald-600 hover:bg-emerald-700">
                <CheckCircle2 className="h-4 w-4 mr-2" /> Lanjut Scan
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* DUPLICATE fullscreen warning */}
      {duplicate && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-red-600 p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm text-center text-white">
            <AlertTriangle className="h-28 w-28 mx-auto mb-4 animate-pulse drop-shadow-lg" />
            <h2 className="text-3xl font-black tracking-tight mb-1">WARNING</h2>
            <p className="text-lg font-bold mb-6">RESI SUDAH PERNAH DIPROSES</p>
            <div className="rounded-xl bg-white/15 backdrop-blur p-4 space-y-2 text-left text-sm mb-6">
              <Row label="Nomor Resi" value={duplicate.nomor_resi} mono dark />
              <Row label="Petugas" value={duplicate.petugas ?? '—'} dark />
              <Row label="Tanggal" value={duplicate.tanggal ?? '—'} dark />
              <Row label="Jam" value={duplicate.jam ?? '—'} dark />
            </div>
            <p className="text-sm text-red-100 mb-6">Paket ini sudah masuk daftar pengiriman.</p>
            <Button onClick={dismissDuplicate} size="lg" className="w-full bg-white text-red-600 hover:bg-red-50 font-bold text-lg h-12">
              OK
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, mono, dark }: { label: string; value: string; mono?: boolean; dark?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className={dark ? 'text-red-100' : 'text-slate-500 dark:text-slate-400'}>{label}</span>
      <span className={`font-semibold ${mono ? 'font-mono' : ''} ${dark ? 'text-white' : 'text-slate-900 dark:text-white'}`}>{value}</span>
    </div>
  );
}

// re-export icons used in status bar
export { CloudUpload };
