import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { useUiStore } from '../../store/uiStore';

export function InAppToast() {
  const { toast, clearToast } = useUiStore();

  return (
    <div className="pointer-events-none fixed top-3.5 left-0 right-0 z-[100] flex justify-center px-4">
      <AnimatePresence mode="wait">
        {toast && (
          <motion.button
            key={toast.id}
            type="button"
            onClick={clearToast}
            initial={{ opacity: 0, y: -36, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -24, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            className="pointer-events-auto max-w-sm w-auto min-w-[230px] flex items-center gap-3 px-4 py-2.5 rounded-full bg-white/30 dark:bg-gray-900/40 backdrop-blur-2xl border border-white/60 dark:border-white/15 shadow-[0_8px_32px_rgba(56,189,248,0.24)] text-left"
          >
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                toast.variant === 'warning'
                  ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                  : toast.variant === 'info'
                  ? 'bg-sky-500/20 text-[#0284C7] dark:text-sky-400'
                  : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {toast.variant === 'warning' ? (
                <AlertTriangle className="w-4 h-4" />
              ) : toast.variant === 'info' ? (
                <Info className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
            </div>

            <div className="min-w-0 pr-1">
              <p className="text-xs font-black text-gray-900 dark:text-white leading-tight truncate">
                {toast.title}
              </p>
              {toast.message && (
                <p className="text-[11px] font-medium text-gray-700 dark:text-gray-200 leading-tight truncate mt-0.5">
                  {toast.message}
                </p>
              )}
            </div>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
