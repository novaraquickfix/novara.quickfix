import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, MapPin, ShieldCheck, PlusCircle, Plus,
  Filter, MessageSquare, ChevronRight, X,
  LayoutGrid, Wrench, Zap, Hammer, Utensils,
  Sparkles, Droplets, Footprints, Paintbrush,
  Trees, Package, GraduationCap, Car,
  Scissors, Camera, BrickWall
} from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { BannerSlider } from '../../components/ui/BannerSlider';
import { useAuthStore } from '../../store/authStore';
import { SERVICE_CATEGORIES } from '../../lib/constants';

// Vector Icon Mapping for clean, professional iconography
const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  all: LayoutGrid,
  plumbing: Wrench,
  electrical: Zap,
  carpentry: Hammer,
  catering: Utensils,
  cleaning: Sparkles,
  borehole: Droplets,
  shoemaking: Footprints,
  painting: Paintbrush,
  landscaping: Trees,
  moving: Package,
  tutoring: GraduationCap,
  mechanic: Car,
  tailoring: Scissors,
  photography: Camera,
  masonry: BrickWall,
  security: ShieldCheck,
};

interface SeekerHomeScreenProps {
  onOpenPostRequest: () => void;
}

export default function SeekerHomeScreen({ onOpenPostRequest }: SeekerHomeScreenProps) {
  const navigate = useNavigate();
  const { profile } = useAuthStore();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const city = profile?.city || 'your city';

  const activeCategoryObj = SERVICE_CATEGORIES.find((c) => c.id === selectedCategory);
  const ActiveIcon = CATEGORY_ICONS[selectedCategory] || LayoutGrid;

  return (
    <PageTransition>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-1 pb-28 md:py-6 md:pb-12">
        <div className="flex gap-6 items-start">

          {/* ══════════════════════════════════════════════════════
              DESKTOP EXPANDED CATEGORIES SIDEBAR — VECTOR STYLE
          ══════════════════════════════════════════════════════ */}
          <aside className="hidden lg:flex flex-col gap-3 w-64 p-4 bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm sticky top-20 shrink-0 transition-colors duration-200">

            {/* Location selector */}
            <div className="p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900/40 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white dark:bg-gray-800 shadow-xs flex items-center justify-center text-[#38BDF8] shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 leading-none">
                    Location
                  </p>
                  <p className="text-xs font-black text-gray-800 dark:text-gray-200 truncate mt-0.5">
                    {city}
                  </p>
                </div>
              </div>
              <button
                onClick={() => navigate('/onboarding/seeker')}
                className="text-[11px] font-bold text-[#0284C7] dark:text-sky-400 hover:underline shrink-0 ml-1"
              >
                Change
              </button>
            </div>

            {/* Section Header */}
            <div className="flex items-center justify-between px-1 pt-1">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 dark:text-gray-500">
                Categories
              </span>
              <span className="text-[10px] font-bold text-[#0284C7] dark:text-sky-400 bg-sky-50 dark:bg-sky-900/30 px-2 py-0.5 rounded-full">
                {SERVICE_CATEGORIES.length} Services
              </span>
            </div>

            {/* "All Categories" Button */}
            <button
              onClick={() => setSelectedCategory('all')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-xs font-bold transition-all ${selectedCategory === 'all'
                ? 'bg-[#38BDF8] text-white shadow-md shadow-sky-200/50 scale-[1.01]'
                : 'text-gray-700 dark:text-gray-300 hover:bg-sky-50 dark:hover:bg-gray-800 hover:text-[#0284C7] dark:hover:text-sky-400'
                }`}
            >
              <div
                className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${selectedCategory === 'all'
                  ? 'bg-white/20 text-white'
                  : 'bg-sky-50 dark:bg-sky-900/30 text-[#38BDF8]'
                  }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </div>
              <span className="flex-1 text-left">All Categories</span>
              {selectedCategory === 'all' && (
                <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
              )}
            </button>

            {/* Category Items List with Vector Icons */}
            <div className="flex flex-col gap-1 max-h-[calc(100vh-380px)] overflow-y-auto no-scrollbar pr-0.5">
              {SERVICE_CATEGORIES.map((cat) => {
                const isActive = selectedCategory === cat.id;
                const Icon = CATEGORY_ICONS[cat.id] || Wrench;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-2xl text-xs font-bold transition-all ${isActive
                      ? 'bg-[#38BDF8] text-white shadow-md shadow-sky-200/50 scale-[1.01]'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-sky-50 dark:hover:bg-gray-800 hover:text-[#0284C7] dark:hover:text-sky-400'
                      }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-sky-50 dark:bg-sky-900/30 text-[#38BDF8]'
                        }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="flex-1 text-left truncate">{cat.label}</span>
                    {isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Escrow Guarantee footer badge */}
            <div className="mt-auto pt-2 border-t border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] font-black text-emerald-900 dark:text-emerald-300 leading-tight">
                    Escrow Protected
                  </p>
                  <p className="text-[9px] text-emerald-700 dark:text-emerald-400/80">
                    Safe release on completion
                  </p>
                </div>
              </div>
            </div>
          </aside>

          {/* ══════════════════════════════════════════════════════
              MAIN CONTENT CANVAS — BIG BANNER & FULL WIDTH
          ══════════════════════════════════════════════════════ */}
          <div className="flex-1 min-w-0 space-y-6">

            {/* Top Bar Header (Desktop & Mobile) */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 sm:gap-3 min-h-[32px]">
                {/* Left spacer on mobile matching the fixed top-3 left-3 3-dots button */}
                <div className="w-10 shrink-0 sm:hidden" />

                <div className="flex-1 flex items-center justify-center sm:justify-start min-w-0">
                  <span className="font-black text-xl leading-none tracking-tight text-gray-900 dark:text-white sm:text-2xl">
                    QUICK<span className="text-[#38BDF8]">FIX</span>
                  </span>
                </div>

                {/* Mobile: Plus icon aligned on the same top line */}
                <button
                  onClick={onOpenPostRequest}
                  aria-label="Post Job"
                  title="Post Job"
                  className="sm:hidden w-8 h-8 rounded-full bg-[#38BDF8] hover:bg-[#0EA5E9] text-white flex items-center justify-center shadow-md shadow-sky-200/50 transition active:scale-95 shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </button>

                {/* Desktop (sm+): Search bar & Post Job button */}
                <div className="hidden sm:flex items-center gap-3">
                  <div className="relative sm:w-72 md:w-80">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search plumber, borehole, carpentry…"
                      className="w-full pl-10 pr-10 py-2.5 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-800 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/30 focus:border-[#38BDF8] shadow-sm transition"
                    />
                    <button
                      onClick={() => navigate('/search')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-900/40 border border-sky-200 dark:border-sky-800 text-[#0284C7] dark:text-sky-400 flex items-center justify-center hover:bg-sky-100 transition"
                      title="Filters"
                    >
                      <Filter className="w-3 h-3" />
                    </button>
                  </div>

                  <button
                    onClick={onOpenPostRequest}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-black shadow-md shadow-sky-200/50 transition active:scale-95 shrink-0"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Post Job</span>
                  </button>
                </div>
              </div>

              {/* Mobile: Full-width extended search bar */}
              <div className="sm:hidden relative w-full">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search plumber, borehole, carpentry…"
                  className="w-full pl-10 pr-10 py-2.5 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-800 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/30 focus:border-[#38BDF8] shadow-sm transition"
                />
                <button
                  onClick={() => navigate('/search')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-900/40 border border-sky-200 dark:border-sky-800 text-[#0284C7] dark:text-sky-400 flex items-center justify-center hover:bg-sky-100 transition"
                  title="Filters"
                >
                  <Filter className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* ══════════════════════════════════════════════════════
                HERO BANNER
            ══════════════════════════════════════════════════════ */}
            <BannerSlider onPostRequest={onOpenPostRequest} />

            {/* Active Category Filter Tag (if filtered) */}
            {selectedCategory !== 'all' && activeCategoryObj && (
              <div className="flex items-center justify-between p-3.5 bg-sky-50 dark:bg-sky-900/20 border border-sky-200/70 dark:border-sky-800/50 rounded-2xl">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-xl bg-[#38BDF8] text-white flex items-center justify-center shadow-xs">
                    <ActiveIcon className="w-4 h-4" />
                  </div>
                  <span className="text-xs sm:text-sm font-bold text-[#0369A1] dark:text-sky-300">
                    Filtered by: {activeCategoryObj.label}
                  </span>
                </div>
                <button
                  onClick={() => setSelectedCategory('all')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0284C7] dark:text-sky-400 hover:underline"
                >
                  <X className="w-3.5 h-3.5" />
                  Clear filter
                </button>
              </div>
            )}

            {/* Mobile Category Scroll Pills (Visible only on mobile/tablet) */}
            <div className="lg:hidden flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              <Pill
                label="All"
                icon={LayoutGrid}
                active={selectedCategory === 'all'}
                onClick={() => setSelectedCategory('all')}
              />
              {SERVICE_CATEGORIES.map((cat) => {
                const Icon = CATEGORY_ICONS[cat.id];
                return (
                  <Pill
                    key={cat.id}
                    label={cat.label}
                    icon={Icon}
                    active={selectedCategory === cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                  />
                );
              })}
            </div>

            {/* ══════════════════════════════════════════════════════
                BELOW BANNER — 2-COLUMN SECTION (FEED & QUICK POST)
            ══════════════════════════════════════════════════════ */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-2">

              {/* Left / Main Section (8 cols) */}
              <div className="lg:col-span-8 space-y-4">
                {/* Empty State / Ready to Broadcast */}
                <div className="bg-white dark:bg-gray-900 rounded-3xl border border-dashed border-gray-200 dark:border-gray-700 py-16 px-6 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center mx-auto mb-4">
                    <Search className="w-7 h-7 text-[#38BDF8]" />
                  </div>
                  <h3 className="font-bold text-gray-800 dark:text-gray-200 text-base mb-1">
                    {selectedCategory === 'all'
                      ? 'No requests posted in your area yet'
                      : `Looking for ${activeCategoryObj?.label}?`}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-5 leading-relaxed max-w-sm mx-auto">
                    Post your service request in seconds. Verified artisans in {city} will immediately compete with quotes.
                  </p>
                  <button
                    onClick={onOpenPostRequest}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#38BDF8] text-white text-xs font-bold shadow-md shadow-sky-200/50 hover:bg-[#0EA5E9] transition"
                  >
                    <PlusCircle className="w-4 h-4" />
                    Post Your Service Request
                  </button>
                </div>
              </div>

              {/* Right Sidebar Section (4 cols) */}
              <div className="lg:col-span-4 space-y-5">

                {/* Quick Post Card */}
                <div className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-100 dark:border-gray-800 shadow-sm">
                  <div className="w-10 h-10 rounded-2xl bg-[#38BDF8] flex items-center justify-center mb-3 shadow-md shadow-sky-200">
                    <PlusCircle className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="font-bold text-sm text-gray-900 dark:text-white mb-1">Post a Job in 60 Seconds</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-4 leading-relaxed">
                    Describe your problem and set your target budget. Verified pros nearby will send custom quotes.
                  </p>
                  <button
                    onClick={onOpenPostRequest}
                    className="w-full py-2.5 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-bold shadow-md shadow-sky-200/50 transition"
                  >
                    Create Request
                  </button>
                </div>

                {/* How QuickFix Works */}
                <div className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-100 dark:border-gray-800 shadow-sm">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-gray-500 mb-3">
                    How QuickFix Works
                  </p>
                  <div className="space-y-3.5">
                    {[
                      { step: '1', text: 'Post your request with budget & location' },
                      { step: '2', text: 'Verified pros nearby send quotes' },
                      { step: '3', text: 'Pick best quote & pay safely via escrow' },
                    ].map(({ step, text }) => (
                      <div key={step} className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-[#0284C7] dark:text-sky-400 font-black text-[11px] flex items-center justify-center shrink-0">
                          {step}
                        </span>
                        <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">{text}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Messages Card */}
                <button
                  onClick={() => navigate('/messages')}
                  className="w-full flex items-center gap-3 p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-sm hover:border-sky-200 dark:hover:border-sky-700 hover:shadow-md transition group"
                >
                  <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center shrink-0">
                    <MessageSquare className="w-4 h-4 text-[#38BDF8]" />
                  </div>
                  <div className="text-left flex-1 min-w-0">
                    <p className="text-xs font-bold text-gray-800 dark:text-gray-200">Messages & Quotes</p>
                    <p className="text-[10px] text-gray-400 dark:text-gray-500 truncate">Chat with providers</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-sky-400 shrink-0 transition" />
                </button>

              </div>
            </div>

          </div>
        </div>
      </div>
    </PageTransition>
  );
}

/* ── Helpers ──────────────────────────────────────────────────────────────── */
function Pill({
  label, active, onClick, icon: Icon
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-semibold shrink-0 transition ${active
        ? 'bg-[#38BDF8] text-white shadow-sm'
        : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
        }`}
    >
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
      <span>{label}</span>
    </button>
  );
}
