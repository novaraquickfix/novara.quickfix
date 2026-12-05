// Service categories
export const SERVICE_CATEGORIES = [
  { id: 'plumbing',    label: 'Plumbing',          icon: '🔧', color: 'bg-blue-100 text-blue-700' },
  { id: 'electrical',  label: 'Electrical',         icon: '⚡', color: 'bg-yellow-100 text-yellow-700' },
  { id: 'carpentry',   label: 'Carpentry',          icon: '🪚', color: 'bg-amber-100 text-amber-700' },
  { id: 'catering',    label: 'Catering',           icon: '🍽️', color: 'bg-red-100 text-red-700' },
  { id: 'cleaning',    label: 'Cleaning',           icon: '🧹', color: 'bg-green-100 text-green-700' },
  { id: 'borehole',    label: 'Borehole Drilling',  icon: '🌊', color: 'bg-cyan-100 text-cyan-700' },
  { id: 'shoemaking',  label: 'Shoemaking',         icon: '👟', color: 'bg-purple-100 text-purple-700' },
  { id: 'painting',    label: 'Painting',           icon: '🎨', color: 'bg-pink-100 text-pink-700' },
  { id: 'landscaping', label: 'Landscaping',        icon: '🌿', color: 'bg-emerald-100 text-emerald-700' },
  { id: 'moving',      label: 'Moving & Delivery',  icon: '📦', color: 'bg-orange-100 text-orange-700' },
  { id: 'tutoring',    label: 'Tutoring',           icon: '📚', color: 'bg-indigo-100 text-indigo-700' },
  { id: 'mechanic',    label: 'Auto Mechanic',      icon: '🚗', color: 'bg-slate-100 text-slate-700' },
  { id: 'tailoring',   label: 'Tailoring',          icon: '🧵', color: 'bg-rose-100 text-rose-700' },
  { id: 'photography', label: 'Photography',        icon: '📷', color: 'bg-violet-100 text-violet-700' },
  { id: 'masonry',     label: 'Masonry',            icon: '🧱', color: 'bg-stone-100 text-stone-700' },
  { id: 'security',    label: 'Security',           icon: '🛡️', color: 'bg-teal-100 text-teal-700' },
];

// Countries with their currencies (Ghana listed first as primary launch market)
export const COUNTRIES = [
  { code: 'GH', name: 'Ghana',          currency: 'GHS', flag: '🇬🇭', currencySymbol: 'GH₵' },
  { code: 'NG', name: 'Nigeria',        currency: 'NGN', flag: '🇳🇬', currencySymbol: '₦' },
  { code: 'KE', name: 'Kenya',          currency: 'KES', flag: '🇰🇪', currencySymbol: 'KSh' },
  { code: 'ZA', name: 'South Africa',   currency: 'ZAR', flag: '🇿🇦', currencySymbol: 'R' },
  { code: 'UG', name: 'Uganda',         currency: 'UGX', flag: '🇺🇬', currencySymbol: 'USh' },
  { code: 'TZ', name: 'Tanzania',       currency: 'TZS', flag: '🇹🇿', currencySymbol: 'TSh' },
  { code: 'ET', name: 'Ethiopia',       currency: 'ETB', flag: '🇪🇹', currencySymbol: 'Br' },
  { code: 'RW', name: 'Rwanda',         currency: 'RWF', flag: '🇷🇼', currencySymbol: 'RF' },
  { code: 'SN', name: 'Senegal',        currency: 'XOF', flag: '🇸🇳', currencySymbol: 'CFA' },
  { code: 'CI', name: "Côte d'Ivoire",  currency: 'XOF', flag: '🇨🇮', currencySymbol: 'CFA' },
  { code: 'CM', name: 'Cameroon',       currency: 'XAF', flag: '🇨🇲', currencySymbol: 'FCFA' },
  { code: 'AO', name: 'Angola',         currency: 'AOA', flag: '🇦🇴', currencySymbol: 'Kz' },
  { code: 'ZW', name: 'Zimbabwe',       currency: 'ZWL', flag: '🇿🇼', currencySymbol: 'Z$' },
  { code: 'ZM', name: 'Zambia',         currency: 'ZMW', flag: '🇿🇲', currencySymbol: 'ZK' },
  { code: 'MW', name: 'Malawi',         currency: 'MWK', flag: '🇲🇼', currencySymbol: 'MK' },
  { code: 'MZ', name: 'Mozambique',     currency: 'MZN', flag: '🇲🇿', currencySymbol: 'MT' },
  { code: 'US', name: 'United States',  currency: 'USD', flag: '🇺🇸', currencySymbol: '$' },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP', flag: '🇬🇧', currencySymbol: '£' },
  { code: 'CA', name: 'Canada',         currency: 'CAD', flag: '🇨🇦', currencySymbol: 'CA$' },
  { code: 'AU', name: 'Australia',      currency: 'AUD', flag: '🇦🇺', currencySymbol: 'A$' },
  { code: 'IN', name: 'India',          currency: 'INR', flag: '🇮🇳', currencySymbol: '₹' },
  { code: 'AE', name: 'UAE',            currency: 'AED', flag: '🇦🇪', currencySymbol: 'AED' },
];

export function getCurrencySymbol(currency = 'GHS'): string {
  const found = COUNTRIES.find((c) => c.currency.toUpperCase() === currency.toUpperCase());
  return found ? found.currencySymbol : currency;
}

export function formatMoney(amount: number, currency = 'GHS', decimals = 2): string {
  const code = (currency || 'GHS').toUpperCase();
  return `${code} ${Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'Français' },
  { code: 'sw', name: 'Swahili' },
  { code: 'ha', name: 'Hausa' },
  { code: 'yo', name: 'Yoruba' },
  { code: 'ig', name: 'Igbo' },
  { code: 'am', name: 'Amharic' },
  { code: 'ar', name: 'العربية' },
  { code: 'pt', name: 'Português' },
];

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export const PRICING_MODELS = [
  { value: 'hourly',     label: 'Per Hour' },
  { value: 'fixed',      label: 'Fixed Price' },
  { value: 'negotiable', label: 'Negotiable' },
];

