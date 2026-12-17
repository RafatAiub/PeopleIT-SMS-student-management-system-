import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Download, Eye, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { Button, Input, Modal, Select, Skeleton, Textarea, ErrorState } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import FileUpload, { KindIcon } from '@/components/common/FileUpload';
import { formatDate, useLocaleStore, useT } from '@/i18n';
import {
  getSignedFileUrl, useDeleteFile, useDocuments, useInvalidateFiles, useRestoreDocument, useUpdateDocument,
  type DocumentFile, type FileDto,
} from '@/api/files.api';
import { fileKind, formatFileSize, type FilePurpose } from '@/lib/files.logic';

// =============================================================================
// T16 DocumentsPanel — the documents of one record (student, staff, ...).
// Reusable: pass entityType/entityId, the category list and what the viewer
// may do. The server decides what each user may see (e.g. "medical" only for
// record editors and the student's guardians) and returns canManage per file.
// =============================================================================

export const DOCUMENT_CATEGORY_LABELS: Record<string, string> = {
  birth_certificate: 'Birth certificate',
  photo: 'Photo',
  admission_form: 'Admission form',
  parent_nid: 'Parent NID',
  academic_certificate: 'Academic certificate',
  transfer_certificate: 'Transfer certificate',
  medical: 'Medical (restricted)',
  cv: 'CV',
  nid: 'NID',
  appointment_letter: 'Appointment letter',
  agreement: 'Agreement',
  training_certificate: 'Training certificate',
  experience_certificate: 'Experience certificate',
  other: 'Other',
};

export const STUDENT_DOCUMENT_CATEGORIES = [
  'birth_certificate', 'photo', 'admission_form', 'parent_nid', 'academic_certificate', 'transfer_certificate', 'medical', 'other',
];
export const STAFF_DOCUMENT_CATEGORIES = [
  'cv', 'nid', 'photo', 'appointment_letter', 'agreement', 'academic_certificate', 'training_certificate', 'experience_certificate', 'medical', 'other',
];

export interface DocumentsPanelProps {
  entityType: 'student' | 'staff' | string;
  entityId: string;
  purpose: FilePurpose;
  categories: string[];
  /** Show the upload box (the server re-checks the right). */
  canUpload: boolean;
  /** Show the "Deleted" view (record editors). */
  canManage?: boolean;
}

function PreviewModal({ file, onClose }: { file: DocumentFile | null; onClose: () => void }) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setUrl(null);
    setFailed(false);
    if (!file) return;
    let alive = true;
    getSignedFileUrl(file.id).then((u) => alive && setUrl(u)).catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [file]);
  const kind = file ? fileKind(file.originalName, file.contentType) : 'other';
  return (
    <Modal isOpen={!!file} onClose={onClose} title={file ? file.title || file.originalName : ''} size="xl">
      <div className="min-h-[200px]">
        {failed && <ErrorState title={t('Could not open this file.')} />}
        {!failed && !url && <Skeleton className="h-[60vh] w-full rounded-xl" />}
        {url && kind === 'image' && <img src={url} alt={file?.title || file?.originalName || ''} className="mx-auto max-h-[70vh] rounded-xl object-contain" />}
        {url && kind === 'pdf' && <iframe src={url} title={file?.originalName || 'PDF'} className="h-[70vh] w-full rounded-xl border border-slate-200 dark:border-white/10" />}
        {url && kind !== 'image' && kind !== 'pdf' && (
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('This file type has no preview. Download it to open it.')}</p>
        )}
        {url && (
          <div className="mt-3 flex justify-end">
            <a href={url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary-600 dark:text-slate-100 underline">{t('Open in a new tab')}</a>
          </div>
        )}
      </div>
    </Modal>
  );
}

function EditModal({ file, categories, onClose }: { file: DocumentFile | null; categories: string[]; onClose: () => void }) {
  const t = useT();
  const update = useUpdateDocument();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('other');
  const [description, setDescription] = useState('');
  useEffect(() => {
    if (!file) return;
    setTitle(file.title || file.originalName);
    setCategory(file.category || 'other');
    setDescription(file.description || '');
  }, [file]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    try {
      await update.mutateAsync({ id: file.id, title: title.trim() || null, category, description: description.trim() || null });
      toast.success(t('Document saved'));
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('Could not save the document'));
    }
  };
  return (
    <Modal
      isOpen={!!file}
      onClose={onClose}
      title={t('Edit document')}
      footer={(
        <>
          <Button type="button" variant="secondary" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" form="doc-edit-form" isLoading={update.isPending}>{t('Save')}</Button>
        </>
      )}
    >
      <form id="doc-edit-form" onSubmit={save} className="space-y-4">
        <Input id="doc-title" label={t('Name')} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} data-autofocus />
        <Select
          id="doc-category" label={t('Category')} value={category} onChange={(e) => setCategory(e.target.value)}
          options={categories.map((c) => ({ value: c, label: t(DOCUMENT_CATEGORY_LABELS[c] || c) }))}
        />
        <Textarea id="doc-description" label={t('Description')} value={description} maxLength={2000} rows={3} onChange={(e) => setDescription(e.target.value)} />
      </form>
    </Modal>
  );
}

export default function DocumentsPanel({ entityType, entityId, purpose, categories, canUpload, canManage = false }: DocumentsPanelProps) {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const [showDeleted, setShowDeleted] = useState(false);
  const [uploadCategory, setUploadCategory] = useState('other');
  const [justUploaded, setJustUploaded] = useState<FileDto[]>([]);
  const [preview, setPreview] = useState<DocumentFile | null>(null);
  const [editing, setEditing] = useState<DocumentFile | null>(null);
  const [deleting, setDeleting] = useState<DocumentFile | null>(null);
  const q = useDocuments({ entityType, entityId, deleted: showDeleted });
  const invalidate = useInvalidateFiles();
  const del = useDeleteFile();
  const restore = useRestoreDocument();

  const groups = useMemo(() => {
    const map = new Map<string, DocumentFile[]>();
    for (const f of q.data ?? []) {
      const c = f.category && categories.includes(f.category) ? f.category : 'other';
      map.set(c, [...(map.get(c) || []), f]);
    }
    return categories.filter((c) => map.has(c)).map((c) => ({ category: c, files: map.get(c)! }));
  }, [q.data, categories]);

  const download = async (f: DocumentFile) => {
    try {
      const url = await getSignedFileUrl(f.id, true);
      window.open(url, '_blank', 'noopener');
    } catch {
      toast.error(t('Could not open this file.'));
    }
  };

  const doDelete = async () => {
    if (!deleting) return;
    try {
      await del.mutateAsync(deleting.id);
      toast.success(t('Document moved to Deleted. You can restore it within 30 days.'));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('Could not delete the document'));
    } finally {
      setDeleting(null);
    }
  };

  const doRestore = async (f: DocumentFile) => {
    try {
      await restore.mutateAsync(f.id);
      toast.success(t('Document restored'));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('Could not restore the document'));
    }
  };

  const iconBtn = 'inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white dark:text-slate-300 dark:hover:bg-white/10';

  return (
    <div className="space-y-4">
      {canUpload && !showDeleted && (
        <div className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-white/10">
          <Select
            id={`doc-upload-category-${entityId}`} label={t('Category for new uploads')} value={uploadCategory}
            onChange={(e) => setUploadCategory(e.target.value)} containerClassName="max-w-xs"
            options={categories.map((c) => ({ value: c, label: t(DOCUMENT_CATEGORY_LABELS[c] || c) }))}
          />
          <FileUpload
            multiple
            purpose={purpose}
            entityType={entityType}
            entityId={entityId}
            category={uploadCategory}
            value={justUploaded}
            onChange={(files) => { setJustUploaded(files); invalidate(); }}
            hint={t('Drop several files at once. PDF, images, Word, Excel, up to 25 MB each.')}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          {showDeleted ? t('Deleted documents (kept 30 days)') : t('Documents')}
        </h3>
        {canManage && (
          <Button size="sm" variant="ghost" onClick={() => setShowDeleted((v) => !v)}>
            {showDeleted ? t('Back to documents') : t('Show deleted')}
          </Button>
        )}
      </div>

      {q.isLoading ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : q.isError ? (
        <ErrorState title={t('Could not load documents')} onRetry={() => q.refetch()} />
      ) : groups.length === 0 ? (
        <EmptyState
          compact
          title={showDeleted ? t('Nothing deleted') : t('No documents yet')}
          description={showDeleted ? t('Deleted documents appear here for 30 days.') : t('Uploaded documents will appear here, grouped by category.')}
        />
      ) : (
        groups.map((g) => (
          <section key={g.category} aria-label={t(DOCUMENT_CATEGORY_LABELS[g.category] || g.category)}>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {t(DOCUMENT_CATEGORY_LABELS[g.category] || g.category)} · {g.files.length}
            </h4>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-white/5 dark:border-white/10">
              {g.files.map((f) => {
                const kind = fileKind(f.originalName, f.contentType);
                const previewable = kind === 'image' || kind === 'pdf';
                const manage = f.canManage ?? canManage;
                return (
                  <li key={f.id} className="flex items-center gap-3 p-3">
                    <KindIcon name={f.originalName} contentType={f.contentType} className="h-5 w-5 shrink-0 text-slate-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{f.title || f.originalName}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {formatFileSize(f.size, lang)} · {formatDate(f.createdAt)}
                        {f.uploadedBy ? ` · ${f.uploadedBy.name}` : ''}
                        {f.description ? ` · ${f.description}` : ''}
                      </p>
                    </div>
                    {showDeleted ? (
                      manage && (
                        <Button size="sm" variant="secondary" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => doRestore(f)} isLoading={restore.isPending}>
                          {t('Restore')}
                        </Button>
                      )
                    ) : (
                      <div className="flex shrink-0 items-center">
                        {previewable && (
                          <button type="button" className={iconBtn} onClick={() => setPreview(f)} aria-label={t('Preview')} title={t('Preview')}>
                            <Eye className="h-4 w-4" />
                          </button>
                        )}
                        <button type="button" className={iconBtn} onClick={() => download(f)} aria-label={t('Download')} title={t('Download')}>
                          <Download className="h-4 w-4" />
                        </button>
                        {manage && (
                          <>
                            <button type="button" className={iconBtn} onClick={() => setEditing(f)} aria-label={t('Rename or change category')} title={t('Rename or change category')}>
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button type="button" className={`${iconBtn} text-red-600 dark:text-red-300`} onClick={() => setDeleting(f)} aria-label={t('Delete')} title={t('Delete')}>
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      <PreviewModal file={preview} onClose={() => setPreview(null)} />
      <EditModal file={editing} categories={categories} onClose={() => setEditing(null)} />
      <ConfirmModal
        isOpen={!!deleting}
        title={t('Delete this document?')}
        message={t('It moves to Deleted. You can restore it within 30 days, after that it is removed for good.')}
        confirmLabel={t('Delete')}
        variant="danger"
        isLoading={del.isPending}
        onConfirm={doDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
