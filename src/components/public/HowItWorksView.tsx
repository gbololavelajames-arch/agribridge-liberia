import { ArrowRight } from 'lucide-react';

const COUNTY_SHOWCASE_IMAGE =
  '/src/assets/images/county_agriculture_showcase_1797535496200.jpg';

interface HowItWorksViewProps {
  onNavigateMarketplace: () => void;
  onNavigateDirectories: () => void;
  onOpenRegister: () => void;
}

export function HowItWorksView({
  onNavigateMarketplace,
  onNavigateDirectories,
  onOpenRegister,
}: HowItWorksViewProps) {
  const steps = [
    {
      number: '01',
      title: 'Farmer Registration & County Onboarding',
      description:
        'Farmers, cooperatives, buyers, input suppliers, and transporters register with their real contact details, county, district, locality, and optional farm or business profile. AgriBridge prioritizes Nimba and Bong as initial launch corridors while supporting all 15 counties.',
    },
    {
      number: '02',
      title: 'Organization & Account Verification',
      description:
        'County Administrators and the National Super Administrator review submitted farmer profiles, farmer cooperatives, agribusinesses, and transport operators before approving marketplace publishing and directory visibility. Administrative accounts cannot be self-registered.',
    },
    {
      number: '03',
      title: 'Verified Marketplace Listings',
      description:
        'Approved producers, cooperatives, and warehouse operators publish live produce lots directly from their workplace—complete with available quantities, quality grades, pickup locations, and real produce photographs—alongside verified market price reports.',
    },
    {
      number: '04',
      title: 'Buyer–Seller Transactions & Freight',
      description:
        'Verified buyers place direct produce orders or submit negotiated price offers. Sellers accept or counter offers, prepare harvest dispatches, and assign approved transport fleets to deliver from farm gates and rural depots to national markets.',
    },
  ];

  return (
    <section className="space-y-10">
      <div className="bg-white border border-[#DCE2D8] rounded-2xl p-7 sm:p-12 space-y-6">
        <div className="space-y-3 max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#16834B]">
            About the Platform · All 15 Counties
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#123B2A] leading-[1.12]">
            Building reliable digital trade infrastructure for Liberian agriculture.
          </h1>
          <p className="text-base text-[#202B27] leading-relaxed pt-2">
            AgriBridge Liberia connects smallholder farmers, cooperatives, agribusinesses, and
            logistics providers across all 15 counties of Liberia—prioritizing Nimba and Bong as
            launch corridors while scaling nationwide.
          </p>
          <p className="text-base text-[#51635B] leading-relaxed">
            Every public listing, farmer profile, business, cooperative, and transport operator on
            the platform comes strictly from approved database records verified by County or
            National Administrators.
          </p>
        </div>

        {/* Agricultural Landscape Showcase Image Directly Below */}
        <figure className="space-y-3 pt-2">
          <div className="aspect-[16/9] max-h-[500px] w-full rounded-xl overflow-hidden border border-[#DCE2D8] bg-[#123B2A]">
            <img
              src={COUNTY_SHOWCASE_IMAGE}
              alt="Thriving Liberian agricultural landscape across green hills and trade roads"
              className="w-full h-full object-cover"
            />
          </div>
          <figcaption className="text-xs font-medium text-[#51635B]">
            National Agricultural Supply Chain Network · Prioritizing Nimba &amp; Bong launch
            corridors across all 15 counties.
          </figcaption>
        </figure>
      </div>

      {/* 4 Structured Supply Chain Steps */}
      <div className="space-y-5">
        <div>
          <h2 className="text-2xl font-bold text-[#123B2A]">
            Registration, Verification &amp; Trade Workflow
          </h2>
          <p className="text-sm text-[#51635B] mt-1">
            Four transparent stages linking verified Liberian farmers with reliable market buyers
            and transport corridors.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {steps.map((step) => (
            <article
              key={step.number}
              className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-2.5"
            >
              <p className="text-xs font-mono font-semibold text-[#16834B]">
                {step.number}. STEP
              </p>
              <h3 className="text-lg font-bold text-[#123B2A]">{step.title}</h3>
              <p className="text-sm text-[#51635B] leading-relaxed">{step.description}</p>
            </article>
          ))}
        </div>
      </div>

      <div className="bg-[#123B2A] text-[#F8F7F0] rounded-2xl p-7 sm:p-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
        <div className="space-y-1.5 max-w-xl">
          <h2 className="text-2xl font-bold">Ready to participate in Liberia&apos;s agricultural network?</h2>
          <p className="text-sm text-[#C7D6CD]">
            Create an account for your farm, cooperative, agribusiness, warehouse, or transport fleet.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenRegister}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#16834B] hover:bg-[#1C9959] text-white text-sm font-semibold cursor-pointer min-h-[44px]"
          >
            <span>Register Now</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onNavigateDirectories}
            className="px-4 py-3 rounded-lg border border-white/25 text-white text-sm font-semibold hover:bg-white/10 cursor-pointer min-h-[44px]"
          >
            Supply Directories
          </button>
          <button
            type="button"
            onClick={onNavigateMarketplace}
            className="px-4 py-3 rounded-lg border border-white/25 text-white text-sm font-semibold hover:bg-white/10 cursor-pointer min-h-[44px]"
          >
            Marketplace
          </button>
        </div>
      </div>
    </section>
  );
}
