import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Filter, Star, ShieldCheck, MapPin, ArrowLeft, Users } from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { SERVICE_CATEGORIES, COUNTRIES } from '../../lib/constants';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';

interface ProviderItem {
  id: string;
  name: string;
  businessName: string;
  category: string;
  categoryLabel: string;
  rating: number;
  reviewsCount: number;
  startingPrice: number;
  currency: string;
  pricingType: string;
  location: string;
  country: string;
  verified: boolean;
  avatarUrl?: string | null;
}

export default function SearchScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [selectedCat, setSelectedCat] = useState('all');
  const [selectedCountry, setSelectedCountry] = useState('all');
  const [providers, setProviders] = useState<ProviderItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function fetchProviders() {
      if (!isSupabaseConfigured()) {
        setProviders([]);
        return;
      }
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('provider_profiles')
          .select(`
            id, user_id, business_name, base_price, currency, pricing_model,
            rating, reviews_count, verification_status, id_verified, service_area,
            profile:profiles!provider_profiles_user_id_fkey(
              full_name, country, city, avatar_url
            )
          `);

        if (data && !error) {
          const mapped: ProviderItem[] = data.map((p: any) => ({
            id: p.id,
            name: p.profile?.full_name || 'Service Provider',
            businessName: p.business_name,
            category: 'general',
            categoryLabel: 'Trade Professional',
            rating: p.rating || 5.0,
            reviewsCount: p.reviews_count || 0,
            startingPrice: p.base_price || 0,
            currency: p.currency || 'GHS',
            pricingType: p.pricing_model || 'project',
            location: p.profile?.city || p.service_area || 'Regional',
            country: p.profile?.country || 'Ghana',
            verified: p.verification_status === 'verified' && !!p.id_verified,
            avatarUrl: p.profile?.avatar_url,
          }));
          setProviders(mapped);
        }
      } catch (err) {
        console.warn('Failed to load providers:', err);
      } finally {
        setLoading(false);
      }
    }

    fetchProviders();
  }, []);

  const filtered = providers.filter((p) => {
    const matchCat = selectedCat === 'all' || p.category === selectedCat;
    const matchCountry = selectedCountry === 'all' || p.country === selectedCountry;
    const q = query.trim().toLowerCase();
    const matchQuery =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.businessName.toLowerCase().includes(q) ||
      p.categoryLabel.toLowerCase().includes(q) ||
      p.location.toLowerCase().includes(q) ||
      p.country.toLowerCase().includes(q);
    return matchCat && matchCountry && matchQuery;
  });

  return (
    <PageTransition>
      <div className="pb-24 max-w-5xl mx-auto px-4 sm:px-6 pt-5">
        <div className="flex items-center gap-3 mb-4">
          <button
            onClick={() => navigate('/home')}
            className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-gray-800 flex items-center justify-center text-gray-700 dark:text-gray-300 hover:bg-sky-100 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-black text-gray-900 dark:text-white">Find Service Fixers</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">Filter across trades & verified locations</p>
          </div>
        </div>

        {/* Search bar */}
        <div className="relative mb-4">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, skill, area..."
            className="input-field pl-12 dark:bg-gray-800 dark:border-gray-700 dark:text-white"
          />
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <div>
            <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider block mb-1">
              Category
            </label>
            <select
              value={selectedCat}
              onChange={(e) => setSelectedCat(e.target.value)}
              className="input-field py-2 text-xs dark:bg-gray-800 dark:border-gray-700 dark:text-white"
            >
              <option value="all">🌟 All Categories</option>
              {SERVICE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider block mb-1">
              Country
            </label>
            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="input-field py-2 text-xs dark:bg-gray-800 dark:border-gray-700 dark:text-white"
            >
              <option value="all">🌍 All Countries</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.name}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Results */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500 dark:text-gray-400">
            <span>Showing {filtered.length} verified professionals</span>
          </div>

          {loading && (
            <div className="py-16 text-center">
              <span className="w-8 h-8 border-2 border-sky-400 border-t-transparent rounded-full animate-spin inline-block" />
              <p className="text-xs text-gray-400 mt-2">Searching verified fixers...</p>
            </div>
          )}

          {!loading && filtered.length === 0 && (
            <div className="bg-white dark:bg-gray-900 rounded-3xl border border-dashed border-gray-200 dark:border-gray-800 p-12 text-center">
              <div className="w-14 h-14 rounded-2xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center mx-auto mb-3">
                <Users className="w-7 h-7 text-[#38BDF8]" />
              </div>
              <h3 className="font-bold text-sm text-gray-800 dark:text-gray-200">No fixers found</h3>
              <p className="text-xs text-gray-400 dark:text-gray-500 max-w-sm mx-auto mt-1">
                No verified providers matched your search filters yet. Post a job request from Home to invite providers directly.
              </p>
            </div>
          )}

          {!loading && filtered.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filtered.map((p) => (
                <div
                  key={p.id}
                  onClick={() => navigate(`/provider/${p.id}`)}
                  className="bg-white dark:bg-gray-900 rounded-3xl p-5 border border-sky-100 dark:border-gray-800 shadow-sm hover:shadow-md hover:border-sky-200 cursor-pointer transition-all"
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#38BDF8] text-white flex items-center justify-center text-lg font-bold">
                        {p.name.charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-extrabold text-sm text-gray-900 dark:text-white leading-tight">
                            {p.businessName}
                          </h3>
                          {p.verified && <ShieldCheck className="w-4 h-4 text-[#38BDF8]" />}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                          {p.name} • <span className="text-[#0284C7] font-semibold">{p.categoryLabel}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 text-xs font-bold">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>{p.rating}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-sky-50 dark:border-gray-800 text-xs">
                    <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-gray-400" />
                      {p.location}, {p.country}
                    </span>
                    <span className="font-extrabold text-[#0284C7]">
                      {p.currency} {p.startingPrice.toLocaleString()} / {p.pricingType}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  );
}
