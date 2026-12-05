import { CreditCard, Building2, Smartphone, Wifi, CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { PaymentRecord } from '../../types/payment';

interface Props {
  record: PaymentRecord;
}

const METHOD_ICONS: Record<string, React.ReactNode> = {
  card: <CreditCard className="w-3.5 h-3.5" />,
  bank_transfer: <Building2 className="w-3.5 h-3.5" />,
  ussd: <Smartphone className="w-3.5 h-3.5" />,
  mobile_money: <Wifi className="w-3.5 h-3.5" />,
};

const METHOD_LABELS: Record<string, string> = {
  card: 'Card',
  bank_transfer: 'Bank Transfer',
  ussd: 'USSD',
  mobile_money: 'Mobile Money',
};

function fmt(currency: string, amount: number): string {
  return `${currency || 'GHS'} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function PaymentHistoryCard({ record }: Props) {
  const isSuccess = record.paystackStatus === 'success';
  const isPending = record.paystackStatus === 'pending';

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-sky-50 dark:border-gray-700 p-3.5 flex items-center gap-3 shadow-xs">
      {/* Icon */}
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
        isSuccess
          ? 'bg-green-50 dark:bg-green-900/30 text-green-600'
          : isPending
          ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-600'
          : 'bg-red-50 dark:bg-red-900/30 text-red-500'
      }`}>
        {METHOD_ICONS[record.method] || <CreditCard className="w-3.5 h-3.5" />}
      </div>

      {/* Details */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1 mb-0.5">
          <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
            {record.paymentType === '70_deposit' ? '70% Deposit' : '30% Balance'}
          </p>
          <span className={`text-xs font-black shrink-0 ${isSuccess ? 'text-green-600' : isPending ? 'text-amber-500' : 'text-red-500'}`}>
            {fmt(record.currency, record.amount)}
          </span>
        </div>

        <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
          {METHOD_LABELS[record.method]} · Ref: {record.paystackReference.slice(-10)}
        </p>

        <div className="flex items-center gap-2 mt-1">
          {/* Status badge */}
          <span className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
            isSuccess
              ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
              : isPending
              ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400'
              : 'bg-red-100 dark:bg-red-900/30 text-red-600'
          }`}>
            {isSuccess ? <CheckCircle2 className="w-2.5 h-2.5" /> : isPending ? <Clock className="w-2.5 h-2.5" /> : <XCircle className="w-2.5 h-2.5" />}
            {record.paystackStatus}
          </span>

          <span className="text-[9px] text-gray-400 dark:text-gray-500">{formatDate(record.createdAt)}</span>
        </div>
      </div>
    </div>
  );
}
