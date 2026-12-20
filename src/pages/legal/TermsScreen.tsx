import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Shield,
  FileText,
  Scale,
  Lock,
  CreditCard,
  AlertTriangle,
  Users,
  Briefcase,
  CheckCircle2,
  Printer,
  Mail,
  Wrench,
  BookOpen,
} from 'lucide-react';
import { PageTransition } from '../../components/ui/Transitions';
import { useAuthStore } from '../../store/authStore';

interface TermsSection {
  id: string;
  number: string;
  title: string;
  summary: string;
  icon: React.ReactNode;
  content: React.ReactNode;
}

const SECTIONS: TermsSection[] = [
  {
    id: 'acceptance-eligibility',
    number: '01',
    title: 'Acceptance of Terms, Platform Scope & Eligibility',
    summary: 'Marketplace role, 18+ age requirement, and binding acceptance.',
    icon: <BookOpen className="w-4 h-4" />,
    content: (
      <div className="space-y-3">
        <p>
          Welcome to <strong>QuickFix</strong>. These Terms of Service and Conditions ("Terms") govern your access to and use of the QuickFix web application, mobile experiences, messaging tools, Showcase Feed, identity verification workflows, and Paystack-powered escrow settlement services (collectively, the "Platform").
        </p>
        <p>
          By creating an account, clicking "I Agree", submitting a quote, posting a job request, or initiating an escrow transaction, you enter into a legally binding agreement with QuickFix. If you do not agree to all of these Terms, you must not access or use the Platform.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Marketplace Intermediary:</strong> QuickFix operates a digital marketplace connecting service seekers ("Seekers" or "Clients") with independent artisans, technicians, and trade professionals ("Providers" or "Fixers"). QuickFix does not directly employ Providers and is not a general contractor.
          </li>
          <li>
            <strong>Age & Legal Capacity:</strong> You must be at least <strong>18 years old</strong> and legally capable of entering into binding contracts under the laws of the Republic of Ghana (or your applicable jurisdiction) to register or transact on QuickFix.
          </li>
          <li>
            <strong>Accurate Information:</strong> You agree to provide truthful, current, and complete information during registration and onboarding, and to keep your contact details, service areas, and payout accounts up to date.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'accounts-security',
    number: '02',
    title: 'User Accounts, Authentication & Account Standing',
    summary: 'Email & Google OAuth access, account security, and suspension rights.',
    icon: <Users className="w-4 h-4" />,
    content: (
      <div className="space-y-3">
        <p>
          You may register using an email address and password or via supported single sign-on providers such as Google OAuth. Each user may maintain only one genuine account per role unless explicitly authorized by QuickFix.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Credential Security:</strong> You are solely responsible for safeguarding your login credentials and any activity carried out under your session. Notify QuickFix immediately if you suspect unauthorized account access.
          </li>
          <li>
            <strong>Privilege Restrictions:</strong> Standard Seeker and Provider accounts cannot self-assign administrative privileges. Administrative access is strictly restricted to authorized QuickFix personnel.
          </li>
          <li>
            <strong>Suspension & Termination:</strong> QuickFix reserves the right to suspend, restrict, or terminate any account that submits falsified documents, attempts off-platform payment evasion, abuses other users, or violates these Terms.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'identity-verification',
    number: '03',
    title: 'Identity Verification (NIA Ghana Card & Phone Verification)',
    summary: 'How Provider KYC works and how ID records are safeguarded.',
    icon: <CreditCard className="w-4 h-4" />,
    content: (
      <div className="space-y-3">
        <p>
          To protect Seekers and maintain trust across the marketplace, Providers must submit valid identity verification details to earn and retain the <strong>Verified ID</strong> badge:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Ghana Card &amp; SIM Number Requirement:</strong> Providers must submit a valid National Identification Authority (NIA) Ghana Card Personal ID Number in the format <code className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-gray-800 font-mono text-[11px] text-[#0284C7] dark:text-sky-400">GHA-XXXXXXXXX-X</code> registered to their active SIM number, along with a clear photo of the card for compliance review.
          </li>
          <li>
            <strong>One Card Per Account:</strong> Each Ghana Card number may only be linked to a single Provider profile. Duplicate or shared ID submissions will be rejected automatically.
          </li>
          <li>
            <strong>Active Phone Number:</strong> Providers must supply a reachable local Ghana (<code className="font-mono text-[11px]">+233</code>) or valid international phone number so Seekers and QuickFix mediation can coordinate scheduled visits.
          </li>
          <li>
            <strong>Private Document Vault:</strong> Uploaded Ghana Card photos are stored in a private, non-public storage vault (<code className="font-mono text-[11px]">id-verifications</code>) accessible only via time-limited signed URLs to the document owner and authorized QuickFix administrators. Your Ghana Card PIN is masked on public views.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'bookings-quotes',
    number: '04',
    title: 'Job Requests, Quotes & Service Agreements',
    summary: 'Request clarity, quote validity, scope changes, and punctuality.',
    icon: <Briefcase className="w-4 h-4" />,
    content: (
      <div className="space-y-3">
        <p>
          Seekers may post public Job Requests or initiate direct Quick Book proposals inside chat with a selected Provider. Once a Seeker accepts a quote or booking proposal and funds the initial escrow deposit, a binding service agreement is formed between the Seeker and the Provider.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Transparent Pricing:</strong> Providers must state accurate labor rates, estimated duration, and whether materials are included before a Seeker funds escrow.
          </li>
          <li>
            <strong>Scope Modifications:</strong> If unforeseen site conditions require additional parts or extra work beyond the original quote, both parties must agree to the revised cost in QuickFix chat before undertaking the extra scope.
          </li>
          <li>
            <strong>Site Readiness & Access:</strong> Seekers must ensure safe, lawful access to the service location at the agreed appointment window. Providers must arrive on time with appropriate tools and safety gear.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'escrow-payments',
    number: '05',
    title: '70/30 Escrow Protection, Paystack & Provider Payouts',
    summary: '70% upfront deposit, photo proof, 30% release, 2% fee, 98% payout.',
    icon: <Shield className="w-4 h-4" />,
    content: (
      <div className="space-y-3">
        <p>
          All paid bookings on QuickFix must be routed through the QuickFix Escrow System processed via <strong>Paystack</strong> (supporting Visa/Mastercard, Mobile Money including MTN MoMo, Telecel Cash, and AT Money, as well as supported Bank Transfers):
        </p>
        <div className="rounded-2xl border border-sky-100 dark:border-gray-800 bg-sky-50/60 dark:bg-gray-800/60 p-4 space-y-2">
          <div className="flex items-start gap-2.5">
            <span className="px-2 py-0.5 rounded-full bg-[#38BDF8] text-white text-[10px] font-black shrink-0 mt-0.5">Step 1</span>
            <p className="text-xs"><strong>70% Initial Deposit:</strong> The Seeker pays 70% of the agreed job value into escrow before mobilization. Funds are verified server-side via Paystack before the job advances to <em>70% Funded</em>.</p>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="px-2 py-0.5 rounded-full bg-[#38BDF8] text-white text-[10px] font-black shrink-0 mt-0.5">Step 2</span>
            <p className="text-xs"><strong>Work Execution & Photo Proof:</strong> The Provider marks work in progress and, upon finishing, must upload clear photographic proof of the completed work to the escrow record.</p>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="px-2 py-0.5 rounded-full bg-[#38BDF8] text-white text-[10px] font-black shrink-0 mt-0.5">Step 3</span>
            <p className="text-xs"><strong>Seeker Inspection & 30% Balance:</strong> The Seeker reviews the completed work and pays the remaining 30% balance through Paystack to finalize approval.</p>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black shrink-0 mt-0.5">Step 4</span>
            <p className="text-xs"><strong>98% Provider Payout & 2% Platform Fee:</strong> Once the 30% balance is verified, QuickFix triggers settlement of <strong>98%</strong> of the total job amount to the Provider's saved Mobile Money wallet or Bank account and retains a <strong>2%</strong> platform protection & payment processing fee.</p>
          </div>
        </div>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Supported Currencies:</strong> QuickFix defaults to Ghana Cedis (<strong>GHS</strong>) and supports Paystack-compatible currencies such as <strong>NGN</strong>, <strong>ZAR</strong>, <strong>KES</strong>, and <strong>USD</strong> where enabled by the payment processor.
          </li>
          <li>
            <strong>Accurate Payout Details:</strong> Providers are responsible for saving valid Bank or Mobile Money payout details in Settings. If a transfer fails due to incorrect or missing recipient information, funds remain safely held until updated and retried.
          </li>
          <li>
            <strong>Off-Platform Bypass Warning:</strong> Paying or accepting cash off-platform after matching on QuickFix voids all Escrow Protection and dispute coverage and may result in permanent account removal.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'disputes-refunds',
    number: '06',
    title: 'Cancellations, Refunds & Dispute Resolution',
    summary: 'Escrow freeze, evidence review, and 48–72 hour mediation.',
    icon: <Scale className="w-4 h-4" />,
    content: (
      <div className="space-y-3">
        <p>
          If a disagreement arises regarding job quality, delays, no-shows, or incomplete deliverables, either the Seeker or the Provider may flag the active escrow transaction as <strong>Disputed</strong> prior to final payout release.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Automatic Fund Freeze:</strong> Opening a dispute immediately freezes any pending payout release until QuickFix Trust & Mediation reviews the case.
          </li>
          <li>
            <strong>Evidence Evaluated:</strong> Mediators inspect the original quote or Quick Book scope, in-app chat history, uploaded completion proof photographs, payment timestamps, and statements from both parties.
          </li>
          <li>
            <strong>Resolution Timeline:</strong> QuickFix aims to issue a binding escrow mediation outcome within <strong>48 to 72 business hours</strong>, either releasing funds to the Provider (for verified completion) or issuing a refund to the Seeker (for verified non-performance or material breach).
          </li>
          <li>
            <strong>Chargeback Abuse:</strong> Initiating fraudulent bank or card chargebacks after receiving verified completed service may result in immediate account suspension and collection recovery measures.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'provider-standards',
    number: '07',
    title: 'Independent Contractor Status & Workmanship Standards',
    summary: 'Independent tradespeople, licensing, safety, and honest proof.',
    icon: <Wrench className="w-4 h-4" />,
    content: (
      <div className="space-y-3">
        <p>
          Every Provider on QuickFix operates as an independent business or sole artisan. Nothing in these Terms creates an employment, partnership, agency, or joint-venture relationship between QuickFix and any Provider.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Licenses & Safety:</strong> Providers represent that they hold all skills, trade certifications, permits, and safety equipment required for regulated services (such as electrical, plumbing, borehole drilling, gas, or structural construction).
          </li>
          <li>
            <strong>Tax Obligations:</strong> Providers are solely responsible for declaring income and paying all applicable taxes, levies, and statutory contributions in their jurisdiction.
          </li>
          <li>
            <strong>Authentic Completion Proof:</strong> Completion photos must accurately depict the actual finished work at the Seeker's job site. Stock images, recycled photos from other jobs, or misleading angles constitute fraud.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'conduct-feed',
    number: '08',
    title: 'Community Conduct, Showcase Feed & Prohibited Activities',
    summary: 'Respectful communication, genuine showcase work, and zero abuse.',
    icon: <AlertTriangle className="w-4 h-4" />,
    content: (
      <div className="space-y-3">
        <p>
          QuickFix fosters a respectful, high-trust community across Direct Messages, Quotes, Reviews, and the Work Showcase Feed. You agree NOT to:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>Post stolen, AI-fabricated, or third-party work photos on the Showcase Feed claiming them as your own craftsmanship.</li>
          <li>Harass, threaten, discriminate against, or solicit off-platform payments from any Seeker or Provider.</li>
          <li>Manipulate provider ratings through fake bookings, self-reviews, or coercive review demands.</li>
          <li>Attempt to scrape user data, bypass row-level security controls, or interfere with Platform infrastructure.</li>
        </ul>
      </div>
    ),
  },
  {
    id: 'privacy-data',
    number: '09',
    title: 'Privacy, Data Protection & Security',
    summary: 'How we protect messages, profiles, Paystack refs, and Ghana Card data.',
    icon: <Lock className="w-4 h-4" />,
    content: (
      <div className="space-y-3">
        <p>
          QuickFix processes personal information responsibly in alignment with applicable data protection principles, including the Ghana Data Protection Act, 2012 (Act 843):
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Data We Collect:</strong> Account identity (name, email, avatar, role), service location (city/country), phone number, Ghana Card verification records, job requests, chat messages, showcase posts, and Paystack transaction references. QuickFix never stores your raw debit/credit card numbers or Mobile Money PINs — payment processing is handled directly by Paystack.
          </li>
          <li>
            <strong>Confidential Messaging:</strong> Direct chat messages are protected by row-level access policies so only the two conversation participants (and authorized QuickFix mediators during a formal dispute) can view them.
          </li>
          <li>
            <strong>No Sale of Personal Data:</strong> We never sell or rent user contact details, Ghana Card records, or transaction histories to third-party marketers or data brokers.
          </li>
          <li>
            <strong>Your Rights:</strong> You may update profile details anytime in Settings or request account deactivation and data export/deletion where no active escrow or unresolved dispute exists.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'liability-governing-law',
    number: '10',
    title: 'Limitation of Liability, Changes & Governing Law',
    summary: 'Liability boundaries, updates to terms, and Ghana governing law.',
    icon: <FileText className="w-4 h-4" />,
    content: (
      <div className="space-y-3">
        <p>
          While QuickFix verifies Provider Ghana Card format/submissions and safeguards escrow funds through server-side Paystack verification, QuickFix cannot physically supervise on-site service execution.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Limitation of Liability:</strong> To the maximum extent permitted by law, QuickFix's aggregate liability arising out of or related to any booking shall not exceed the total escrow platform fees retained by QuickFix for that specific transaction.
          </li>
          <li>
            <strong>Showcase Content License:</strong> By publishing photos, captions, or videos to the Showcase Feed, Providers grant QuickFix a non-exclusive, royalty-free license to display that content within the Platform for discovery and promotional previews.
          </li>
          <li>
            <strong>Amendments:</strong> QuickFix may update these Terms periodically as new features or regulatory requirements take effect. Continued use of the Platform after updated Terms are posted constitutes acceptance of the revised Terms.
          </li>
          <li>
            <strong>Governing Law:</strong> These Terms are governed by and construed in accordance with the laws of the <strong>Republic of Ghana</strong>, without regard to conflict-of-law principles.
          </li>
        </ul>
      </div>
    ),
  },
];

export default function TermsScreen() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuthStore();
  const [activeId, setActiveId] = useState(SECTIONS[0].id);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(isAuthenticated ? '/home' : '/welcome');
    }
  };

  const scrollToSection = (id: string) => {
    setActiveId(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <PageTransition>
      <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-cyan-50/70 dark:from-gray-950 dark:via-gray-950 dark:to-sky-950/20 text-gray-900 dark:text-gray-100">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 border-b border-sky-100 dark:border-gray-800 bg-white/90 dark:bg-gray-900/90 backdrop-blur-md print:hidden">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={handleBack}
                className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-gray-800 hover:bg-sky-100 dark:hover:bg-gray-700 text-[#0284C7] dark:text-sky-400 flex items-center justify-center transition shrink-0"
                aria-label="Go back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-black text-base tracking-tight text-gray-900 dark:text-white">
                    QUICK<span className="text-[#38BDF8]">FIX</span>
                  </span>
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-sky-50 dark:bg-sky-900/40 text-[#0284C7] dark:text-sky-400 border border-sky-200 dark:border-sky-800">
                    Trust & Legal Center
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                  Terms of Service, Escrow Rules & Privacy Conditions
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-sky-50 dark:hover:bg-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 transition"
              >
                <Printer className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
                <span className="hidden sm:inline">Print / PDF</span>
              </button>
              {!isAuthenticated && (
                <Link
                  to="/auth/signup"
                  className="inline-flex items-center px-3.5 py-2 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] text-white text-xs font-black shadow-sm transition"
                >
                  Create Account
                </Link>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
          {/* Hero Summary Card */}
          <div className="bg-white dark:bg-gray-900 rounded-3xl p-6 sm:p-8 border border-sky-100 dark:border-gray-800 shadow-[0_12px_40px_rgba(56,189,248,0.08)] mb-6">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 dark:bg-sky-900/30 border border-sky-200 dark:border-sky-800 text-[11px] font-extrabold text-[#0284C7] dark:text-sky-400">
                <FileText className="w-3.5 h-3.5" /> Effective December 2026 • Version 2.0
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" /> Republic of Ghana & Supported Regions
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-gray-900 dark:text-white mb-2">
              QuickFix Terms & Conditions
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 leading-relaxed max-w-3xl mb-6">
              Clear rules designed to protect both Clients and Verified Fixers — covering account eligibility, NIA Ghana Card verification, 70/30 Paystack escrow milestones, dispute mediation, and data privacy.
            </p>

            {/* 4-pillar summary strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800/60">
                <p className="text-[11px] font-black text-[#0284C7] dark:text-sky-400 uppercase tracking-wide">
                  70 / 30 Escrow Rule
                </p>
                <p className="text-xs text-gray-700 dark:text-gray-300 mt-1">
                  70% deposit before work starts; 30% released only after photo proof & inspection.
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800/60">
                <p className="text-[11px] font-black text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">
                  98% Provider Payout
                </p>
                <p className="text-xs text-gray-700 dark:text-gray-300 mt-1">
                  Providers receive 98% of job value; QuickFix retains a flat 2% protection fee.
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800/60">
                <p className="text-[11px] font-black text-indigo-700 dark:text-indigo-400 uppercase tracking-wide">
                  Ghana Card KYC
                </p>
                <p className="text-xs text-gray-700 dark:text-gray-300 mt-1">
                  Provider IDs are verified and stored in a private, access-controlled document vault.
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/60">
                <p className="text-[11px] font-black text-amber-700 dark:text-amber-400 uppercase tracking-wide">
                  48–72h Mediation
                </p>
                <p className="text-xs text-gray-700 dark:text-gray-300 mt-1">
                  Disputed escrows freeze automatically while QuickFix reviews chats & photo proof.
                </p>
              </div>
            </div>
          </div>

          {/* Mobile Quick Jump Pills */}
          <div className="lg:hidden mb-5 overflow-x-auto no-scrollbar pb-1 print:hidden">
            <div className="flex items-center gap-2 w-max">
              {SECTIONS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => scrollToSection(s.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition whitespace-nowrap ${
                    activeId === s.id
                      ? 'bg-[#38BDF8] text-white border-[#38BDF8]'
                      : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-sky-100 dark:border-gray-800'
                  }`}
                >
                  {s.number}. {s.title.split(',')[0]}
                </button>
              ))}
            </div>
          </div>

          {/* Two-column Body: Sticky TOC (Desktop) + Detailed Sections */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Sidebar Table of Contents */}
            <aside className="hidden lg:block lg:col-span-4 sticky top-22 print:hidden">
              <div className="bg-white dark:bg-gray-900 rounded-3xl p-4 border border-sky-100 dark:border-gray-800 shadow-sm">
                <p className="text-[11px] font-black uppercase tracking-wider text-gray-400 px-2 mb-2.5">
                  Table of Contents
                </p>
                <nav className="space-y-1">
                  {SECTIONS.map((s) => {
                    const isActive = activeId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => scrollToSection(s.id)}
                        className={`w-full text-left px-3 py-2.5 rounded-2xl transition flex items-start gap-2.5 ${
                          isActive
                            ? 'bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400'
                            : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800/70'
                        }`}
                      >
                        <span className="text-[10px] font-black mt-0.5 shrink-0 opacity-80">
                          {s.number}
                        </span>
                        <span className="text-xs font-bold leading-snug">{s.title}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            </aside>

            {/* Detailed Terms Sections */}
            <div className="lg:col-span-8 space-y-5">
              {SECTIONS.map((section) => (
                <section
                  key={section.id}
                  id={section.id}
                  onMouseEnter={() => setActiveId(section.id)}
                  className="scroll-mt-24 bg-white dark:bg-gray-900 rounded-3xl p-5 sm:p-7 border border-sky-100 dark:border-gray-800 shadow-sm"
                >
                  <div className="flex items-start gap-3.5 mb-4 pb-3.5 border-b border-sky-50 dark:border-gray-800">
                    <div className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-sky-900/30 text-[#0284C7] dark:text-sky-400 flex items-center justify-center shrink-0">
                      {section.icon}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black uppercase tracking-widest text-[#0284C7] dark:text-sky-400">
                          Section {section.number}
                        </span>
                      </div>
                      <h2 className="text-base sm:text-lg font-black text-gray-900 dark:text-white leading-snug">
                        {section.title}
                      </h2>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                        {section.summary}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs sm:text-[13px] text-gray-600 dark:text-gray-300 leading-relaxed">
                    {section.content}
                  </div>
                </section>
              ))}

              {/* Support & Contact Card */}
              <div className="bg-gradient-to-br from-sky-500 to-[#0284C7] text-white rounded-3xl p-6 sm:p-7 shadow-lg shadow-sky-200/60 dark:shadow-none">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider bg-white/20 px-2.5 py-1 rounded-full mb-2">
                      <Mail className="w-3 h-3" /> Legal & Mediation Support
                    </span>
                    <h3 className="text-lg font-black">Questions about these Terms or an Escrow?</h3>
                    <p className="text-xs text-sky-50/90 mt-1 max-w-lg leading-relaxed">
                      If you need help with an active dispute, account verification, or privacy request, reach our Trust & Safety team via in-app support or email <span className="font-bold underline">support@quickfix.app</span>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleBack}
                    className="px-5 py-3 rounded-2xl bg-white text-[#0284C7] font-black text-xs shadow-sm hover:bg-sky-50 transition shrink-0 print:hidden"
                  >
                    {isAuthenticated ? 'Return to QuickFix' : 'Back to QuickFix'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>

        <footer className="py-6 border-t border-sky-100 dark:border-gray-800 text-center text-xs text-gray-400 mt-6">
          QUICKFIX © 2026 • Service Marketplace & Escrow Protection Policy
        </footer>
      </div>
    </PageTransition>
  );
}
