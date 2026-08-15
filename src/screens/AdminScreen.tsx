import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Search, Trash2, RotateCcw, Loader2, Filter, ShieldCheck,
  FileSpreadsheet, FileText, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Profile, ResiScan, ResiStatus } from '@/lib/types';
import { STATUS_LABELS } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { exportExcel, exportPDF } from '@/lib/export';
import { formatJam, formatTanggal } from '@/lib/scan-service';
import { cn } from '@/lib/utils';

type JoinedRow = ResiScan & { petugas: Profile | null };

const PAGE_SIZE = 10;

export default function AdminScreen() {
  const [rows, setRows] = useState<JoinedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ResiStatus | 'all'>('all');
  const [viewMode, setViewMode] = useState<'active' | 'deleted'>('active');
  const [page, setPage] = useState(1);
  const [sortAsc, setSortAsc] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('resi_scan')
        .select('id, nomor_resi, status, created_by, device, created_at, updated_at, deleted_at, nama_produk, jumlah_produk, petugas:profiles!resi_scan_created_by_fkey(id, email, full_name, role, created_at)')
        .order('created_at', { ascending: false })
        .limit(2000);
      if (error) throw error;
      setRows((data ?? []) as unknown as JoinedRow[]);
    } catch (err) {
      toast.error('Gagal memuat data', { description: (err as Error).message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const ch = supabase
      .channel('admin_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'resi_scan' }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const result = rows.filter((r) => {
      if (viewMode === 'active' && r.deleted_at !== null) return false;
      if (viewMode === 'deleted' && r.deleted_at === null) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      const name = r.petugas?.full_name ?? r.petugas?.email ?? '';
      return (
        r.nomor_resi.toLowerCase().includes(q) ||
        name.toLowerCase().includes(q) ||
        (r.nama_produk ?? '').toLowerCase().includes(q) ||
        formatTanggal(new Date(r.created_at)).toLowerCase().includes(q)
      );
    });
    result.sort((a, b) => {
      const cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return sortAsc ? cmp : -cmp;
    });
    return result;
  }, [rows, search, statusFilter, viewMode, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [search, statusFilter, viewMode]);

  async function handleDelete(id: string) {
    const { error } = await supabase.rpc('soft_delete_resi', { scan_id: id });
    if (error) {
      toast.error('Gagal menghapus', { description: error.message });
    } else {
      toast.success('Data dihapus (soft delete)', { description: 'Data disembunyikan dari user, admin dapat mengembalikan.' });
      void load();
    }
  }

  async function handleRestore(id: string) {
    const { error } = await supabase.rpc('restore_resi', { scan_id: id });
    if (error) {
      toast.error('Gagal mengembalikan', { description: error.message });
    } else {
      toast.success('Data dikembalikan', { description: 'Data kembali terlihat oleh user.' });
      void load();
    }
  }

  return (
    <div className="p-4 space-y-4 pb-24">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-6 w-6 text-blue-600" />
        <div>
          <h1 className="text-xl font-bold tracking-tight">Admin Panel</h1>
          <p className="text-sm text-muted-foreground">Kelola & hapus data scan</p>
        </div>
      </div>

      {/* View mode toggle */}
      <div className="flex gap-2">
        <Button
          variant={viewMode === 'active' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setViewMode('active')}
        >
          Data Aktif
        </Button>
        <Button
          variant={viewMode === 'deleted' ? 'destructive' : 'outline'}
          size="sm"
          onClick={() => setViewMode('deleted')}
        >
          <Trash2 className="h-4 w-4 mr-1" /> Terhapus
        </Button>
      </div>

      {/* Search & filter */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor resi, produk, petugas…"
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as ResiStatus | 'all')}>
          <SelectTrigger className="w-full sm:w-48">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Status</SelectItem>
            {(Object.keys(STATUS_LABELS) as ResiStatus[]).map((s) => (
              <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={() => setSortAsc((v) => !v)}>
          {sortAsc ? 'Terlama' : 'Terbaru'}
        </Button>
      </div>

      {/* Export */}
      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="flex-1" onClick={() => exportExcel(filtered)}>
          <FileSpreadsheet className="h-4 w-4 mr-2 text-emerald-600" /> Excel
        </Button>
        <Button variant="outline" size="sm" className="flex-1" onClick={() => exportPDF(filtered)}>
          <FileText className="h-4 w-4 mr-2 text-red-600" /> PDF
        </Button>
      </div>

      {/* Table */}
      <Card className="rounded-2xl overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : pageRows.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            {viewMode === 'deleted' ? 'Tidak ada data terhapus' : 'Tidak ada data'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">No</TableHead>
                  <TableHead>Nomor Resi</TableHead>
                  <TableHead>Nama Produk</TableHead>
                  <TableHead>Jml</TableHead>
                  <TableHead>Petugas</TableHead>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Jam</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((r, i) => (
                  <TableRow key={r.id} className={cn(r.deleted_at && 'opacity-50 bg-red-50 dark:bg-red-950/20')}>
                    <TableCell className="text-muted-foreground">
                      {(currentPage - 1) * PAGE_SIZE + i + 1}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{r.nomor_resi}</TableCell>
                    <TableCell className="text-xs">{r.nama_produk ?? '—'}</TableCell>
                    <TableCell className="text-xs">{r.jumlah_produk ?? 1}</TableCell>
                    <TableCell className="text-xs">{r.petugas?.full_name ?? r.petugas?.email ?? '—'}</TableCell>
                    <TableCell className="text-xs">{formatTanggal(new Date(r.created_at))}</TableCell>
                    <TableCell className="text-xs">{formatJam(new Date(r.created_at))}</TableCell>
                    <TableCell><StatusBadge status={r.status} /></TableCell>
                    <TableCell>
                      {r.deleted_at ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => handleRestore(r.id)}
                        >
                          <RotateCcw className="h-3 w-3 mr-1" /> Kembalikan
                        </Button>
                      ) : (
                        <Button
                          variant="destructive"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => handleDelete(r.id)}
                        >
                          <Trash2 className="h-3 w-3 mr-1" /> Hapus
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {/* Pagination */}
      {filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Hal. {currentPage} / {totalPages} — {filtered.length} data
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: ResiStatus }) {
  const map: Record<ResiStatus, { label: string; cls: string }> = {
    siap_dikirim: { label: 'Siap Dikirim', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400' },
    diserahkan: { label: 'Diserahkan', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400' },
    dibatalkan: { label: 'Dibatalkan', cls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400' },
    retur: { label: 'Retur', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400' },
  };
  const s = map[status];
  return (
    <Badge variant="outline" className={cn('text-xs border-0', s.cls)}>
      {s.label}
    </Badge>
  );
}
