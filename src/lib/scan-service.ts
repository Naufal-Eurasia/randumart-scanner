import { supabase } from './supabase';
import { getDeviceLabel } from './device';
import type { ResiScan, ScanResult } from './types';
export type { ScanResult } from './types';

const QUEUE_KEY = 'randumart_offline_queue';

export interface QueuedScan {
  nomor_resi: string;
  device: string;
  created_by: string;
  queued_at: string;
  nama_produk: string | null;
  jumlah_produk: number;
}

export function getQueue(): QueuedScan[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedScan[]) : [];
  } catch {
    return [];
  }
}

function setQueue(q: QueuedScan[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
}

export function enqueueScan(nomor_resi: string, created_by: string, nama_produk?: string, jumlah_produk?: number): QueuedScan {
  const item: QueuedScan = {
    nomor_resi,
    device: getDeviceLabel(),
    created_by,
    queued_at: new Date().toISOString(),
    nama_produk: nama_produk ?? null,
    jumlah_produk: jumlah_produk ?? 1,
  };
  const q = getQueue();
  q.push(item);
  setQueue(q);
  return item;
}

export function queueLength(): number {
  return getQueue().length;
}

export function clearQueue() {
  setQueue([]);
}

export interface SyncReport {
  synced: QueuedScan[];
  duplicates: { queued: QueuedScan; existing: ResiScan }[];
}

// Attempts to flush the offline queue to Supabase. Returns what happened so
// the caller can surface duplicate notifications to the user.
export async function syncQueue(): Promise<SyncReport> {
  const queue = getQueue();
  if (queue.length === 0) return { synced: [], duplicates: [] };

  const synced: QueuedScan[] = [];
  const duplicates: { queued: QueuedScan; existing: ResiScan }[] = [];
  const remaining: QueuedScan[] = [];

  for (const item of queue) {
    const { data: existing } = await supabase
      .from('resi_scan')
      .select('id, nomor_resi, status, created_by, device, created_at, updated_at')
      .eq('nomor_resi', item.nomor_resi)
      .maybeSingle();

    if (existing) {
      duplicates.push({ queued: item, existing: existing as ResiScan });
      continue; // don't retry; it's a genuine duplicate
    }

    const { error } = await supabase
      .from('resi_scan')
      .insert({
        nomor_resi: item.nomor_resi,
        device: item.device,
        created_by: item.created_by,
        status: 'siap_dikirim',
        nama_produk: item.nama_produk ?? null,
        jumlah_produk: item.jumlah_produk ?? 1,
      });

    if (error) {
      if (error.code === '23505') {
        // raced and lost — treat as duplicate
        const { data: race } = await supabase
          .from('resi_scan')
          .select('id, nomor_resi, status, created_by, device, created_at, updated_at')
          .eq('nomor_resi', item.nomor_resi)
          .maybeSingle();
        duplicates.push({ queued: item, existing: race as ResiScan });
      } else {
        remaining.push(item); // network/server error, keep for later
      }
    } else {
      synced.push(item);
    }
  }

  setQueue(remaining);
  return { synced, duplicates };
}

export interface ProcessScanOutcome {
  result: ScanResult;
  offline: boolean;
}

// Central scan-processing routine. Used by both the live scanner and manual entry.
export async function processScan(
  nomor_resi: string,
  userId: string,
  online: boolean,
  nama_produk?: string,
  jumlah_produk?: number,
): Promise<ProcessScanOutcome> {
  const clean = nomor_resi.trim();
  if (!clean) throw new Error('Nomor resi kosong');

  // Offline path — queue locally
  if (!online) {
    enqueueScan(clean, userId, nama_produk, jumlah_produk);
    return {
      offline: true,
      result: {
        type: 'success',
        nomor_resi: clean,
        status: 'siap_dikirim',
        jam: formatJam(new Date()),
        tanggal: formatTanggal(new Date()),
      },
    };
  }

  // Online path — check first, then insert
  const { data: existing } = await supabase
    .from('resi_scan')
    .select('id, nomor_resi, status, created_by, device, created_at, updated_at')
    .eq('nomor_resi', clean)
    .maybeSingle();

  if (existing) {
    const orig = existing as ResiScan;
    const { data: prof } = await supabase
      .from('profiles')
      .select('id, email, full_name, role, created_at')
      .eq('id', orig.created_by ?? '')
      .maybeSingle();
    return {
      offline: false,
      result: {
        type: 'duplicate',
        nomor_resi: clean,
        originalScan: orig,
        petugas: prof?.full_name ?? prof?.email ?? 'Tidak diketahui',
        tanggal: formatTanggal(new Date(orig.created_at)),
        jam: formatJam(new Date(orig.created_at)),
        status: orig.status,
      },
    };
  }

  const { error } = await supabase.from('resi_scan').insert({
    nomor_resi: clean,
    device: getDeviceLabel(),
    created_by: userId,
    status: 'siap_dikirim',
    nama_produk: nama_produk ?? null,
    jumlah_produk: jumlah_produk ?? 1,
  });

  if (error) {
    if (error.code === '23505') {
      // lost the race — fetch the winner
      const { data: race } = await supabase
        .from('resi_scan')
        .select('id, nomor_resi, status, created_by, device, created_at, updated_at')
        .eq('nomor_resi', clean)
        .maybeSingle();
      const orig = race as ResiScan;
      const { data: prof } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, created_at')
        .eq('id', orig.created_by ?? '')
        .maybeSingle();
      return {
        offline: false,
        result: {
          type: 'duplicate',
          nomor_resi: clean,
          originalScan: orig,
          petugas: prof?.full_name ?? prof?.email ?? 'Tidak diketahui',
          tanggal: formatTanggal(new Date(orig.created_at)),
          jam: formatJam(new Date(orig.created_at)),
          status: orig.status,
        },
      };
    }
    throw error;
  }

  // log the duplicate attempt if this was a known-duplicate re-scan handled by race
  return {
    offline: false,
    result: {
      type: 'success',
      nomor_resi: clean,
      status: 'siap_dikirim',
      jam: formatJam(new Date()),
      tanggal: formatTanggal(new Date()),
    },
  };
}

// Records a duplicate attempt into duplicate_scan (best-effort, non-blocking).
export async function logDuplicateAttempt(nomor_resi: string, userId: string, originalId?: string) {
  try {
    await supabase.from('duplicate_scan').insert({
      nomor_resi,
      scanned_by: userId,
      device: getDeviceLabel(),
      original_scan_id: originalId ?? null,
    });
  } catch {
    // best-effort
  }
}

export function formatJam(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} WIB`;
}

export function formatTanggal(d: Date): string {
  const bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  return `${d.getDate()} ${bulan[d.getMonth()]} ${d.getFullYear()}`;
}
