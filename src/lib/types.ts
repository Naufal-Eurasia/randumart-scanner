export type Role = 'admin' | 'gudang' | 'packing' | 'scan';

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  gudang: 'Gudang',
  packing: 'Packing',
  scan: 'Scan',
};

export type ResiStatus = 'siap_dikirim' | 'diserahkan' | 'dibatalkan' | 'retur';

export const STATUS_LABELS: Record<ResiStatus, string> = {
  siap_dikirim: 'Siap Dikirim',
  diserahkan: 'Diserahkan ke Ekspedisi',
  dibatalkan: 'Dibatalkan',
  retur: 'Retur',
};

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  role: Role;
  created_at: string;
}

export interface ResiScan {
  id: string;
  nomor_resi: string;
  status: ResiStatus;
  created_by: string | null;
  device: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  nama_produk: string | null;
  jumlah_produk: number;
  // joined
  petugas?: Profile | null;
}

export interface DuplicateScan {
  id: string;
  nomor_resi: string;
  scanned_by: string | null;
  device: string | null;
  created_at: string;
  original_scan_id: string | null;
  // joined
  petugas?: Profile | null;
  original?: ResiScan | null;
}

export interface ScanResult {
  type: 'success' | 'duplicate';
  nomor_resi: string;
  petugas?: string;
  device?: string;
  jam?: string;
  tanggal?: string;
  status?: ResiStatus;
  originalScan?: ResiScan;
}
