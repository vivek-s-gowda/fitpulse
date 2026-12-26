import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  CreditCard,
  Dumbbell,
  LineChart,
  QrCode,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from 'lucide-react';

interface PricingTier {
  id: 'starter' | 'growth' | 'enterprise';
  name: string;
  tagline: string;
  monthlyInr: number;
  annualMonthlyInr: number;
  setupInr: number;
  popular?: boolean;
  cta: string;
  features: string[];
}

const PRICING_TIERS: PricingTier[] = [
  {
    id: 'starter',
    name: 'Starter Gym',
    tagline: 'For single-branch gyms replacing registers & Excel.',
    monthlyInr: 2499,
    annualMonthlyInr: 1999,
    setupInr: 0,
    cta: 'Start Starter Plan',
    features: [
      'Up to 250 active members',
      'Static Printable Front-Door QR Check-In',
      'Expired-Plan Login & QR Attendance Lockout',
      'Member Mobile App (iOS & Android)',
      'Group Classes & Trainer Schedule Sync',
      'Owner Web Admin Dashboard',
    ],
  },
  {
    id: 'growth',
    name: 'Growth Studio',
    tagline: 'Best margin & automated renewals for growing gyms.',
    monthlyInr: 4999,
    annualMonthlyInr: 3999,
    setupInr: 0,
    popular: true,
    cta: 'Choose Growth (Recommended)',
    features: [
      'Up to 1,000 active members',
      'Everything in Starter, plus:',
      'Automated Daily 5-Day Expiry Push & Local Alerts',
      'Plans, UPI / Cash / Card Payments & Revenue Ledger',
      'Full-Class Waitlist & Auto-Promote Trigger',
      'AI Meal Photo Calorie Tracker + Built-in Fitness Coach',
      'Body Measurements, PRs & Class Roster Management',
    ],
  },
  {
    id: 'enterprise',
    name: 'White-Label Pro',
    tagline: 'Your own branded Play Store & App Store gym app.',
    monthlyInr: 9999,
    annualMonthlyInr: 7999,
    setupInr: 15000,
    cta: 'Launch White-Label App',
    features: [
      'Unlimited active members',
      'Everything in Growth, plus:',
      'Custom Gym App Name, Icon & Brand Colors',
      'Dedicated Android & iOS Store Builds',
      'Trainers & Front-Desk Staff Role Controls',
      'Multi-Branch Ready Architecture + Priority Onboarding',
    ],
  },
];

export const App: React.FC = () => {
  const [showcaseTab, setShowcaseTab] = useState<'member' | 'owner'>('owner');
  const [annualBilling, setAnnualBilling] = useState(true);
  const [pricingModalOpen, setPricingModalOpen] = useState(false);
  const [selectedTier, setSelectedTier] = useState<PricingTier | null>(null);

  // Interactive ROI Calculator
  const [memberCount, setMemberCount] = useState(220);
  const [avgMonthlyFee, setAvgMonthlyFee] = useState(2000);

  const roi = useMemo(() => {
    // Conservative: 5% fewer expired walk-ins + 8% better renewal rate from 5-day daily reminders
    const recoveredMonthly = Math.round(memberCount * avgMonthlyFee * 0.11);
    const platformCost = memberCount <= 250 ? 1999 : 3999;
    const netGain = Math.max(0, recoveredMonthly - platformCost);
    const multiple = Math.max(1, Math.round(recoveredMonthly / platformCost));
    return { recoveredMonthly, platformCost, netGain, multiple };
  }, [memberCount, avgMonthlyFee]);

  // Lead capture inside pricing modal
  const [gymLeadName, setGymLeadName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [cityName, setCityName] = useState('');
  const [leadSubmitted, setLeadSubmitted] = useState(false);

  const handleOpenPricing = (tier?: PricingTier) => {
    if (tier) setSelectedTier(tier);
    setLeadSubmitted(false);
    setPricingModalOpen(true);
  };

  const handleLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gymLeadName.trim() || !ownerPhone.trim()) return;
    setLeadSubmitted(true);
  };

  return (
    <div>
      {/* Navbar */}
      <header className="nav-wrap">
        <div className="container nav-inner">
          <a href="#top" className="brand">
            <span className="brand-mark">
              <Dumbbell size={18} />
            </span>
            <span>FitPulse OS</span>
          </a>

          <nav className="nav-links">
            <a href="#why">Why FitPulse OS</a>
            <a href="#platform">Platform</a>
            <a href="#roi">ROI Calculator</a>
            <a href="#pricing">Pricing</a>
          </nav>

          <div className="nav-actions">
            <button
              className="btn btn-outline-light"
              onClick={() => handleOpenPricing()}
            >
              3-Tier Pricing
            </button>
            <button
              className="btn btn-accent"
              onClick={() => handleOpenPricing(PRICING_TIERS[1])}
            >
              Book Demo <ArrowUpRight size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="top" className="hero">
        <div className="container hero-grid">
          <div>
            <div className="eyebrow">Built for Modern Gym Owners</div>
            <h1 className="hero-title">
              Stop Plan Leakage. Automate Renewals. Look Like a Top-1% Gym.
            </h1>
            <p className="hero-sub">
              Give every member a Cult-grade iOS & Android fitness app with a
              printable front-door QR, AI meal calorie tracker, and smart fitness
              coach — while your Owner Dashboard blocks expired check-ins and
              sends daily 5-day renewal alerts automatically.
            </p>
            <div className="hero-cta-row">
              <button
                className="btn btn-accent"
                onClick={() => handleOpenPricing(PRICING_TIERS[1])}
              >
                See 3-Tier Pricing <ArrowUpRight size={17} />
              </button>
              <a href="#platform" className="btn btn-light">
                Explore Platform <ArrowRight size={17} />
              </a>
            </div>
            <div className="hero-trust">
              <span>
                <Check size={15} color="#6ee7b7" /> Static Door QR Ready
              </span>
              <span>
                <Check size={15} color="#6ee7b7" /> Auto-Locks Expired Plans
              </span>
              <span>
                <Check size={15} color="#6ee7b7" /> Launch in 24 Hours
              </span>
            </div>
          </div>

          <div className="hero-card">
            <div className="hero-card-head">
              <strong>Owner Live Command Center</strong>
              <span className="live-pill">LIVE SYNC</span>
            </div>
            <div className="mock-kpis">
              <div className="mock-kpi">
                <div className="mock-kpi-lbl">Monthly Revenue</div>
                <div className="mock-kpi-val">₹4,39,800</div>
              </div>
              <div className="mock-kpi">
                <div className="mock-kpi-lbl">Expiring ≤ 5 Days</div>
                <div className="mock-kpi-val" style={{ color: '#fbbf24' }}>
                  18 Members
                </div>
              </div>
              <div className="mock-kpi">
                <div className="mock-kpi-lbl">Door QR Check-Ins</div>
                <div className="mock-kpi-val">142 Today</div>
              </div>
              <div className="mock-kpi">
                <div className="mock-kpi-lbl">Blocked Expired</div>
                <div className="mock-kpi-val" style={{ color: '#fda4af' }}>
                  6 Stopped
                </div>
              </div>
            </div>
            <div className="mock-alert">
              <Bell size={18} />
              <span>
                Automated 9:00 AM daily expiry reminder sent to 18 members
                expiring in 1–5 days.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Circular Bridge */}
      <div className="bridge-wrap">
        <a href="#why" className="bridge-circle" aria-label="Scroll to benefits">
          <ArrowUpRight size={24} />
        </a>
      </div>

      {/* KPI Strip */}
      <section className="stats-strip">
        <div className="container stats-grid">
          <div>
            <div className="stat-num">5 Days</div>
            <div className="stat-desc">
              Daily automated renewal reminders before every expiry
            </div>
          </div>
          <div>
            <div className="stat-num">100%</div>
            <div className="stat-desc">
              Door QR & login lockout for expired memberships
            </div>
          </div>
          <div>
            <div className="stat-num">24 hrs</div>
            <div className="stat-desc">
              From sign-up to your printed Door QR & live member app
            </div>
          </div>
        </div>
      </section>

      {/* Why Choose */}
      <section id="why" className="section section-soft">
        <div className="container">
          <span className="section-tag">Why Gym Owners Switch</span>
          <h2 className="section-title">
            Built to Recover Lost Revenue From Day One
          </h2>
          <p className="section-sub">
            Most gyms lose 10–15% of monthly revenue to awkward manual renewal
            chasing and expired members walking past the front desk.
          </p>

          <div className="three-grid">
            <div className="feature-card">
              <div className="feature-num">01 / ZERO LEAKAGE</div>
              <h3>Expired Plan Lockout</h3>
              <p>
                Members whose plan expired cannot sign in or mark QR attendance.
                The app politely asks them to renew at your front desk.
              </p>
            </div>
            <div className="feature-card">
              <div className="feature-num">02 / AUTO RENEWALS</div>
              <h3>5-Day Daily Reminders</h3>
              <p>
                Starting 5 days before expiry, members receive a daily push and
                on-device alert so renewals happen before they churn.
              </p>
            </div>
            <div className="feature-card">
              <div className="feature-num">03 / FRONT DOOR QR</div>
              <h3>1-Click Printable Poster</h3>
              <p>
                Print your static gym QR poster straight from the Admin Web app
                and paste it on your front door — no extra hardware needed.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Showcase */}
      <section id="platform" className="section section-dark">
        <div className="container">
          <span className="section-tag">Two Apps. One Synced Platform.</span>
          <h2 className="section-title">
            What Your Members & Staff Actually Get
          </h2>
          <p className="section-sub">
            Switch tabs to preview the Owner Web Command Center and the Member
            Mobile App included in your subscription.
          </p>

          <div className="tab-bar">
            <button
              className={`tab-btn ${showcaseTab === 'owner' ? 'active' : ''}`}
              onClick={() => setShowcaseTab('owner')}
            >
              Owner Admin Dashboard
            </button>
            <button
              className={`tab-btn ${showcaseTab === 'member' ? 'active' : ''}`}
              onClick={() => setShowcaseTab('member')}
            >
              Member Mobile App
            </button>
          </div>

          {showcaseTab === 'owner' ? (
            <div className="showcase-grid">
              <div className="dark-card">
                <Users size={22} color="#fda4af" />
                <h4>1-Click Member Onboarding</h4>
                <p>
                  Create member accounts with a temporary password; members are
                  prompted to set their own password on first login.
                </p>
              </div>
              <div className="dark-card">
                <CreditCard size={22} color="#fda4af" />
                <h4>Plans & UPI/Cash Revenue</h4>
                <p>
                  Create Monthly, Quarterly, or Annual plans, renew members in 2
                  clicks, and track every UPI, Cash, or Card payment.
                </p>
              </div>
              <div className="dark-card">
                <QrCode size={22} color="#fda4af" />
                <h4>Printable Door QR + Desk Check-In</h4>
                <p>
                  Print your front-door QR poster or check members in from the
                  front desk with live attendance history & CSV export.
                </p>
              </div>
              <div className="dark-card">
                <CalendarDays size={22} color="#fda4af" />
                <h4>Classes, Trainers & Rosters</h4>
                <p>
                  Create, edit, cancel, or delete group sessions, assign staff &
                  trainers, and inspect booked + waitlisted rosters.
                </p>
              </div>
              <div className="dark-card">
                <Bell size={22} color="#fda4af" />
                <h4>Targeted Push Broadcasts</h4>
                <p>
                  Message all members, inactive 5+ day members, or members
                  expiring within 5 days with instant push & in-app inbox.
                </p>
              </div>
              <div className="dark-card">
                <ShieldAlert size={22} color="#fda4af" />
                <h4>Role-Based Guardrails</h4>
                <p>
                  Database-enforced security separates member, trainer, front
                  desk staff, and gym owner permissions cleanly.
                </p>
              </div>
            </div>
          ) : (
            <div className="showcase-grid">
              <div className="dark-card">
                <QrCode size={22} color="#93c5fd" />
                <h4>Fast Front-Door QR Check-In</h4>
                <p>
                  Members scan your door QR in under 2 seconds to build streaks
                  and view their digital gym pass.
                </p>
              </div>
              <div className="dark-card">
                <Sparkles size={22} color="#93c5fd" />
                <h4>AI Meal Photo Calorie Tracker</h4>
                <p>
                  Snap a meal photo to log calories, protein, carbs, and daily
                  intake vs targeted burn.
                </p>
              </div>
              <div className="dark-card">
                <Dumbbell size={22} color="#93c5fd" />
                <h4>Built-In Smart Fitness Coach</h4>
                <p>
                  Instant Push/Pull/Legs splits, BMI & protein calculator,
                  high-protein Indian/global meals, and class discovery.
                </p>
              </div>
              <div className="dark-card">
                <CalendarDays size={22} color="#93c5fd" />
                <h4>Class Booking + Auto Waitlist</h4>
                <p>
                  Reserve group workouts in 1 tap; full classes offer a Waitlist
                  that auto-promotes members when a spot opens.
                </p>
              </div>
              <div className="dark-card">
                <LineChart size={22} color="#93c5fd" />
                <h4>Body Metrics, PRs & Wearables</h4>
                <p>
                  Track weight, body fat %, waist, Squat/Bench/Deadlift PRs, and
                  sync Apple Health, Health Connect, or Fitbit.
                </p>
              </div>
              <div className="dark-card">
                <Bell size={22} color="#93c5fd" />
                <h4>In-App Announcements & Alerts</h4>
                <p>
                  Gym broadcasts, workout reminders, and 5-day expiry alerts
                  keep members consistent and renewing on time.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ROI Calculator */}
      <section id="roi" className="section section-soft">
        <div className="container">
          <span className="section-tag">Gym Profit Calculator</span>
          <h2 className="section-title">
            See How Quickly FitPulse OS Pays For Itself
          </h2>
          <p className="section-sub">
            Adjust your active member count and average monthly fee to estimate
            monthly revenue recovered from stopping expired check-ins & late
            renewals.
          </p>

          <div className="roi-box">
            <div>
              <div className="slider-group">
                <div className="slider-head">
                  <span>Active Gym Members</span>
                  <span>{memberCount} members</span>
                </div>
                <input
                  className="range"
                  type="range"
                  min={50}
                  max={1000}
                  step={10}
                  value={memberCount}
                  onChange={(e) => setMemberCount(Number(e.target.value))}
                />
              </div>

              <div className="slider-group">
                <div className="slider-head">
                  <span>Average Monthly Membership Fee</span>
                  <span>₹{avgMonthlyFee.toLocaleString()}</span>
                </div>
                <input
                  className="range"
                  type="range"
                  min={800}
                  max={6000}
                  step={100}
                  value={avgMonthlyFee}
                  onChange={(e) => setAvgMonthlyFee(Number(e.target.value))}
                />
              </div>

              <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
                Even recovering just <strong>~11%</strong> of leakage & delayed
                renewals turns the software into a pure profit center.
              </p>
            </div>

            <div className="roi-result">
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)' }}>
                Estimated Monthly Revenue Recovered
              </div>
              <div className="roi-big">
                ₹{roi.recoveredMonthly.toLocaleString()} / mo
              </div>
              <div
                style={{
                  fontSize: 14,
                  color: 'rgba(255,255,255,0.78)',
                  marginBottom: 18,
                }}
              >
                Platform cost: ₹{roi.platformCost.toLocaleString()}/mo ·{' '}
                <strong>
                  Net Gain: ₹{roi.netGain.toLocaleString()}/mo ({roi.multiple}× ROI)
                </strong>
              </div>
              <button
                className="btn btn-accent"
                onClick={() => handleOpenPricing(PRICING_TIERS[1])}
              >
                Lock In Growth Plan <ArrowUpRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="section">
        <div className="container">
          <div style={{ textAlign: 'center' }}>
            <span className="section-tag">3-Tier Profitable Pricing</span>
            <h2 className="section-title">
              Feasible For Every Gym. High-Margin For Growth.
            </h2>
            <p className="section-sub" style={{ margin: '0 auto' }}>
              Start small with zero hardware costs, or launch a fully branded
              White-Label app under your gym’s own name.
            </p>

            <div className="billing-toggle">
              <button
                className={`billing-btn ${!annualBilling ? 'active' : ''}`}
                onClick={() => setAnnualBilling(false)}
              >
                Monthly Billing
              </button>
              <button
                className={`billing-btn ${annualBilling ? 'active' : ''}`}
                onClick={() => setAnnualBilling(true)}
              >
                Annual (Save 20%)
              </button>
            </div>
          </div>

          <div className="pricing-grid">
            {PRICING_TIERS.map((tier) => {
              const price = annualBilling
                ? tier.annualMonthlyInr
                : tier.monthlyInr;
              return (
                <div
                  key={tier.id}
                  className={`price-card ${tier.popular ? 'popular' : ''}`}
                >
                  {tier.popular && (
                    <div className="popular-badge">Most Popular</div>
                  )}
                  <div>
                    <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>
                      {tier.name}
                    </h3>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 13,
                        color: 'var(--muted)',
                        minHeight: 36,
                      }}
                    >
                      {tier.tagline}
                    </p>
                    <div className="price-amt">
                      ₹{price.toLocaleString()}
                      <span> / month</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {tier.setupInr > 0
                        ? `+ ₹${tier.setupInr.toLocaleString()} one-time store & branding setup`
                        : '₹0 setup fee · Cancel anytime'}
                    </div>

                    <ul className="price-list">
                      {tier.features.map((f) => (
                        <li key={f}>
                          <Check
                            size={16}
                            color="#e11d48"
                            style={{ flexShrink: 0, marginTop: 2 }}
                          />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    className={`btn ${tier.popular ? 'btn-accent' : 'btn-dark'}`}
                    onClick={() => handleOpenPricing(tier)}
                  >
                    {tier.cta} <ArrowRight size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="footer">
        <div className="container footer-inner">
          <div>
            <div className="brand" style={{ color: '#ffffff', marginBottom: 6 }}>
              <span className="brand-mark">
                <Dumbbell size={18} />
              </span>
              <span>FitPulse OS</span>
            </div>
            <div style={{ fontSize: 13 }}>
              All-in-one Gym Member App, Door QR Attendance & Owner Command
              Center.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              className="btn btn-accent"
              onClick={() => handleOpenPricing(PRICING_TIERS[1])}
            >
              Open 3-Tier Pricing Modal
            </button>
          </div>
        </div>
      </footer>

      {/* 3-Tier Pricing & Demo Modal */}
      {pricingModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setPricingModalOpen(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="section-tag">Compare & Choose Your Plan</span>
                <h2 style={{ margin: 0, fontSize: 26 }}>
                  3-Tier Gym Platform Pricing
                </h2>
              </div>
              <button
                className="close-btn"
                onClick={() => setPricingModalOpen(false)}
                aria-label="Close pricing modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="billing-toggle" style={{ marginTop: 0 }}>
              <button
                className={`billing-btn ${!annualBilling ? 'active' : ''}`}
                onClick={() => setAnnualBilling(false)}
              >
                Monthly
              </button>
              <button
                className={`billing-btn ${annualBilling ? 'active' : ''}`}
                onClick={() => setAnnualBilling(true)}
              >
                Annual (-20%)
              </button>
            </div>

            <div className="pricing-grid" style={{ marginTop: 20 }}>
              {PRICING_TIERS.map((tier) => {
                const price = annualBilling
                  ? tier.annualMonthlyInr
                  : tier.monthlyInr;
                const isSelected = selectedTier?.id === tier.id;
                return (
                  <div
                    key={tier.id}
                    className={`price-card ${tier.popular || isSelected ? 'popular' : ''}`}
                    style={{ padding: 20 }}
                  >
                    {tier.popular && (
                      <div className="popular-badge">Best Margin</div>
                    )}
                    <div>
                      <h4 style={{ margin: '0 0 4px', fontSize: 18 }}>
                        {tier.name}
                      </h4>
                      <div className="price-amt" style={{ fontSize: 28 }}>
                        ₹{price.toLocaleString()}
                        <span>/mo</span>
                      </div>
                      <ul
                        className="price-list"
                        style={{ margin: '14px 0', fontSize: 13 }}
                      >
                        {tier.features.slice(0, 5).map((f) => (
                          <li key={f}>
                            <Check size={14} color="#e11d48" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <button
                      className={`btn ${isSelected ? 'btn-accent' : 'btn-outline-dark'}`}
                      onClick={() => {
                        setSelectedTier(tier);
                        setLeadSubmitted(false);
                      }}
                    >
                      {isSelected ? 'Selected ✓' : 'Select Plan'}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Instant Demo / Onboarding Request */}
            <div
              style={{
                marginTop: 22,
                padding: 20,
                borderRadius: 16,
                background: 'var(--surface)',
              }}
            >
              {leadSubmitted ? (
                <div style={{ textAlign: 'center', padding: '8px 0' }}>
                  <h3 style={{ margin: '0 0 6px', color: '#059669' }}>
                    Demo Request Confirmed!
                  </h3>
                  <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>
                    We’ve noted <strong>{gymLeadName}</strong> ({cityName || 'India'})
                    for the{' '}
                    <strong>
                      {(selectedTier ?? PRICING_TIERS[1]).name}
                    </strong>{' '}
                    plan and will reach out on <strong>{ownerPhone}</strong>{' '}
                    within 24 hours.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleLeadSubmit}>
                  <h3 style={{ margin: '0 0 6px', fontSize: 17 }}>
                    Get Onboarded on{' '}
                    {(selectedTier ?? PRICING_TIERS[1]).name}
                  </h3>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                    Enter your gym details for a 15-minute live walkthrough and
                    your Door QR setup.
                  </p>
                  <div className="lead-form">
                    <input
                      className="input"
                      required
                      placeholder="Gym Name (e.g. IronPeak Fitness)"
                      value={gymLeadName}
                      onChange={(e) => setGymLeadName(e.target.value)}
                    />
                    <input
                      className="input"
                      required
                      placeholder="Owner WhatsApp / Phone"
                      value={ownerPhone}
                      onChange={(e) => setOwnerPhone(e.target.value)}
                    />
                    <input
                      className="input"
                      placeholder="City (e.g. Bengaluru)"
                      value={cityName}
                      onChange={(e) => setCityName(e.target.value)}
                    />
                    <button type="submit" className="btn btn-accent">
                      Request Live Demo <ArrowRight size={15} />
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
