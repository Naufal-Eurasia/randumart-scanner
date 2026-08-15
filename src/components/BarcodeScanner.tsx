import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Flashlight, FlashlightOff, Keyboard, Loader2, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface Props {
  onDetected: (code: string) => void;
  paused: boolean;
}

type BarcodeFormat = string;

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: BarcodeFormat[] }) => {
      detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
    };
  }
}

export default function BarcodeScanner({ onDetected, paused }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<InstanceType<NonNullable<Window['BarcodeDetector']>> | null>(null);
  const lastCodeRef = useRef<{ code: string; t: number } | null>(null);
  const pausedRef = useRef(paused);
  const onDetectedRef = useRef(onDetected);

  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [manualValue, setManualValue] = useState('');

  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { onDetectedRef.current = onDetected; }, [onDetected]);

  const stop = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
    setTorchOn(false);
  }, []);

  const detectLoop = useCallback(() => {
    const video = videoRef.current;
    const detector = detectorRef.current;
    if (!video || !detector || pausedRef.current) {
      rafRef.current = requestAnimationFrame(detectLoop);
      return;
    }
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      detector
        .detect(video)
        .then((codes) => {
          if (codes.length > 0 && codes[0].rawValue) {
            const code = codes[0].rawValue.trim();
            const now = Date.now();
            // debounce same code within 2.5s
            if (!lastCodeRef.current || lastCodeRef.current.code !== code || now - lastCodeRef.current.t > 2500) {
              lastCodeRef.current = { code, t: now };
              onDetectedRef.current(code);
            }
          }
        })
        .catch(() => {
          // detect can throw transiently; keep looping
        });
    }
    rafRef.current = requestAnimationFrame(detectLoop);
  }, []);

  const start = useCallback(async () => {
    setStarting(true);
    setError(null);
    try {
      const constraints: MediaStreamConstraints = {
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          // @ts-expect-error advanced constraints not in TS lib
          advanced: [{ focusMode: 'continuous' }],
        },
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }

      // torch support
      const [track] = stream.getVideoTracks();
      const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
      if (caps.torch) setTorchSupported(true);

      // barcode detector
      if (window.BarcodeDetector) {
        try {
          detectorRef.current = new window.BarcodeDetector({
            formats: [
              'qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39',
              'code_93', 'codabar', 'itf', 'upc_a', 'upc_e', 'pdf417', 'aztec', 'data_matrix',
            ],
          });
        } catch {
          detectorRef.current = new window.BarcodeDetector();
        }
      } else {
        setError('Browser tidak mendukung BarcodeDetector. Gunakan input manual.');
        setManualMode(true);
      }

      setActive(true);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(detectLoop);
    } catch (err) {
      setError((err as Error).message || 'Tidak bisa mengakses kamera');
    } finally {
      setStarting(false);
    }
  }, [detectLoop]);

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as MediaTrackConstraintSet] } as MediaTrackConstraints);
      setTorchOn((p) => !p);
    } catch {
      // ignore unsupported
    }
  }, [torchOn]);

  // auto-start on mount
  useEffect(() => {
    void start();
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submitManual(e: React.FormEvent) {
    e.preventDefault();
    const v = manualValue.trim();
    if (!v) return;
    onDetectedRef.current(v);
    setManualValue('');
  }

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* video */}
      <video
        ref={videoRef}
        playsInline
        muted
        className={cn('absolute inset-0 h-full w-full object-cover', active ? 'opacity-100' : 'opacity-0')}
      />

      {/* scanning frame overlay */}
      {active && !paused && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="relative w-[80%] max-w-md aspect-[3/2]">
            <div className="absolute inset-0 border-2 border-emerald-400/80 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
            <div className="absolute left-0 right-0 top-1/2 h-0.5 bg-emerald-400 animate-pulse" />
            <ScanLine className="absolute -top-3 -left-3 h-6 w-6 text-emerald-400" />
            <ScanLine className="absolute -top-3 -right-3 h-6 w-6 text-emerald-400 rotate-90" />
            <ScanLine className="absolute -bottom-3 -left-3 h-6 w-6 text-emerald-400 -rotate-90" />
            <ScanLine className="absolute -bottom-3 -right-3 h-6 w-6 text-emerald-400 rotate-180" />
          </div>
        </div>
      )}

      {/* paused overlay */}
      {paused && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 backdrop-blur-sm">
          <div className="text-center text-white">
            <CameraOff className="h-12 w-12 mx-auto mb-3 opacity-70" />
            <p className="text-sm opacity-80">Scanner dijeda</p>
          </div>
        </div>
      )}

      {/* starting */}
      {starting && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60">
          <div className="text-white text-center">
            <Loader2 className="h-8 w-8 mx-auto animate-spin mb-2" />
            <p className="text-sm">Menyalakan kamera…</p>
          </div>
        </div>
      )}

      {/* error / no camera */}
      {error && !active && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950 p-6 text-center">
          <div>
            <CameraOff className="h-10 w-10 mx-auto text-slate-500 mb-3" />
            <p className="text-sm text-slate-300 mb-4">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => setManualMode(true)}>
              <Keyboard className="h-4 w-4 mr-2" /> Input Manual
            </Button>
          </div>
        </div>
      )}

      {/* top control bar */}
      <div className="absolute top-0 inset-x-0 p-4 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent">
        <div className="flex items-center gap-2 text-white text-xs font-medium">
          <span className={cn('h-2 w-2 rounded-full', active ? 'bg-emerald-400' : 'bg-slate-500')} />
          {active ? 'Kamera Aktif' : 'Kamera Mati'}
        </div>
        <div className="flex items-center gap-2">
          {torchSupported && (
            <Button size="icon" variant="secondary" onClick={toggleTorch} className="h-9 w-9 rounded-full bg-white/15 backdrop-blur hover:bg-white/25 border-0">
              {torchOn ? <FlashlightOff className="h-4 w-4 text-white" /> : <Flashlight className="h-4 w-4 text-white" />}
            </Button>
          )}
          <Button size="icon" variant="secondary" onClick={() => setManualMode((p) => !p)} className="h-9 w-9 rounded-full bg-white/15 backdrop-blur hover:bg-white/25 border-0">
            <Keyboard className="h-4 w-4 text-white" />
          </Button>
          {active ? (
            <Button size="icon" variant="secondary" onClick={stop} className="h-9 w-9 rounded-full bg-red-500/80 hover:bg-red-500 border-0">
              <CameraOff className="h-4 w-4 text-white" />
            </Button>
          ) : (
            <Button size="icon" variant="secondary" onClick={start} className="h-9 w-9 rounded-full bg-emerald-500/80 hover:bg-emerald-500 border-0">
              <Camera className="h-4 w-4 text-white" />
            </Button>
          )}
        </div>
      </div>

      {/* manual input */}
      {manualMode && (
        <div className="absolute bottom-0 inset-x-0 p-4 bg-slate-900/90 backdrop-blur border-t border-white/10">
          <form onSubmit={submitManual} className="flex gap-2">
            <Input
              value={manualValue}
              onChange={(e) => setManualValue(e.target.value)}
              placeholder="Ketik nomor resi…"
              className="bg-white/10 border-white/20 text-white placeholder:text-white/40"
              autoFocus
            />
            <Button type="submit" size="default">
              <ScanLine className="h-4 w-4 mr-1" /> Proses
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
