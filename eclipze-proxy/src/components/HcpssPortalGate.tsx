import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Lock, RefreshCw, ShieldCheck, X } from 'lucide-react';

export const HCPSS_FAVICON_DATA_URI = '/assets/hcpss/hcpss-badge.png';
export const HCPSS_TAB_TITLE = 'hcpss.me';

interface HcpssAppCard {
  id: string;
  name: string;
  subtitle?: string;
  subnote?: string;
  domain: string;
  icon: React.ReactNode;
}

interface HcpssSection {
  heading?: string;
  cards: HcpssAppCard[];
}

function PortalLogoImg({ src, alt }: { src: string; alt: string }) {
  return (
    <img
      src={src}
      alt={alt}
      className="w-[50px] h-[50px] object-contain shrink-0 select-none"
      draggable={false}
    />
  );
}

function HcpssBadgeLogo({ size = 46 }: { size?: number }) {
  return (
    <img
      src="/assets/hcpss/hcpss-badge.png"
      alt="Howard County Public School System"
      style={{ width: size, height: size }}
      className="object-contain shrink-0 select-none"
      draggable={false}
    />
  );
}

function HcpssWordmark() {
  return (
    <svg
      viewBox="0 0 210 50"
      className="w-[156px] h-[38px] text-[#555555]"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="hcpss.me"
    >
      <path d="M10 6V34M10 20C13 14.5 21 14.5 23 20V34" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M44 18.5C39 14.5 31 16.5 30 24.5C29 32.5 36 36.5 44 32.5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M53 16.5V45.5M53 19.5C57 14.5 66 15.5 67 23.5C68 31.5 59 36.5 53 32.5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M87 17.5C83 14.5 75 15.5 75 20.5C75 25.5 88 24.5 88 30.5C88 35.5 79 36.5 74 32.5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M108 17.5C104 14.5 96 15.5 96 20.5C96 25.5 109 24.5 109 30.5C109 35.5 100 36.5 95 32.5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="118" cy="33.2" r="2" fill="currentColor" />
      <path d="M128 34V17.5M128 20.5C131 14.5 139 14.5 141 20.5V34M141 20.5C144 14.5 152 14.5 154 20.5V34" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M164 24.5H179C179 17.5 172 14.5 167 16.5C162 19.5 161 28.5 166 33.5C171 36.5 177 34.5 180 31.5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const PORTAL_SECTIONS: HcpssSection[] = [
  {
    cards: [
      {
        id: 'canvas',
        name: 'Canvas',
        subtitle: 'Learning Management',
        domain: 'hcpss.instructure.com',
        icon: <PortalLogoImg src="/assets/hcpss/canvas.png" alt="Canvas" />,
      },
      {
        id: 'synergy',
        name: 'Synergy',
        subtitle: 'Student Information',
        domain: 'hcpss.me/synergy',
        icon: <PortalLogoImg src="/assets/hcpss/synergy.png" alt="Synergy" />,
      },
      {
        id: 'gsuite',
        name: 'G Suite',
        subtitle: 'Collaboration & Productivity',
        domain: 'drive.google.com',
        icon: <PortalLogoImg src="/assets/hcpss/gsuite.png" alt="G Suite" />,
      },
      {
        id: 'office365',
        name: 'Office 365',
        subtitle: 'Sign in with your HCPSS email address & password',
        domain: 'portal.office.com',
        icon: <PortalLogoImg src="/assets/hcpss/office365.png" alt="Office 365" />,
      },
      {
        id: 'wevideo',
        name: 'WeVideo',
        subtitle: 'Video Production',
        domain: 'wevideo.com',
        icon: <PortalLogoImg src="/assets/hcpss/wevideo.png" alt="WeVideo" />,
      },
      {
        id: 'mackinvia',
        name: 'MackinVIA',
        subtitle: 'eBooks & Databases',
        domain: 'hcpss.mackinvia.com',
        icon: <PortalLogoImg src="/assets/hcpss/mackinvia.png" alt="MackinVIA" />,
      },
      {
        id: 'hclibrary',
        name: 'HC Library',
        subtitle: 'Stream.Download.Learn',
        domain: 'hclibrary.org',
        icon: <PortalLogoImg src="/assets/hcpss/hclibrary.png" alt="HC Library" />,
      },
      {
        id: 'pac',
        name: 'PAC',
        subtitle: 'HCPSS Media Center Catalog',
        domain: 'pac.hcpss.org',
        icon: <PortalLogoImg src="/assets/hcpss/pac.png" alt="PAC" />,
      },
      {
        id: 'clever',
        name: 'Clever',
        subtitle: 'More Apps',
        domain: 'clever.com/in/hcpss',
        icon: <PortalLogoImg src="/assets/hcpss/clever.png" alt="Clever" />,
      },
      {
        id: 'googlemeet',
        name: 'Google Meet',
        subtitle: 'Distance Learning',
        domain: 'meet.google.com',
        icon: <PortalLogoImg src="/assets/hcpss/googlemeet.png" alt="Google Meet" />,
      },
      {
        id: 'adobeexpress',
        name: 'Adobe Express',
        subnote: '(Student link)',
        subtitle: 'Visual Information',
        domain: 'new.express.adobe.com',
        icon: <PortalLogoImg src="/assets/hcpss/adobeexpress.png" alt="Adobe Express" />,
      },
    ],
  },
  {
    heading: 'Elementary',
    cards: [
      {
        id: 'typingagent',
        name: 'Typing Agent',
        subtitle: 'Keyboarding Software',
        domain: 'hcpss.typingagent.com',
        icon: <PortalLogoImg src="/assets/hcpss/typingagent.png" alt="Typing Agent" />,
      },
      {
        id: 'wixie',
        name: 'Wixie',
        subtitle: 'Publishing & Creativity',
        domain: 'hcpss.wixie.com',
        icon: <PortalLogoImg src="/assets/hcpss/wixie.png" alt="Wixie" />,
      },
    ],
  },
  {
    heading: 'Middle & High',
    cards: [
      {
        id: 'naviance',
        name: 'Naviance',
        subtitle: 'College and Career Planning',
        domain: 'student.naviance.com/hcpss',
        icon: <PortalLogoImg src="/assets/hcpss/naviance.png" alt="Naviance" />,
      },
      {
        id: 'office365email',
        name: 'Office 365 Email',
        subtitle: 'Sign in with your HCPSS email address & password',
        domain: 'outlook.office.com',
        icon: <PortalLogoImg src="/assets/hcpss/office365email.png" alt="Office 365 Email" />,
      },
    ],
  },
  {
    heading: 'Students & Staff',
    cards: [
      {
        id: 'changepass',
        name: 'Change Password',
        domain: 'selfservice.hcpss.org',
        icon: <PortalLogoImg src="/assets/hcpss/padlock.png" alt="Change Password" />,
      },
      {
        id: 'forgotpass',
        name: 'Forgot Password or Username',
        domain: 'selfservice.hcpss.org/recovery',
        icon: <PortalLogoImg src="/assets/hcpss/padlock.png" alt="Forgot Password or Username" />,
      },
    ],
  },
  {
    heading: 'Guides',
    cards: [
      {
        id: 'guide-selfservice',
        name: 'Account Self-Service',
        subtitle: 'Forgot Username or Password',
        domain: 'hcpss.org/account-self-service',
        icon: <PortalLogoImg src="/assets/hcpss/guide.png" alt="Account Self-Service" />,
      },
      {
        id: 'guide-wifi',
        name: 'Connecting Chromebook to Wi-Fi',
        domain: 'hcpss.org/chromebook-wifi',
        icon: <PortalLogoImg src="/assets/hcpss/guide.png" alt="Connecting Chromebook to Wi-Fi" />,
      },
      {
        id: 'guide-tech',
        name: 'Student Technology Resources',
        subtitle: 'Guides and resources on Canvas',
        domain: 'hcpss.instructure.com/guides',
        icon: <PortalLogoImg src="/assets/hcpss/guide.png" alt="Student Technology Resources" />,
      },
    ],
  },
];

interface HcpssPortalGateProps {
  onVerified: () => void;
}

export function HcpssPortalGate({ onVerified }: HcpssPortalGateProps) {
  const [selectedApp, setSelectedApp] = useState<HcpssAppCard | null>(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [ssoUsername, setSsoUsername] = useState('');
  const [ssoPassword, setSsoPassword] = useState('');
  const [ssoMessage, setSsoMessage] = useState<string | null>(null);

  // Balanced unlock trigger: 'C' key or 6 clicks on the HCPSS emblem
  const [clickCount, setClickCount] = useState(0);
  const [verifyOpen, setVerifyOpen] = useState(false);

  // Interactive human verification challenge state
  const [verifyStep, setVerifyStep] = useState<'checkbox' | 'checking' | 'challenge' | 'passed'>('checkbox');
  const [sliderValue, setSliderValue] = useState(12);
  const [targetValue, setTargetValue] = useState(76);
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const clickResetRef = useRef<number | null>(null);
  const gateRootRef = useRef<HTMLDivElement | null>(null);

  const openVerificationGate = useCallback(() => {
    setClickCount(0);
    setSelectedApp(null);
    setPolicyOpen(false);
    setVerifyStep('checkbox');
    setSliderValue(12);
    setTargetValue(62 + Math.floor(Math.random() * 24));
    setChallengeError(null);
    setVerifyOpen(true);
  }, []);

  useEffect(() => {
    gateRootRef.current?.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key.toLowerCase() === 'c' || e.code === 'KeyC')) {
        e.preventDefault();
        openVerificationGate();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [openVerificationGate]);

  const handleEmblemClick = useCallback(() => {
    if (clickResetRef.current) {
      window.clearTimeout(clickResetRef.current);
    }
    setClickCount((prev) => {
      const next = prev + 1;
      if (next >= 6) {
        window.setTimeout(() => openVerificationGate(), 60);
        return 0;
      }
      clickResetRef.current = window.setTimeout(() => setClickCount(0), 6000);
      return next;
    });
  }, [openVerificationGate]);

  const handleCheckboxClick = () => {
    if (verifyStep !== 'checkbox') return;
    setVerifyStep('checking');
    window.setTimeout(() => {
      setVerifyStep('challenge');
    }, 500);
  };

  const evaluateSliderVerification = (val: number) => {
    if (Math.abs(val - targetValue) <= 7) {
      setChallengeError(null);
      setSliderValue(targetValue);
      setVerifyStep('passed');
      window.setTimeout(() => {
        onVerified();
      }, 650);
    } else {
      setChallengeError('Please slide the verification shield into the highlighted slot.');
    }
  };

  const resetChallengeTarget = () => {
    setSliderValue(10);
    setTargetValue(58 + Math.floor(Math.random() * 28));
    setChallengeError(null);
  };

  const topSectionCards = PORTAL_SECTIONS[0]?.cards || [];
  const featuredTopCards = topSectionCards.slice(0, 2); // Canvas, Synergy
  const mainGridCards = topSectionCards.slice(2); // G Suite through Adobe Express
  const lowerSections = PORTAL_SECTIONS.slice(1);

  return (
    <div
      ref={gateRootRef}
      tabIndex={-1}
      className="font-hcpss min-h-screen bg-white text-[#111111] flex flex-col outline-none"
    >
      {/* Top blue strip (desktop) + white emblem header + medium gray band matching hcpss.me */}
      <header className="bg-white">
        <div className="hidden md:block h-[11px] w-full bg-[#1682c4]" />
        <div className="max-w-[940px] mx-auto px-3 sm:px-4 py-2 flex items-center gap-3">
          <button
            type="button"
            onClick={handleEmblemClick}
            className="shrink-0 bg-white focus:outline-none hover:opacity-95 transition-opacity"
            title="Howard County Public School System"
          >
            <HcpssBadgeLogo size={46} />
          </button>

          <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
            <h1 className="text-[20px] sm:text-[21px] font-light text-[#555555] leading-tight">
              Howard County Public School System
            </h1>
            {clickCount > 0 && clickCount < 6 && (
              <span className="text-[11px] font-mono text-slate-400 shrink-0">{clickCount}/6</span>
            )}
          </div>
        </div>
        <div className="h-4 md:h-[22px] w-full bg-[#989898]" />
      </header>

      {/* Main Centered hcpss.me Grid */}
      <main className="flex-1 w-full max-w-[940px] mx-auto px-2.5 sm:px-4 pt-2.5 sm:pt-3 pb-10 sm:pb-12">
        {/* Mobile Unified Stack: Canvas through Adobe Express + Lower Sub-Sections */}
        <div className="md:hidden space-y-5">
          <section className="grid grid-cols-1 gap-2.5">
            {topSectionCards.map((app) => (
              <button
                key={`mob-${app.id}`}
                type="button"
                onClick={() => {
                  setSelectedApp(app);
                  setSsoMessage(null);
                }}
                className="w-full min-h-[76px] text-left bg-white border border-[#d4d4d4] hover:border-[#b5b5b5] rounded-[4px] px-3.5 py-2.5 shadow-[0_1px_1px_rgba(0,0,0,0.03)] transition-all flex items-center gap-3.5"
              >
                {app.icon}
                <div className="min-w-0">
                  <div className="text-[17.5px] font-semibold text-[#000000] leading-[1.2]">{app.name}</div>
                  {app.subnote && (
                    <div className="text-[12.5px] font-normal text-[#111111] leading-[1.3]">{app.subnote}</div>
                  )}
                  {app.subtitle && (
                    <div className="text-[12.5px] font-normal text-[#111111] mt-0.5 leading-[1.3]">{app.subtitle}</div>
                  )}
                </div>
              </button>
            ))}
          </section>

          {lowerSections.map((section) => (
            <section key={`mob-${section.heading}`} className="space-y-2">
              {section.heading && (
                <h2 className="text-[19px] font-semibold text-[#000000] pt-1 pb-0.5">
                  {section.heading}
                </h2>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {section.cards.map((app) => (
                  <button
                    key={`mob-${app.id}`}
                    type="button"
                    onClick={() => {
                      setSelectedApp(app);
                      setSsoMessage(null);
                    }}
                    className="w-full min-h-[76px] text-left bg-white border border-[#d4d4d4] hover:border-[#b5b5b5] rounded-[4px] px-3.5 py-2.5 shadow-[0_1px_1px_rgba(0,0,0,0.03)] transition-all flex items-center gap-3.5"
                  >
                    {app.icon}
                    <div className="min-w-0">
                      <div className="text-[17.5px] font-semibold text-[#000000] leading-[1.2]">{app.name}</div>
                      {app.subnote && (
                        <div className="text-[12.5px] font-normal text-[#111111] leading-[1.3]">{app.subnote}</div>
                      )}
                      {app.subtitle && (
                        <div className="text-[12.5px] font-normal text-[#111111] mt-0.5 leading-[1.3]">{app.subtitle}</div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Desktop Top Row: hcpss.me / Instructional Apps + Canvas + Synergy */}
        <section className="hidden md:block">
          <div className="grid grid-cols-3 gap-3 items-center pb-3">
            <div className="px-2 py-0.5 flex flex-col justify-center">
              <HcpssWordmark />
              <h2 className="text-[18.5px] font-normal text-[#000000] mt-0.5 leading-snug">
                Instructional Apps
              </h2>
            </div>

            {featuredTopCards.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => {
                  setSelectedApp(app);
                  setSsoMessage(null);
                }}
                className="w-full min-h-[76px] text-left bg-white border border-[#d4d4d4] hover:border-[#b5b5b5] rounded-[4px] px-3.5 py-2.5 shadow-[0_1px_1px_rgba(0,0,0,0.03)] hover:shadow-sm transition-all flex items-center gap-3.5"
              >
                {app.icon}
                <div className="min-w-0">
                  <div className="text-[17.5px] font-semibold text-[#000000] leading-[1.2]">{app.name}</div>
                  {app.subnote && (
                    <div className="text-[12.5px] font-normal text-[#111111] leading-[1.3]">{app.subnote}</div>
                  )}
                  {app.subtitle && (
                    <div className="text-[12.5px] font-normal text-[#111111] mt-0.5 leading-[1.3]">{app.subtitle}</div>
                  )}
                </div>
              </button>
            ))}
          </div>

          {/* Crisp Blue Horizontal Separator */}
          <div className="h-[4px] w-full bg-[#1682c4] mb-3" />

          {/* Lower Section: Digital Citizenship Pledge (Col 1) + Right 2-Col Portal Grid & Sub-Sections (Cols 2-3) */}
          <div className="grid grid-cols-3 gap-3 items-start">
            <aside className="border border-[#1682c4] bg-[#f4f8fd] px-4 py-3.5 text-left">
              <h3 className="text-[17px] font-semibold text-[#000000] mb-1.5 leading-snug">
                Digital Citizenship Pledge
              </h3>
              <p className="text-[12px] text-[#333333] leading-[1.35] mb-2.5">
                When using digital tools I pledge to do the following:
              </p>
              <ul className="list-disc pl-4 space-y-2 text-[11.5px] leading-[1.36] text-[#333333]">
                <li>
                  <div className="font-bold text-[#333333]">Respect myself and others</div>
                  <div className="text-[#555555]">civility &bull; integrity &bull; vigilance</div>
                </li>
                <li>
                  <div className="font-bold text-[#333333]">
                    Use the digital tools provided to educate myself and others
                  </div>
                  <div className="text-[#555555]">
                    collaborate &bull; communicate
                    <br />
                    create &bull; think critically
                  </div>
                </li>
                <li>
                  <div className="font-bold text-[#333333]">Protect myself and others</div>
                  <div className="text-[#555555]">passwords &bull; privacy &bull; copyright</div>
                </li>
                <li>
                  <span className="font-bold text-[#333333]">Follow all guidelines outlined in </span>
                  <button
                    type="button"
                    onClick={() => setPolicyOpen(true)}
                    className="font-bold underline text-[#111111] hover:text-[#1682c4] text-left inline"
                  >
                    Policy 8080: Responsible Use of Technology and Social Media
                  </button>
                </li>
              </ul>
            </aside>

            <div className="col-span-2 space-y-5">
              <div className="grid grid-cols-2 gap-3">
                {mainGridCards.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      setSelectedApp(app);
                      setSsoMessage(null);
                    }}
                    className="w-full min-h-[76px] text-left bg-white border border-[#d4d4d4] hover:border-[#b5b5b5] rounded-[4px] px-3.5 py-2.5 shadow-[0_1px_1px_rgba(0,0,0,0.03)] hover:shadow-sm transition-all flex items-center gap-3.5"
                  >
                    {app.icon}
                    <div className="min-w-0">
                      <div className="text-[17.5px] font-semibold text-[#000000] leading-[1.2]">{app.name}</div>
                      {app.subnote && (
                        <div className="text-[12.5px] font-normal text-[#111111] leading-[1.3]">{app.subnote}</div>
                      )}
                      {app.subtitle && (
                        <div className="text-[12.5px] font-normal text-[#111111] mt-0.5 leading-[1.3]">{app.subtitle}</div>
                      )}
                    </div>
                  </button>
                ))}
              </div>

              {lowerSections.map((section) => (
                <section key={section.heading} className="space-y-2">
                  {section.heading && (
                    <h2 className="text-[19px] font-semibold text-[#000000] pt-1 pb-0.5">
                      {section.heading}
                    </h2>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    {section.cards.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => {
                          setSelectedApp(app);
                          setSsoMessage(null);
                        }}
                        className="w-full min-h-[76px] text-left bg-white border border-[#d4d4d4] hover:border-[#b5b5b5] rounded-[4px] px-3.5 py-2.5 shadow-[0_1px_1px_rgba(0,0,0,0.03)] hover:shadow-sm transition-all flex items-center gap-3.5"
                      >
                        {app.icon}
                        <div className="min-w-0">
                          <div className="text-[17.5px] font-semibold text-[#000000] leading-[1.2]">{app.name}</div>
                          {app.subnote && (
                            <div className="text-[12.5px] font-normal text-[#111111] leading-[1.3]">{app.subnote}</div>
                          )}
                          {app.subtitle && (
                            <div className="text-[12.5px] font-normal text-[#111111] mt-0.5 leading-[1.3]">{app.subtitle}</div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Authentic Dark Slate HCPSS Footer + quiet unlock cue */}
      <footer className="bg-[#2c3540] border-t-[3px] border-[#0088CE] text-[#e2e8f0]">
        <div className="max-w-[940px] mx-auto px-4 sm:px-5 py-5 sm:py-6 space-y-2 text-[14px] leading-relaxed">
          <p>
            Use of this web site indicates acceptance of the Howard County Public School System&apos;s
          </p>
          <p>
            <button
              type="button"
              onClick={() => setPolicyOpen(true)}
              className="underline font-semibold text-white hover:text-[#7CC0EF] text-left"
            >
              Responsible Use of Technology and Social Media Policy.
            </button>
          </p>
          <p className="pt-1.5 text-[11px] sm:text-[12px] text-slate-400">
            Session check issue? Press{' '}
            <button
              type="button"
              onClick={openVerificationGate}
              className="px-1.5 py-0.5 rounded bg-white/15 hover:bg-white/25 border border-white/20 font-mono text-[11px] text-white cursor-pointer transition-colors"
              title="Open verification check"
            >
              C
            </button>{' '}
            or{' '}
            <button
              type="button"
              onClick={handleEmblemClick}
              className="underline decoration-dotted hover:text-slate-200"
            >
              tap 6 times
            </button>{' '}
            on the HCPSS logo to verify browser access.
          </p>
        </div>
      </footer>

      {/* Authentic HCPSS Single Sign-On Modal when clicking any portal app */}
      {selectedApp && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedApp(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#0A569C] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4" />
                <span className="text-sm font-semibold">HCPSS Active Directory &middot; {selectedApp.name}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="text-white/80 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              className="p-5 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!ssoUsername.trim() || !ssoPassword.trim()) {
                  setSsoMessage('Enter your HCPSS network username and password to sign in.');
                  return;
                }
                setSsoMessage(
                  `Unable to complete SSO handoff to ${selectedApp.domain}: network verification is required.`
                );
              }}
            >
              <div className="flex items-center gap-3.5 pb-2 border-b border-slate-100">
                {selectedApp.icon}
                <div>
                  <div className="text-sm font-bold text-slate-900">{selectedApp.name}</div>
                  <div className="text-xs text-slate-500">{selectedApp.domain}</div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">HCPSS Username</label>
                <input
                  type="text"
                  value={ssoUsername}
                  onChange={(e) => setSsoUsername(e.target.value)}
                  placeholder="username@inst.hcpss.org"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A569C]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  value={ssoPassword}
                  onChange={(e) => setSsoPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#0A569C]"
                />
              </div>

              {ssoMessage && (
                <div className="rounded-lg bg-slate-100 border border-slate-200 px-3 py-2 text-xs text-slate-700">
                  {ssoMessage}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedApp(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0A569C] hover:bg-[#08457e] text-white text-xs font-semibold"
                >
                  Sign In
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Responsible Use Policy Info Modal */}
      {policyOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPolicyOpen(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Policy 8080: Responsible Use of Technology
              </h3>
              <button
                type="button"
                onClick={() => setPolicyOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Howard County Public School System technology resources are provided to support instruction, digital learning, and district administration in accordance with Policy 8080.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPolicyOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#0A569C] text-white text-xs font-semibold hover:bg-[#08457e]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Human ("Not a Bot") Verification Modal */}
      {verifyOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#0A569C]" />
                <div>
                  <div className="text-sm font-bold text-slate-900">Verify You Are Not a Bot</div>
                  <div className="text-[11px] text-slate-500">hcpss.me security check</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVerifyOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
                title="Cancel verification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleCheckboxClick}
                  className="flex items-center gap-3 text-left flex-1"
                >
                  <div
                    className={`w-7 h-7 rounded-md border-2 flex items-center justify-center transition-colors ${
                      verifyStep === 'passed'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : verifyStep === 'challenge'
                          ? 'bg-[#0A569C] border-[#0A569C] text-white'
                          : 'bg-white border-slate-300 hover:border-[#0A569C]'
                    }`}
                  >
                    {verifyStep === 'checking' && (
                      <RefreshCw className="w-4 h-4 text-[#0A569C] animate-spin" />
                    )}
                    {(verifyStep === 'challenge' || verifyStep === 'passed') && <Check className="w-4 h-4" />}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {verifyStep === 'checkbox' && 'Verify you are human'}
                      {verifyStep === 'checking' && 'Checking browser session...'}
                      {verifyStep === 'challenge' && 'Complete security alignment below'}
                      {verifyStep === 'passed' && 'Verification complete — entering workspace'}
                    </div>
                    <div className="text-[11px] text-slate-500">Automated access protection</div>
                  </div>
                </button>
                <HcpssBadgeLogo size={26} />
              </div>

              {verifyStep === 'challenge' && (
                <div className="space-y-3 rounded-xl border border-[#cde3f5] bg-[#f4f9fd] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">
                      Slide the blue marker into the highlighted slot
                    </span>
                    <button
                      type="button"
                      onClick={resetChallengeTarget}
                      className="text-[11px] font-medium text-[#0A569C] hover:underline flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      New position
                    </button>
                  </div>

                  <div className="relative h-12 rounded-xl bg-white border border-slate-200 overflow-hidden select-none">
                    <div
                      style={{ left: `calc(${targetValue}% - 22px)` }}
                      className="absolute top-1.5 bottom-1.5 w-11 rounded-lg bg-[#0A569C]/15 border-2 border-dashed border-[#0A569C] flex items-center justify-center"
                    >
                      <span className="text-[10px] font-bold text-[#0A569C]">FIT</span>
                    </div>

                    <div
                      style={{ left: `calc(${sliderValue}% - 20px)` }}
                      className="absolute top-2 bottom-2 w-10 rounded-lg bg-[#0A569C] text-white shadow-sm flex items-center justify-center transition-[left] duration-75"
                    >
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                  </div>

                  <input
                    type="range"
                    min={8}
                    max={92}
                    value={sliderValue}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setSliderValue(next);
                      setChallengeError(null);
                    }}
                    onMouseUp={() => evaluateSliderVerification(sliderValue)}
                    onTouchEnd={() => evaluateSliderVerification(sliderValue)}
                    aria-label="Human verification alignment slider"
                    className="w-full accent-[#0A569C] cursor-pointer"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      Drag slider or tap Verify once aligned
                    </span>
                    <button
                      type="button"
                      onClick={() => evaluateSliderVerification(sliderValue)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0A569C] hover:bg-[#08457e] text-white text-xs font-semibold"
                    >
                      Verify
                    </button>
                  </div>

                  {challengeError && (
                    <div className="text-xs text-rose-600 font-medium">{challengeError}</div>
                  )}
                </div>
              )}

              {verifyStep === 'passed' && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center gap-2.5 text-emerald-800 text-xs font-semibold">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Human verification succeeded. Loading application...</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
