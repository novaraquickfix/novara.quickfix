import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, Link } from 'react-router-dom';
import { PageTransition } from '../../components/ui/Transitions';
import { Button } from '../../components/ui/Button';
import {
  Wrench, Sparkles, ShieldCheck, MapPin, ArrowRight,
  UserCheck, Briefcase, Star, Globe, CheckCircle2, Users
} from 'lucide-react';
import { SERVICE_CATEGORIES } from '../../lib/constants';
import { BannerSlider, SLIDES as BANNER_SLIDES } from '../../components/ui/BannerSlider';

// Round map vector illustration
function RoundMapIllustration() {
  return (
    <svg viewBox="0 0 320 240" fill="none" className="w-full max-w-[280px] mx-auto drop-shadow-sm">
      {/* Background Soft Circles */}
      <circle cx="160" cy="120" r="105" fill="#F0F9FF" />
      <circle cx="160" cy="120" r="80" fill="#E0F2FE" />
      
      {/* Globe Outer Circle */}
      <circle cx="160" cy="120" r="72" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="2.5" />
      <ellipse cx="160" cy="120" rx="42" ry="72" stroke="#BAE6FD" strokeWidth="1.8" strokeDasharray="4 4" />
      <line x1="88" y1="120" x2="232" y2="120" stroke="#BAE6FD" strokeWidth="1.8" strokeDasharray="4 4" />
      <line x1="160" y1="48" x2="160" y2="192" stroke="#BAE6FD" strokeWidth="1.8" strokeDasharray="4 4" />
      
      {/* Location Pin Center */}
      <g transform="translate(142, 75)">
        <path d="M18 0 C8 0 0 8 0 18 C0 31.5 18 48 18 48 C18 48 36 31.5 36 18 C36 8 28 0 18 0 Z" fill="#38BDF8" />
        <circle cx="18" cy="18" r="8" fill="#FFFFFF" />
      </g>

      {/* Floating Badges */}
      <g transform="translate(45, 95)">
        <rect width="52" height="26" rx="8" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.5" />
        <text x="26" y="17" fontSize="11" fontWeight="bold" fill="#0284C7" textAnchor="middle">₦ NGN</text>
      </g>

      <g transform="translate(225, 95)">
        <rect width="52" height="26" rx="8" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.5" />
        <text x="26" y="17" fontSize="11" fontWeight="bold" fill="#0284C7" textAnchor="middle">$ USD</text>
      </g>

      <g transform="translate(134, 172)">
        <rect width="52" height="26" rx="8" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.5" />
        <text x="26" y="17" fontSize="11" fontWeight="bold" fill="#0284C7" textAnchor="middle">GH₵</text>
      </g>

      {/* Floating Check Badge */}
      <g transform="translate(210, 48)">
        <circle cx="15" cy="15" r="15" fill="#10B981" />
        <path d="M10 15 L14 19 L21 11" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* Floating Wrench Badge */}
      <g transform="translate(68, 52)">
        <circle cx="15" cy="15" r="15" fill="#0EA5E9" />
        <path d="M11 19 L15 15 L17 11 C18 9 20 9 21 10 C22 11 22 13 20 14 L16 16 L12 20 Z" fill="#FFFFFF" />
      </g>
    </svg>
  );
}

export default function WelcomeScreen() {
  const navigate = useNavigate();
  const [activeCategoryPreview, setActiveCategoryPreview] = useState('plumbing');

  return (
    <PageTransition>
      <div className="min-h-screen bg-white flex flex-col justify-between">
        {/* Top Navbar */}
        <header className="border-b border-sky-100 bg-white/95 sticky top-0 z-30 backdrop-blur-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#38BDF8] flex items-center justify-center shadow-md shadow-sky-200">
                <Wrench className="w-6 h-6 text-white" />
              </div>
              <div>
                <span className="font-black text-2xl tracking-tight text-gray-900">
                  QUICK<span className="text-[#38BDF8]">FIX</span>
                </span>
                <span className="hidden sm:inline-block ml-2 text-[10px] uppercase font-bold tracking-widest text-[#0EA5E9] bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200">
                  Service Marketplace
                </span>
              </div>
            </div>

            <nav className="flex items-center gap-3" aria-label="Primary navigation">
              <Link
                to="/feed"
                className="hidden md:inline-flex text-xs font-bold text-gray-600 hover:text-[#0284C7] px-3 py-2 rounded-xl hover:bg-sky-50 transition"
              >
                Work Showcase
              </Link>
              <Link
                to="/search"
                className="hidden md:inline-flex text-xs font-bold text-gray-600 hover:text-[#0284C7] px-3 py-2 rounded-xl hover:bg-sky-50 transition"
              >
                Find Fixers
              </Link>
              <Link
                to="/auth/login"
                className="text-xs font-bold text-gray-700 hover:text-[#0284C7] px-4 py-2 rounded-2xl bg-sky-50 border border-sky-200 hover:bg-sky-100 transition"
              >
                Sign In
              </Link>
              <Link
                to="/feed"
                className="hidden sm:inline-flex text-xs font-bold text-white px-5 py-2.5 rounded-2xl bg-[#38BDF8] hover:bg-[#0EA5E9] shadow-md shadow-sky-200 transition"
              >
                Get Started
              </Link>
            </nav>
          </div>
        </header>

        {/* ============================================================== */}
        {/* MOBILE VIEW (lg:hidden) - Clean Flow with Round Map & Direct CTA */}
        {/* ============================================================== */}
        <div className="lg:hidden flex-1 flex flex-col justify-between px-6 py-8 max-w-md mx-auto w-full">
          {/* Round Map Graphic Section */}
          <div className="flex-1 flex flex-col items-center justify-center text-center my-auto">
            <div className="mb-4">
              <RoundMapIllustration />
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-xs font-bold text-[#0284C7] mb-3">
              <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" /> Worldwide Service Network
            </span>

            <h1 className="text-2xl font-black text-gray-900 tracking-tight leading-snug mb-2">
              Find Verified Plumbers, Mechanics &amp; Artisans Worldwide
            </h1>

            <p className="text-gray-500 text-xs leading-relaxed max-w-xs mb-4">
              QuickFix (Novara QuickFix) connects you with ID-verified plumbers, borehole drillers, electricians, carpenters, mechanics &amp; caterers across Africa, UK, US, Canada &amp; beyond.
            </p>
          </div>

          {/* Bottom Actions - Straight to Sign Up or Login */}
          <div className="space-y-3 pt-4">
            <Button
              fullWidth
              size="lg"
              onClick={() => navigate('/feed')}
              rightIcon={<ArrowRight className="w-5 h-5" />}
              className="bg-[#38BDF8] hover:bg-[#0EA5E9] text-white font-black text-base py-4 shadow-lg shadow-sky-200"
            >
              Get Started
            </Button>

            <Button
              variant="secondary"
              fullWidth
              size="lg"
              onClick={() => navigate('/auth/login')}
              className="text-xs font-bold text-[#0284C7] border-2 border-sky-200 hover:bg-sky-50 py-3.5"
            >
              I Already Have an Account
            </Button>
          </div>
        </div>

        {/* ============================================================== */}
        {/* DESKTOP VIEW (hidden lg:grid) - 2-Column Split Layout */}
        {/* ============================================================== */}
        <div className="hidden lg:block max-w-7xl mx-auto px-8 py-12 flex-1 w-full">
          <div className="grid grid-cols-12 gap-12 items-center">
            
            {/* Left 7 Columns */}
            <div className="col-span-7 flex flex-col justify-center">
              <div className="flex items-center gap-2 mb-4">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-sky-50 border border-sky-200 text-xs font-extrabold text-[#0284C7]">
                  <Sparkles className="w-4 h-4 text-[#38BDF8]" />
                  Worldwide Services
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-green-700 bg-green-50 px-3 py-1 rounded-full border border-green-200">
                  <ShieldCheck className="w-3.5 h-3.5" /> 100% ID-Verified Pros
                </span>
              </div>

              <h1 className="text-4xl lg:text-5xl font-black text-gray-900 tracking-tight leading-[1.15] mb-4">
                Find Verified Artisans &amp; Fixers Worldwide
              </h1>

              <p className="text-base text-gray-600 leading-relaxed mb-6 max-w-xl">
                Hire ID-verified plumbers, electricians, borehole drillers, carpenters, auto mechanics, painters, cleaners &amp; caterers across Ghana, Nigeria, Kenya, South Africa, UK, US, Canada &amp; UAE — backed by 70/30 Paystack escrow protection.
              </p>

              {/* Popular Trade Categories — Synced Banner Slideshow */}
              <div className="mb-8">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                    Popular Trade Categories
                  </span>
                  <span className="text-[11px] font-bold text-[#0284C7] bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-100">
                    {SERVICE_CATEGORIES.length}+ Trades Available
                  </span>
                </div>

                {/* Clickable trade pills synced to banner slides */}
                <div className="flex flex-wrap gap-2 mb-3.5">
                  {BANNER_SLIDES.map((s) => {
                    const isActive = activeCategoryPreview === s.categoryId;
                    return (
                      <button
                        key={s.categoryId}
                        type="button"
                        onClick={() => setActiveCategoryPreview(s.categoryId)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                          isActive
                            ? 'bg-[#38BDF8] text-white border-[#38BDF8] shadow-sm shadow-sky-200'
                            : 'bg-white text-gray-700 border-sky-100 hover:border-sky-300 hover:bg-sky-50/60'
                        }`}
                      >
                        {s.categoryLabel}
                      </button>
                    );
                  })}
                </div>

                {/* Auto-sliding banner images from public/banner */}
                <BannerSlider
                  activeCategoryId={activeCategoryPreview}
                  onSlideChange={(catId) => setActiveCategoryPreview(catId)}
                  onPostRequest={() => navigate('/feed')}
                  heightClassName="h-[250px] xl:h-[275px]"
                />
              </div>

              {/* Stats Row */}
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-sky-100">
                <div className="p-3.5 rounded-2xl bg-sky-50/50 border border-sky-100">
                  <div className="flex items-center gap-1.5 text-[#0284C7] font-black text-lg">
                    <Users className="w-4 h-4" />
                    <span>12,450+</span>
                  </div>
                  <span className="text-xs font-medium text-gray-500">Registered Artisans</span>
                </div>

                <div className="p-3.5 rounded-2xl bg-sky-50/50 border border-sky-100">
                  <div className="flex items-center gap-1.5 text-[#0284C7] font-black text-lg">
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    <span>98,000+</span>
                  </div>
                  <span className="text-xs font-medium text-gray-500">Service Bookings</span>
                </div>

                <div className="p-3.5 rounded-2xl bg-sky-50/50 border border-sky-100">
                  <div className="flex items-center gap-1.5 text-amber-500 font-black text-lg">
                    <Star className="w-4 h-4 fill-amber-400" />
                    <span>99.4%</span>
                  </div>
                  <span className="text-xs font-medium text-gray-500">Satisfaction Rate</span>
                </div>
              </div>
            </div>

            {/* Right 5 Columns (Elevated Card) */}
            <div className="col-span-5">
              <div className="bg-white rounded-4xl p-8 border border-sky-100 shadow-[0_12px_40px_rgba(56,189,248,0.12)]">
                <div className="mb-6">
                  <RoundMapIllustration />
                  <h2 className="text-2xl font-black text-gray-900 tracking-tight text-center mt-2">
                    Connect with Top Fixers
                  </h2>
                  <p className="text-xs text-gray-500 text-center mt-1">
                    Post your job to receive free competitive quotes or register your skills.
                  </p>
                </div>

                <div className="space-y-3 mb-6">
                  <Button
                    fullWidth
                    size="lg"
                    onClick={() => navigate('/feed')}
                    rightIcon={<ArrowRight className="w-5 h-5" />}
                    className="bg-[#38BDF8] hover:bg-[#0EA5E9] text-white font-black text-base py-4 shadow-lg shadow-sky-200"
                  >
                    Get Started Free
                  </Button>

                  <Button
                    variant="secondary"
                    fullWidth
                    size="lg"
                    onClick={() => navigate('/auth/login')}
                    className="text-xs font-bold text-[#0284C7] border-2 border-sky-200 hover:bg-sky-50 py-3.5"
                  >
                    Sign In
                  </Button>
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* Popular Searches, Worldwide Cities Covered & Visible FAQ (Helps Visitors & Google Discovery) */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-sky-100 bg-sky-50/20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-6 space-y-5">
              <div>
                <h2 className="text-base font-black text-gray-900 mb-2">
                  Popular Service Searches on Novara QuickFix
                </h2>
                <p className="text-xs text-gray-500 mb-3">
                  Jump directly to verified trade specialists and real work showcases worldwide:
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: 'Emergency Plumber Near Me', q: 'Plumbing' },
                    { label: 'Borehole & Well Drilling', q: 'Borehole' },
                    { label: 'Certified Electrician', q: 'Electrical' },
                    { label: 'Auto Mechanic & Diagnostics', q: 'Mechanic' },
                    { label: 'Carpenter & Furniture Maker', q: 'Carpentry' },
                    { label: 'House Painting & Finishing', q: 'Painting' },
                    { label: 'Event & Wedding Catering', q: 'Catering' },
                    { label: 'Home & Office Cleaning', q: 'Cleaning' },
                    { label: 'Masonry, Tiling & Building', q: 'Masonry' },
                    { label: 'Landscaping & Lawn Care', q: 'Landscaping' },
                    { label: 'Moving & Delivery Movers', q: 'Moving' },
                    { label: 'Custom Tailoring & Fashion', q: 'Tailoring' },
                    { label: 'CCTV & Home Security', q: 'Security' },
                    { label: 'Event Photography', q: 'Photography' },
                    { label: 'Private Home Tutor', q: 'Tutoring' },
                    { label: 'Shoe Repair & Shoemaker', q: 'Shoemaking' },
                    { label: 'Fix Leaking Pipe & Taps', q: 'Plumbing' },
                    { label: 'House Wiring & Faults', q: 'Electrical' },
                    { label: 'Hire Skilled Handyman', q: '' },
                  ].map((item) => (
                    <Link
                      key={item.label}
                      to={`/search?q=${encodeURIComponent(item.q)}`}
                      className="px-3 py-1.5 rounded-full bg-white border border-sky-200 text-xs font-semibold text-[#0284C7] hover:bg-sky-50 transition"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-gray-500 mb-2">
                  What People Use Novara QuickFix For
                </h3>
                <p className="text-xs text-gray-600 leading-relaxed mb-4">
                  Book skilled tradespeople and local service providers online — whether you need an emergency plumber to fix a leaking pipe, a licensed electrician for house wiring, borehole &amp; water pump drilling, a mobile auto mechanic, furniture carpentry, house painting, tiling &amp; masonry, deep cleaning, moving &amp; delivery, catering, tailoring, tutoring, or CCTV security installation.
                </p>
                <h3 className="text-xs font-black uppercase tracking-wider text-gray-500 mb-2">
                  Regions &amp; Major Cities Served Worldwide
                </h3>
                <p className="text-xs text-gray-600 leading-relaxed">
                  Accra · Kumasi · Tema · Takoradi · Lagos · Abuja · Nairobi · Mombasa · Johannesburg · Cape Town · Kampala · Dar es Salaam · Kigali · Dakar · London · New York · Toronto · Sydney · Dubai — supporting GHS, NGN, KES, ZAR, USD, GBP, CAD, AUD &amp; AED.
                </p>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-3">
              <h2 className="text-base font-black text-gray-900">
                Frequently Asked Questions
              </h2>
              <div className="p-4 rounded-2xl bg-white border border-sky-100">
                <h3 className="text-xs font-extrabold text-gray-900">
                  How does QuickFix 70/30 Escrow Protection work?
                </h3>
                <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                  Clients pay a 70% initial deposit via Paystack (MTN MoMo, Telecel Cash, AT Money, or Visa/Mastercard) into escrow before work starts. The artisan uploads completion photos, and the final 30% is released only after inspection.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-white border border-sky-100">
                <h3 className="text-xs font-extrabold text-gray-900">
                  How are service providers verified on Novara QuickFix?
                </h3>
                <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                  Every service provider completes both Personal and Business onboarding with an active phone number and verified national ID (such as NIA Ghana Card &amp; photo), which QuickFix Admin reviews before granting the Verified ID badge.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Structured Footer with Sitelinks */}
        <footer className="py-5 px-4 border-t border-sky-100 bg-sky-50/30 text-center text-xs text-gray-500">
          <nav className="max-w-5xl mx-auto flex flex-wrap items-center justify-center gap-x-5 gap-y-2 mb-2 font-semibold" aria-label="Footer sitelinks">
            <Link to="/feed" className="text-gray-600 hover:text-[#0284C7] hover:underline">
              Work Showcase
            </Link>
            <Link to="/search" className="text-gray-600 hover:text-[#0284C7] hover:underline">
              Find Verified Artisans
            </Link>
            <Link to="/auth/signup" className="text-gray-600 hover:text-[#0284C7] hover:underline">
              Register as Client or Fixer
            </Link>
            <Link to="/auth/login" className="text-gray-600 hover:text-[#0284C7] hover:underline">
              Sign In
            </Link>
            <Link to="/terms" className="text-[#0284C7] hover:underline">
              Terms &amp; 70/30 Escrow Policy
            </Link>
          </nav>
          <p className="text-[11px] text-gray-400">
            QUICKFIX © 2026 • Verified Trade &amp; Service Marketplace
          </p>
        </footer>
      </div>
    </PageTransition>
  );
}
