import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function SplashScreen() {
  const navigate = useNavigate();
  const { isAuthenticated, profile } = useAuthStore();
  const [phase, setPhase] = useState<'logo' | 'content'>('logo');

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('content'), 1200);
    const t2 = setTimeout(() => {
      if (isAuthenticated && profile?.role === 'admin') {
        navigate('/admin', { replace: true });
      } else if (isAuthenticated && profile?.onboarding_complete) {
        navigate('/feed', { replace: true });
      } else {
        navigate('/welcome', { replace: true });
      }
    }, 3200);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [isAuthenticated, navigate, profile]);

  return (
    <div className="fixed inset-0 bg-white flex flex-col items-center justify-center overflow-hidden">
      {/* Background blobs */}
      <div className="absolute top-0 right-0 w-72 h-72 bg-sky-100 rounded-full blur-3xl opacity-50 -translate-y-1/2 translate-x-1/2 pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-80 h-80 bg-sky-50 rounded-full blur-3xl opacity-40 translate-y-1/2 -translate-x-1/2 pointer-events-none" />

      <AnimatePresence mode="wait">
        {phase === 'logo' && (
          <motion.div
            key="logo"
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 1.15, opacity: 0 }}
            transition={{ duration: 0.5, ease: [0.34, 1.56, 0.64, 1] }}
            className="flex flex-col items-center gap-5"
          >
            {/* App icon */}
            <div className="w-28 h-28 bg-gradient-to-br from-[#38BDF8] to-[#0284C7] rounded-3xl shadow-xl shadow-sky-200 flex items-center justify-center p-2">
              <img src="/favicon.svg" alt="QuickFix Logo" className="w-24 h-24 rounded-2xl" />
            </div>

            <div className="text-center">
              <motion.h1
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="text-4xl font-black tracking-tight text-gray-900"
              >
                QUICK<span className="text-[#38BDF8]">FIX</span>
              </motion.h1>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6 }}
                className="text-xs font-bold uppercase tracking-[0.3em] text-[#0EA5E9] mt-1"
              >
                Service Marketplace
              </motion.p>
            </div>
          </motion.div>
        )}

        {phase === 'content' && (
          <motion.div
            key="content"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.4 }}
            className="flex flex-col items-center gap-6 px-8 text-center"
          >
            {/* Compact icon */}
            <div className="w-20 h-20 bg-gradient-to-br from-[#38BDF8] to-[#0284C7] rounded-3xl shadow-lg shadow-sky-200 flex items-center justify-center p-1.5">
              <img src="/favicon.svg" alt="QuickFix Logo" className="w-16 h-16 rounded-2xl" />
            </div>

            <div>
              <h1 className="text-3xl font-black tracking-tight text-gray-900">
                QUICK<span className="text-[#38BDF8]">FIX</span>
              </h1>
              <p className="text-gray-500 text-sm leading-relaxed mt-2 max-w-xs">
                Connecting service seekers with verified plumbers, drillers, caterers, carpenters & more — worldwide.
              </p>
            </div>

            {/* Animated loading dots */}
            <div className="flex gap-2 mt-2">
              {[0, 1, 2].map((i) => (
                <motion.div
                  key={i}
                  className="w-2.5 h-2.5 rounded-full bg-[#38BDF8]"
                  animate={{ opacity: [0.3, 1, 0.3], scale: [0.85, 1, 0.85] }}
                  transition={{ duration: 0.9, delay: i * 0.2, repeat: Infinity }}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
