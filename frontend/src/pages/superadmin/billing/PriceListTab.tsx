// Pricing and plans (2026-12-19): super-admin editor for the per-student
// price list and the support numbers shown on the upgrade page and front page.
// The server validates the table (PUT /billing/platform-admin/price-list);
// its 400 message is shown inline and the saved table stays as it was.
import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Card, CardHeader, Input, Alert } from '@/components/ui';
import { usePublicPricing, useSavePriceList } from '@/api/pricing.api';
import { apiErrorMessage } from '@/lib/properties.api';
import { priceForStudents, taka, type PriceSlab } from '@/lib/pricing';
import { useT } from '@/i18n';

const PREVIEW_COUNTS = [50, 150, 400, 800];

interface Row { minStudents: string; rate: string; minimum: string }

const toRow = (s: PriceSlab): Row => ({ minStudents: String(s.minStudents), rate: String(s.rate), minimum: String(s.minimum) });
// An emptied cell is "missing" (NaN → null in JSON), never ৳0: the server refuses it with a message.
const cell = (v: string) => (v.trim() === '' ? NaN : Number(v));
const toSlab = (r: Row): PriceSlab => ({ minStudents: cell(r.minStudents), rate: cell(r.rate), minimum: cell(r.minimum) });

const PriceListTab: React.FC = () => {
  const t = useT();
  const { data, isLoading } = usePublicPricing();
  const save = useSavePriceList();
  const [rows, setRows] = useState<Row[]>([]);
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setRows(data.slabs.map(toRow));
    setPhone(data.supportPhone ?? '');
    setWhatsapp(data.supportWhatsapp ?? '');
  }, [data]);

  const slabs = rows.map(toSlab);
  const previewOk = slabs.length > 0 && slabs.every((s) => Number.isFinite(s.minStudents) && Number.isFinite(s.rate) && Number.isFinite(s.minimum));

  const setCell = (i: number, key: keyof Row, value: string) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  const addRow = () => {
    const last = rows[rows.length - 1];
    const from = last ? Number(last.minStudents) + 500 : 0;
    setRows((rs) => [...rs, { minStudents: String(from), rate: last?.rate ?? '10', minimum: last?.minimum ?? '0' }]);
  };
  const removeRow = (i: number) => setRows((rs) => rs.filter((_, j) => j !== i));

  const onSave = async () => {
    setError(null);
    try {
      await save.mutateAsync({ slabs, supportPhone: phone.trim() || null, supportWhatsapp: whatsapp.trim() || null });
      toast.success(t('Price list saved'));
    } catch (e) {
      setError(apiErrorMessage(e, t('Could not save. Try again.')));
    }
  };

  if (isLoading) return <Card><p className="text-sm text-slate-500">{t('Loading…')}</p></Card>;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card>
        <CardHeader title={t('Price list')} description={t('Shown on the upgrade page and the front page.')} />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 font-medium">{t('Students from')}</th>
                <th className="py-2 pr-3 font-medium">{t('Rate per student (৳)')}</th>
                <th className="py-2 pr-3 font-medium">{t('Minimum bill (৳)')}</th>
                <th className="py-2 w-10" aria-label={t('Remove row')} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-slate-200 dark:border-white/10">
                  {(['minStudents', 'rate', 'minimum'] as const).map((k) => (
                    <td key={k} className="py-2 pr-3">
                      <Input
                        type="number"
                        min={0}
                        inputMode="numeric"
                        aria-label={`${t(k === 'minStudents' ? 'Students from' : k === 'rate' ? 'Rate per student (৳)' : 'Minimum bill (৳)')} ${i + 1}`}
                        value={r[k]}
                        disabled={k === 'minStudents' && i === 0}
                        onChange={(e) => setCell(i, k, e.target.value)}
                        className="tabular-nums"
                      />
                    </td>
                  ))}
                  <td className="py-2">
                    {i > 0 && (
                      <Button variant="ghost" size="sm" aria-label={t('Remove row')} onClick={() => removeRow(i)}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button variant="secondary" size="sm" className="mt-3" leftIcon={<Plus className="w-4 h-4" />} onClick={addRow}>
          {t('Add row')}
        </Button>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Input label={t('Support phone')} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01711000000" />
          <Input
            label={t('WhatsApp number')}
            type="tel"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="8801711000000"
            helperText={t('With country code, e.g. 8801711000000')}
          />
        </div>

        {error && <Alert tone="danger" className="mt-4">{error}</Alert>}

        <div className="mt-6 flex justify-end">
          <Button onClick={onSave} isLoading={save.isPending}>{t('Save price list')}</Button>
        </div>
      </Card>

      <Card>
        <CardHeader title={t('Monthly price preview')} />
        <ul className="mt-4 divide-y divide-slate-200 dark:divide-white/10">
          {PREVIEW_COUNTS.map((n) => (
            <li key={n} className="flex items-center justify-between py-3 text-sm">
              <span className="text-slate-600 dark:text-slate-300">{t('{n} students', { n: String(n) })}</span>
              <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                {previewOk ? taka(priceForStudents(slabs, n).total) : '—'}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
};

export default PriceListTab;
