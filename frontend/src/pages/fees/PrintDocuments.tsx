import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Download, ExternalLink, FileSpreadsheet, Printer } from 'lucide-react';
import { Button, Dropdown, Modal, Select } from '../../components/ui';
import { useT } from '../../i18n';
import {
  blobErrorMessage,
  fetchBulkPdf,
  fetchInvoiceExport,
  fetchInvoicePdf,
  fetchReceiptPdf,
  saveBlob,
} from '../settings/print/printTemplates.api';
import type { InvoiceExportFilters } from '../settings/print/printDesign.logic';
import type { InvoiceDetail, Payment } from './types';

// =============================================================================
// P3: every invoice / receipt print goes through the server PDF, drawn in the
// school's default print design (Settings → Print designs) with Bangla fonts.
// Props are unchanged from the old HTML print views, so InvoiceList,
// MyInvoices and the collect-fee counter use the school design automatically.
// =============================================================================

interface PdfViewerProps {
  title: string;
  filename: string;
  /** Changes to this key reload the PDF. */
  loadKey: string;
  load: () => Promise<Blob>;
  onClose: () => void;
}

/** Shows a server PDF with Print / Download / Open buttons. */
export const PdfViewerModal: React.FC<PdfViewerProps> = ({ title, filename, loadKey, load, onClose }) => {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [file, setFile] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    setUrl(null);
    setError(null);
    loadRef.current()
      .then((b) => {
        if (!alive) return;
        const pdf = b.type === 'application/pdf' ? b : new Blob([b], { type: 'application/pdf' });
        objectUrl = URL.createObjectURL(pdf);
        setFile(pdf);
        setUrl(objectUrl);
      })
      .catch(async (e) => alive && setError(await blobErrorMessage(e, t('Could not load the document'))));
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [loadKey, t]);

  const print = () => {
    try {
      frame.current?.contentWindow?.focus();
      frame.current?.contentWindow?.print();
    } catch {
      if (url) window.open(url, '_blank', 'noopener');
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="2xl"
      title={title}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" size="sm" leftIcon={<ExternalLink className="w-4 h-4" />} disabled={!url} onClick={() => url && window.open(url, '_blank', 'noopener')}>
            {t('Open')}
          </Button>
          <Button variant="secondary" size="sm" leftIcon={<Download className="w-4 h-4" />} disabled={!file} onClick={() => file && saveBlob(file, filename)}>
            {t('Download PDF')}
          </Button>
          <Button size="sm" leftIcon={<Printer className="w-4 h-4" />} disabled={!url} onClick={print}>
            {t('Print')}
          </Button>
        </div>
      }
    >
      {error ? (
        <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">{error}</p>
      ) : !url ? (
        <div className="h-[60vh] flex items-center justify-center text-sm text-slate-500" role="status">{t('Preparing the document…')}</div>
      ) : (
        <>
          <iframe ref={frame} src={url} title={title} className="w-full h-[65vh] rounded-md border border-slate-200 dark:border-white/10 bg-white" />
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t('If the preview stays blank on your phone, use Open or Download PDF.')}</p>
        </>
      )}
    </Modal>
  );
};

/** Full invoice in the school's invoice design. */
export const PrintInvoiceModal: React.FC<{ invoice: Pick<InvoiceDetail, 'id' | 'invoiceNo'> | null; onClose: () => void }> = ({ invoice, onClose }) => {
  const t = useT();
  if (!invoice) return null;
  return (
    <PdfViewerModal
      title={`${t('Invoice')} ${invoice.invoiceNo}`}
      filename={`invoice-${invoice.invoiceNo}.pdf`}
      loadKey={invoice.id}
      load={() => fetchInvoicePdf(invoice.id)}
      onClose={onClose}
    />
  );
};

/** Money receipt for one payment, in the school's receipt design. */
export const PrintReceiptModal: React.FC<{ invoice: InvoiceDetail | null; payment: Payment | null; onClose: () => void }> = ({ invoice, payment, onClose }) => {
  const t = useT();
  if (!payment) return null;
  const no = payment.receiptNo ?? invoice?.invoiceNo ?? payment.id;
  return (
    <PdfViewerModal
      title={`${t('Money receipt')} ${no}`}
      filename={`receipt-${no}.pdf`}
      loadKey={payment.id}
      load={() => fetchReceiptPdf(payment.id)}
      onClose={onClose}
    />
  );
};

// ── Bulk print + export (staff invoice list) ─────────────────────────────

/** "Print selected" / "Print all matching" with a 1 or 2 per page choice. */
export const BulkPrintModal: React.FC<{ selectedIds: string[]; filters: InvoiceExportFilters; onClose: () => void }> = ({ selectedIds, filters, onClose }) => {
  const t = useT();
  const [perPage, setPerPage] = useState<1 | 2>(1);
  const [started, setStarted] = useState(false);
  if (started) {
    return (
      <PdfViewerModal
        title={t('Print invoices')}
        filename={`invoices-${new Date().toISOString().slice(0, 10)}.pdf`}
        loadKey={`${selectedIds.join(',')}|${perPage}|${JSON.stringify(filters)}`}
        load={() => fetchBulkPdf(selectedIds, filters, perPage)}
        onClose={onClose}
      />
    );
  }
  return (
    <Modal
      isOpen
      onClose={onClose}
      size="md"
      title={t('Print invoices')}
      description={
        selectedIds.length
          ? t('{n} selected invoices in one PDF.', { n: selectedIds.length })
          : t('Every invoice matching the current filters, in one PDF (up to 500).')
      }
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button size="sm" leftIcon={<Printer className="w-4 h-4" />} onClick={() => setStarted(true)}>{t('Make PDF')}</Button>
        </div>
      }
    >
      <Select
        label={t('Layout')}
        value={String(perPage)}
        onChange={(e) => setPerPage(e.target.value === '2' ? 2 : 1)}
        options={[
          { value: '1', label: t('One invoice per page (uses the print design paper size)') },
          { value: '2', label: t('Two invoices per A4 page') },
        ]}
      />
    </Modal>
  );
};

/** Toolbar control for the staff invoice list: Excel / CSV export and bulk print. */
export const InvoicePrintToolbar: React.FC<{ filters: InvoiceExportFilters; selectedIds?: string[] }> = ({ filters, selectedIds = [] }) => {
  const t = useT();
  const [printing, setPrinting] = useState(false);
  const exportAs = async (format: 'xlsx' | 'csv') => {
    const id = toast.loading(t('Preparing the export…'));
    try {
      const file = await fetchInvoiceExport(format, filters);
      saveBlob(file, `invoices-${new Date().toISOString().slice(0, 10)}.${format}`);
      toast.success(t('Export ready'), { id });
    } catch (e) {
      toast.error(await blobErrorMessage(e, t('Could not export the invoices')), { id });
    }
  };
  return (
    <>
      <Button variant="secondary" size="sm" leftIcon={<Printer className="w-4 h-4" />} onClick={() => setPrinting(true)}>
        {selectedIds.length ? t('Print selected ({n})', { n: selectedIds.length }) : t('Print all')}
      </Button>
      <Dropdown
        align="right"
        trigger={(p) => (
          <Button {...p} type="button" variant="secondary" size="sm" leftIcon={<FileSpreadsheet className="w-4 h-4" />}>
            {t('Export')}
          </Button>
        )}
        sections={[
          {
            items: [
              { id: 'xlsx', label: t('Excel (.xlsx)'), onSelect: () => exportAs('xlsx') },
              { id: 'csv', label: t('CSV'), onSelect: () => exportAs('csv') },
            ],
          },
        ]}
      />
      {printing && <BulkPrintModal selectedIds={selectedIds} filters={filters} onClose={() => setPrinting(false)} />}
    </>
  );
};
