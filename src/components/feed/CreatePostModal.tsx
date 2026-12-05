import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Upload, Image, Video, ChevronDown, MapPin, Loader2, CheckCircle2
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useAuthStore } from '../../store/authStore';
import { SERVICE_CATEGORIES } from '../../lib/constants';

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPosted: () => void;
}

type UploadStatus = 'idle' | 'uploading' | 'done' | 'error';

export function CreatePostModal({ isOpen, onClose, onPosted }: CreatePostModalProps) {
  const { profile } = useAuthStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [caption, setCaption] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [city, setCity] = useState(profile?.city || '');
  const [status, setStatus] = useState<UploadStatus>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setCity(profile?.city || '');
    }
  }, [isOpen, profile?.city]);

  const handleFiles = (selected: FileList | null) => {
    if (!selected) return;
    const arr = Array.from(selected).slice(0, 5); // max 5 files
    setFiles(arr);
    const urls = arr.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
  };

  const removeFile = (i: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== i));
    setPreviews((prev) => prev.filter((_, idx) => idx !== i));
  };

  const reset = () => {
    setFiles([]);
    setPreviews([]);
    setCaption('');
    setCategoryId('');
    setCity(profile?.city || '');
    setStatus('idle');
    setError('');
  };

  const handleClose = () => { reset(); onClose(); };

  const isVideo = (f: File) => f.type.startsWith('video/');

  const handleSubmit = async () => {
    if (files.length === 0) { setError('Please select at least one photo or video.'); return; }
    setError('');
    setStatus('uploading');

    try {
      let mediaUrls: string[] = [];

      if (isSupabaseConfigured()) {
        // Upload to Supabase Storage
        for (const file of files) {
          const ext = file.name.split('.').pop();
          const path = `${profile?.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
          const { error: upErr } = await supabase.storage
            .from('showcase-media')
            .upload(path, file, { contentType: file.type, upsert: false });
          if (upErr) throw upErr;
          const { data: { publicUrl } } = supabase.storage
            .from('showcase-media')
            .getPublicUrl(path);
          mediaUrls.push(publicUrl);
        }

        // Determine media_type
        const hasVideo = files.some(isVideo);
        const hasImage = files.some((f) => !isVideo(f));
        const mediaType = hasVideo && hasImage ? 'mixed' : hasVideo ? 'video' : 'image';

        // Insert post record
        const { error: dbErr } = await supabase.from('showcase_posts').insert({
          provider_id: profile?.id,
          caption,
          media_urls: mediaUrls,
          media_type: mediaType,
          category_id: categoryId || null,
          location_city: city || null,
          location_country: profile?.country || null,
        });
        if (dbErr) throw dbErr;
      } else {
        await new Promise((r) => setTimeout(r, 800));
      }

      setStatus('done');
      setTimeout(() => { reset(); onPosted(); onClose(); }, 1200);
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Upload failed. Please try again.');
      setStatus('error');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60]"
          />

          {/* Sheet */}
          <motion.div
            initial={{ opacity: 0, y: '100%' }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 36 }}
            className="fixed bottom-0 left-0 right-0 z-[60] bg-white dark:bg-gray-900 rounded-t-3xl max-h-[90vh] overflow-y-auto pb-6"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 16px) + 12px)' }}
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-gray-200" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
              <h2 className="font-black text-base text-gray-900">Share Your Work</h2>
              <button
                onClick={handleClose}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-400 hover:bg-gray-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-5 space-y-5">

              {/* Success state */}
              {status === 'done' ? (
                <div className="py-10 text-center">
                  <CheckCircle2 className="w-14 h-14 text-green-500 mx-auto mb-3" />
                  <p className="font-black text-gray-900 text-base">Posted Successfully!</p>
                  <p className="text-xs text-gray-500 mt-1">Your work is now live on the showcase feed.</p>
                </div>
              ) : (
                <>
                  {/* Media picker */}
                  {previews.length === 0 ? (
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full border-2 border-dashed border-sky-200 rounded-3xl p-10 flex flex-col items-center gap-3 hover:border-[#38BDF8] hover:bg-sky-50/40 transition"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-sky-100 flex items-center justify-center">
                        <Upload className="w-6 h-6 text-[#38BDF8]" />
                      </div>
                      <div className="text-center">
                        <p className="font-bold text-sm text-gray-800">Upload Photos or Videos</p>
                        <p className="text-xs text-gray-400 mt-0.5">JPG, PNG, MP4 · Up to 5 files · Max 50 MB each</p>
                      </div>
                      <span className="px-4 py-2 rounded-2xl bg-[#38BDF8] text-white text-xs font-bold">
                        Choose Files
                      </span>
                    </button>
                  ) : (
                    <div>
                      <div className="grid grid-cols-3 gap-2 mb-3">
                        {previews.map((url, i) => (
                          <div key={i} className="relative aspect-square rounded-2xl overflow-hidden bg-gray-100 group">
                            {files[i] && isVideo(files[i]) ? (
                              <div className="w-full h-full flex items-center justify-center bg-gray-900">
                                <Video className="w-8 h-8 text-white" />
                              </div>
                            ) : (
                              <img src={url} alt="" className="w-full h-full object-cover" />
                            )}
                            <button
                              onClick={() => removeFile(i)}
                              className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                            >
                              <X className="w-3 h-3 text-white" />
                            </button>
                          </div>
                        ))}
                        {files.length < 5 && (
                          <button
                            onClick={() => fileInputRef.current?.click()}
                            className="aspect-square rounded-2xl border-2 border-dashed border-sky-200 flex items-center justify-center hover:bg-sky-50 transition"
                          >
                            <Image className="w-5 h-5 text-sky-400" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
                    multiple
                    onChange={(e) => handleFiles(e.target.files)}
                    className="hidden"
                  />

                  {/* Caption */}
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 block mb-1.5">
                      Caption
                    </label>
                    <textarea
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      maxLength={400}
                      rows={3}
                      placeholder="Describe the work — materials used, job scope, results…"
                      className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/30 focus:border-[#38BDF8] resize-none"
                    />
                    <p className="text-[10px] text-gray-400 text-right mt-0.5">{caption.length}/400</p>
                  </div>

                  {/* Category */}
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 block mb-1.5">
                      Service Category
                    </label>
                    <div className="relative">
                      <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="w-full appearance-none px-4 py-3 rounded-2xl border border-gray-200 text-sm text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/30 focus:border-[#38BDF8]"
                      >
                        <option value="">Select category…</option>
                        {SERVICE_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>{c.icon} {c.label}</option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    </div>
                  </div>

                  {/* Location */}
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 block mb-1.5">
                      Location (City)
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g. Lagos, Accra, Nairobi…"
                        className="w-full pl-11 pr-4 py-3 rounded-2xl border border-gray-200 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/30 focus:border-[#38BDF8]"
                      />
                    </div>
                  </div>

                  {/* Error */}
                  {error && (
                    <p className="text-xs text-red-600 font-semibold bg-red-50 px-4 py-2.5 rounded-2xl border border-red-100">
                      {error}
                    </p>
                  )}

                  {/* Submit */}
                  <button
                    onClick={handleSubmit}
                    disabled={status === 'uploading' || files.length === 0}
                    className="w-full py-3.5 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] disabled:bg-gray-200 disabled:text-gray-400 text-white font-black text-sm shadow-md shadow-sky-200/50 transition flex items-center justify-center gap-2"
                  >
                    {status === 'uploading' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Uploading…
                      </>
                    ) : (
                      'Post to Showcase'
                    )}
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

