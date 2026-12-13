import React from 'react';
import { PrintLayout, SignatureLines } from '@/components/print/PrintLayout';
import { formatCurrency, formatDate } from '@/i18n';
import type { PayrollRecord } from './hr.types';

/** Payslip built only from the payroll record's own fields — staff, period,
 *  base, allowances, deductions, net, and (when salary components applied)
 *  the stored component breakdown. No other data is invented. */
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function belowHundred(n: number): string {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`;
}

function belowThousand(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} Hundred` : '', rest ? belowHundred(rest) : ''].filter(Boolean).join(' ');
}

/** B071: amount in words, Bangladeshi grouping (crore, lakh, thousand). */
export function takaInWords(amount: number): string {
  const n = Math.round(Math.abs(Number(amount) || 0) * 100);
  let taka = Math.floor(n / 100);
  const poisha = n % 100;
  if (taka === 0 && poisha === 0) return 'Zero Taka only';
  const parts: string[] = [];
  const crore = Math.floor(taka / 10000000);
  taka %= 10000000;
  const lakh = Math.floor(taka / 100000);
  taka %= 100000;
  const thousand = Math.floor(taka / 1000);
  taka %= 1000;
  if (crore) parts.push(`${crore >= 1000 ? takaInWords(crore).replace(' Taka only', '') : belowThousand(crore)} Crore`);
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (taka) parts.push(belowThousand(taka));
  const takaWords = parts.join(' ');
  const poishaWords = poisha ? `${takaWords ? ' and ' : ''}${belowHundred(poisha)} Poisha` : '';
  return `${takaWords ? `${takaWords} Taka` : ''}${poishaWords} only`.trim();
}

export default function PayslipPrint({ record }: { record: PayrollRecord }) {
  const items = record.breakdown?.items ?? [];
  const allowanceItems = items.filter((i) => i.type === 'ALLOWANCE');
  const deductionItems = items.filter((i) => i.type === 'DEDUCTION');
  return (
    <PrintLayout
      title="Payslip"
      // B071: one fact per line so a long payslip number never runs into the school name.
      reference={
        <>
          {record.payslipNo && <span className="block">Payslip No. {record.payslipNo}</span>}
          <span className="block">Pay Period: {record.payPeriod}</span>
        </>
      }
      size="a5"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-xs text-slate-500 uppercase tracking-wide">Staff Name</p>
            <p className="font-semibold">{record.staffName}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 uppercase tracking-wide">Designation</p>
            <p className="font-semibold">{record.designation || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 uppercase tracking-wide">Pay Period</p>
            <p className="font-semibold">{record.payPeriod}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 uppercase tracking-wide">Status</p>
            <p className="font-semibold">{record.status}{record.paidAt ? ` · ${formatDate(record.paidAt)}` : ''}</p>
          </div>
        </div>

        <table className="w-full text-sm border-collapse mt-2">
          <tbody>
            <tr className="border-b border-slate-200">
              <td className="py-2 text-slate-600">Base Salary</td>
              <td className="py-2 text-right font-medium">{formatCurrency(record.baseSalary)}</td>
            </tr>
            {allowanceItems.map((item, i) => (
              <tr key={`a-${i}`} className="border-b border-slate-100">
                <td className="py-1.5 pl-3 text-slate-600">
                  {item.name}
                  {item.calcType === 'PERCENT_OF_BASE' && <span className="text-xs text-slate-500"> ({item.value}% of base)</span>}
                </td>
                <td className="py-1.5 text-right text-emerald-700">+{formatCurrency(item.amount)}</td>
              </tr>
            ))}
            <tr className="border-b border-slate-200">
              <td className="py-2 text-slate-600">{items.length ? 'Total allowances' : 'Allowances'}</td>
              <td className="py-2 text-right font-medium text-emerald-700">+{formatCurrency(record.allowances)}</td>
            </tr>
            {deductionItems.map((item, i) => (
              <tr key={`d-${i}`} className="border-b border-slate-100">
                <td className="py-1.5 pl-3 text-slate-600">
                  {item.name}
                  {item.calcType === 'PERCENT_OF_BASE' && <span className="text-xs text-slate-500"> ({item.value}% of base)</span>}
                </td>
                <td className="py-1.5 text-right text-rose-700">-{formatCurrency(item.amount)}</td>
              </tr>
            ))}
            <tr className="border-b border-slate-200">
              <td className="py-2 text-slate-600">{items.length ? 'Total deductions' : 'Deductions'}</td>
              <td className="py-2 text-right font-medium text-rose-700">-{formatCurrency(record.deductions)}</td>
            </tr>
            <tr>
              <td className="py-2 font-bold">Net Amount</td>
              <td className="py-2 text-right font-bold text-base">{formatCurrency(record.netAmount)}</td>
            </tr>
            <tr>
              <td colSpan={2} className="pb-2 text-xs text-slate-600">
                In words: <span className="font-medium text-slate-800">{takaInWords(record.netAmount)}</span>
              </td>
            </tr>
          </tbody>
        </table>

        <SignatureLines labels={['Accounts', 'Employee Signature']} />
      </div>
    </PrintLayout>
  );
}
