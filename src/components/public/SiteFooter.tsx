import type { RoleCode } from '../../shared/liberiaData.ts';
import { AgriBridgeLogo } from '../AgriBridgeLogo.tsx';

interface SiteFooterProps {
  onNavigateTab: (
    tab:
      | 'marketplace'
      | 'farmers'
      | 'business'
      | 'market_prices'
      | 'how_it_works'
      | 'about'
      | 'contact'
      | 'privacy'
      | 'terms',
    directoryCategory?: 'farmers' | 'cooperatives' | 'businesses' | 'transporters',
    anchorId?: string
  ) => void;
  onOpenAuth: (mode: 'login' | 'register', roleCode?: RoleCode) => void;
}

export function SiteFooter({ onNavigateTab, onOpenAuth }: SiteFooterProps) {
  return (
    <footer className="bg-[#123B2A] text-[#F8F7F0] border-t border-[#1E5B42] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
          {/* Column 1: Brand Identity & Coordination */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex items-center gap-3">
              <AgriBridgeLogo size="md" variant="light" />
              <div>
                <p className="font-display text-lg font-bold tracking-tight text-[#F8F7F0]">
                  AgriBridge Liberia
                </p>
                <p className="text-xs text-[#E5AD42] font-medium">
                  National Agricultural Supply Chain Network
                </p>
              </div>
            </div>

            <p className="text-sm text-[#C7D6CD] leading-relaxed max-w-sm">
              Connecting Liberia&apos;s smallholder farmers, cooperatives, agribusiness buyers,
              warehouses, and freight operators across all 15 counties—From Our Farms to Every
              Market.
            </p>

            <div className="pt-1 text-xs text-[#C7D6CD]">
              <span className="font-semibold text-[#F8F7F0]">Platform Coordination:</span>{' '}
              <a
                href="mailto:kpelleonltd8@gmail.com"
                className="text-[#E5AD42] hover:underline font-medium"
              >
                kpelleonltd8@gmail.com
              </a>
            </div>
          </div>

          {/* Column 2: Produce Platform */}
          <div className="lg:col-span-3 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#E5AD42]">
              Produce Platform
            </h2>
            <ul className="space-y-2.5 text-sm text-[#D7E4DA]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('marketplace')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Produce Marketplace
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('farmers', 'farmers')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Supply Directories
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('farmers', 'transporters')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Transport Fleet Directory
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('market_prices')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Market Price Intelligence
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Member Access */}
          <div className="lg:col-span-3 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#E5AD42]">
              Member Access
            </h2>
            <ul className="space-y-2.5 text-sm text-[#D7E4DA]">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register', 'farmer')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Farmer Registration
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register', 'buyer')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Institutional Buyer Account
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register', 'transporter')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Transport Provider Sign Up
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Member Log In
                </button>
              </li>
            </ul>
          </div>

          {/* Column 4: Organization & Info */}
          <div className="lg:col-span-2 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#E5AD42]">
              Organization &amp; Info
            </h2>
            <ul className="space-y-2.5 text-sm text-[#D7E4DA]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('about')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  About AgriBridge
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('about', undefined, 'leadership-team')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Our Leadership Team
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('contact')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Contact Coordination
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('privacy')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('terms')}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Terms of Service
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#C7D6CD]">
          <p>
            © {new Date().getFullYear()} AgriBridge Liberia · From Our Farms to Every Market.
          </p>
          <p>All 15 Counties · Nimba &amp; Bong Launch Corridors</p>
        </div>
      </div>
    </footer>
  );
}
