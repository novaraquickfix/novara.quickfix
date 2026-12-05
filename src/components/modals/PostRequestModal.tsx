import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Wrench, DollarSign, Calendar, UploadCloud, CheckCircle2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { SERVICE_CATEGORIES } from '../../lib/constants';
import { useAuthStore } from '../../store/authStore';
import { api, isSupabaseConfigured } from '../../lib/supabase';

interface PostRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (request: any) => void;
}

export function PostRequestModal({ isOpen, onClose, onCreated }: PostRequestModalProps) {
  const { profile, user } = useAuthStore();
  const [category, setCategory] = useState('plumbing');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('');
  const [urgency, setUrgency] = useState<'immediate' | 'this-week' | 'flexible'>('immediate');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !description) return;
    setLoading(true);

    const newRequest = {
      id: `req-${Date.now()}`,
      seeker_id: user?.id || profile?.id || 'seeker-1',
      category_id: category,
      title,
      description,
      budget: budget ? Number(budget) : 25000,
      currency: profile?.currency || 'GHS',
      urgency,
      location_country: profile?.country || 'Ghana',
      location_city: profile?.city || 'Accra',
      quotes_count: 0,
      created_at: new Date().toISOString(),
      status: 'open' as const,
    };

    if (isSupabaseConfigured() && user?.id) {
      try {
        await api.createJobRequest(newRequest);
      } catch (err) {
        console.warn('Error saving job request to Supabase:', err);
      }
    }

    setSubmitted(true);
    setLoading(false);

    setTimeout(() => {
      setSubmitted(false);
      if (onCreated) onCreated(newRequest);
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
            <h3 className="text-xl font-bold text-gray-900 mb-2">Request Broadcasted!</h3>
            <p className="text-sm text-gray-500">
              Verified {SERVICE_CATEGORIES.find((c) => c.id === category)?.label} professionals in your area are receiving your request.
            </p>
          </div>
        ) : (
          <div>
            <div className="px-6 py-4 border-b border-sky-100 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-lg text-gray-900">Post a Job Request</h3>
                <p className="text-xs text-gray-500">Broadcast to certified local tradespeople</p>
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
                <label className="input-label">Trade Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="input-field"
                >
                  {SERVICE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.icon} {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="input-label">What do you need done?</label>
                <input
                  type="text"
                  placeholder="e.g. Repair burst kitchen pipe & fix water pump"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="input-field"
                  required
                />
              </div>

              <div>
                <label className="input-label">Detailed Description</label>
                <textarea
                  rows={3}
                  placeholder="Provide context, address details, or specific materials needed..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="input-field resize-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="input-label">Estimated Budget ({profile?.currency || 'GHS'})</label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="number"
                      placeholder="25000"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      className="input-field pl-9"
                    />
                  </div>
                </div>

                <div>
                  <label className="input-label">Urgency</label>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as any)}
                    className="input-field"
                  >
                    <option value="immediate">⚡ Urgent (Today)</option>
                    <option value="this-week">📅 Within 48 hours</option>
                    <option value="flexible">🕊️ Flexible</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <Button type="button" variant="ghost" fullWidth onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  fullWidth
                  isLoading={loading}
                  className="bg-[#38BDF8] hover:bg-[#0EA5E9] text-white shadow-md shadow-sky-200"
                >
                  Broadcast Request
                </Button>
              </div>
            </form>
          </div>
        )}
      </motion.div>
    </div>
  );
}
