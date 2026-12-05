import { useState } from 'react';
import { motion } from 'framer-motion';
import { X, CheckCircle2, DollarSign, Clock, Send } from 'lucide-react';
import { Button } from '../ui/Button';
import { useAuthStore } from '../../store/authStore';
import { api, isSupabaseConfigured } from '../../lib/supabase';
import { triggerServerPushNotification } from '../../lib/notifications';

interface SendQuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: any;
  onSent?: () => void;
}

export function SendQuoteModal({ isOpen, onClose, request, onSent }: SendQuoteModalProps) {
  const { profile, user } = useAuthStore();
  const [quoteAmount, setQuoteAmount] = useState(request?.budget ? String(request.budget) : '20000');
  const [duration, setDuration] = useState('1 day');
  const [proposal, setProposal] = useState(
    'I have the professional tools and parts ready in my truck. Can start first thing tomorrow with a 3-month workmanship guarantee.'
  );
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!isOpen || !request) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    if (isSupabaseConfigured() && user?.id && request?.id) {
      try {
        await api.sendQuote({
          job_request_id: request.id,
          provider_id: user.id,
          amount: Number(quoteAmount) || 0,
          currency: profile?.currency || request?.currency || 'GHS',
          estimated_duration: duration,
          proposal,
          status: 'pending',
        });
        if (request?.seeker_id && request.seeker_id !== user.id) {
          triggerServerPushNotification({
            recipientUserId: request.seeker_id,
            title: 'New Quote Received 💼',
            body: `${profile?.full_name || 'A provider'} quoted ${profile?.currency || request?.currency || 'GHS'} ${Number(quoteAmount || 0).toLocaleString()} for "${request.title}".`,
            url: '/bookings',
            tag: `quote-${request.id}`,
          });
        }
      } catch (err) {
        console.warn('Error sending quote to Supabase:', err);
      }
    }

    setSubmitted(true);
    setLoading(false);

    setTimeout(() => {
      setSubmitted(false);
      if (onSent) onSent();
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-sky-100 overflow-hidden"
      >
        {submitted ? (
          <div className="p-8 text-center">
            <div className="w-16 h-16 rounded-full bg-green-100 text-green-600 mx-auto flex items-center justify-center mb-4">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">Quote Sent to Client!</h3>
            <p className="text-sm text-gray-500">
              The customer has been notified and can accept your quote or message you directly.
            </p>
          </div>
        ) : (
          <div>
            <div className="px-6 py-4 border-b border-sky-100 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-lg text-gray-900">Send Job Quote</h3>
                <p className="text-xs text-gray-500">For: {request.title}</p>
              </div>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-sky-50 text-gray-400 hover:text-gray-600 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="input-label">Your Proposed Price ({profile?.currency || request?.currency || 'GHS'})</label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="number"
                    value={quoteAmount}
                    onChange={(e) => setQuoteAmount(e.target.value)}
                    placeholder="20000"
                    className="input-field pl-9"
                    required
                  />
                </div>
                <p className="text-[11px] text-gray-400 mt-1">
                  Client's budget: {request.currency || profile?.currency || 'GHS'} {Number(request.budget || 0).toLocaleString()}
                </p>
              </div>

              <div>
                <label className="input-label">Estimated Work Duration</label>
                <div className="relative">
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="e.g. 2 hours, 1 day, 3 days"
                    className="input-field pl-9"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="input-label">Proposal & Work Guarantee</label>
                <textarea
                  rows={3}
                  value={proposal}
                  onChange={(e) => setProposal(e.target.value)}
                  placeholder="Explain your approach, materials, warranty, or start time..."
                  className="input-field resize-none"
                  required
                />
              </div>

              <div className="pt-2 flex gap-3">
                <Button type="button" variant="ghost" fullWidth onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  fullWidth
                  isLoading={loading}
                  rightIcon={<Send className="w-4 h-4" />}
                  className="bg-[#38BDF8] hover:bg-[#0EA5E9] text-white shadow-md shadow-sky-200"
                >
                  Send Official Quote
                </Button>
              </div>
            </form>
          </div>
        )}
      </motion.div>
    </div>
  );
}
