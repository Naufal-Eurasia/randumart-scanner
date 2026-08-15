import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ResiScan } from './types';
import { STATUS_LABELS } from './types';
import { formatJam, formatTanggal } from './scan-service';

function petugasName(s: ResiScan): string {
  return s.petugas?.full_name ?? s.petugas?.email ?? '—';
}

const REPORT_TITLE = 'Laporan History Scan Resi — Randumart Scan';

export function exportExcel(rows: ResiScan[], filename = 'history-resi') {
  const data = rows.map((s, i) => ({
    No: i + 1,
    'Nomor Resi': s.nomor_resi,
    'Nama Produk': s.nama_produk ?? '—',
    'Jumlah': s.jumlah_produk ?? 1,
    'Tanggal Scan': formatTanggal(new Date(s.created_at)),
    'Jam Scan': formatJam(new Date(s.created_at)),
    'Nama User': petugasName(s),
    'Status': STATUS_LABELS[s.status] ?? s.status,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [
    { wch: 5 },   // No
    { wch: 22 },  // Nomor Resi
    { wch: 20 },  // Nama Produk
    { wch: 8 },   // Jumlah
    { wch: 18 },  // Tanggal
    { wch: 12 },  // Jam
    { wch: 18 },  // Nama User
    { wch: 16 },  // Status
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'History Resi');
  XLSX.writeFile(wb, `${filename}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportPDF(rows: ResiScan[], filename = 'history-resi') {
  const doc = new jsPDF({ orientation: 'landscape' });

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(REPORT_TITLE, 14, 16);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Tanggal Laporan: ${formatTanggal(new Date())} — ${formatJam(new Date())}`,
    14, 22,
  );
  doc.text(`Total Data: ${rows.length} record`, 14, 27);

  autoTable(doc, {
    startY: 32,
    head: [['No', 'Nomor Resi', 'Nama Produk', 'Jml', 'Tanggal Scan', 'Jam Scan', 'Nama User', 'Status']],
    body: rows.map((s, i) => [
      String(i + 1),
      s.nomor_resi,
      s.nama_produk ?? '—',
      String(s.jumlah_produk ?? 1),
      formatTanggal(new Date(s.created_at)),
      formatJam(new Date(s.created_at)),
      petugasName(s),
      STATUS_LABELS[s.status] ?? s.status,
    ]),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 35 },
      2: { cellWidth: 35 },
      3: { cellWidth: 12 },
      4: { cellWidth: 28 },
      5: { cellWidth: 18 },
      6: { cellWidth: 28 },
      7: { cellWidth: 22 },
    },
  });

  doc.save(`${filename}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
