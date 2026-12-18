import { MapPin, Users } from 'lucide-react';
import type { CountyItem, DistrictItem, LocalityItem, RoleItem } from '../types/agribridge.ts';

interface CountiesViewProps {
  counties: CountyItem[];
  districts: DistrictItem[];
  localities: LocalityItem[];
}

export function CountiesDirectoryView({ counties, districts, localities }: CountiesViewProps) {
  return (
    <section className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#15803D]">
          National Geographic Coverage · Launch Pilots in Nimba &amp; Bong
        </p>
        <h1 className="text-3xl font-bold text-[#111C16] mt-1">
          All 15 Liberian Counties
        </h1>
        <p className="text-sm text-[#4A5D52] mt-1 max-w-2xl">
          Every farm, cooperative, warehouse, transport corridor, and county administrator record
          maps cleanly to Liberia&apos;s 15 counties, districts, and market localities.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {counties.map((county) => {
          const countyDistricts = districts.filter((d) => d.countyId === county.id);
          const countyLocalities = localities.filter((l) => l.countyId === county.id);

          return (
            <article
              key={county.id}
              className="bg-white border border-[#E2E6DF] rounded-xl p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-[#4A5D52]">
                    {county.region}
                    {county.isInitialFocus ? ' · Launch Pilot' : ''}
                  </p>
                  <h2 className="text-lg font-bold text-[#111C16] mt-0.5">{county.name}</h2>
                </div>
                <MapPin className="w-4 h-4 text-[#15803D] shrink-0 mt-1" />
              </div>

              <p className="text-xs text-[#4A5D52]">
                Capital: <span className="font-semibold text-[#111C16]">{county.capital}</span>
              </p>

              <div className="pt-2 border-t border-[#E2E6DF] space-y-1 text-xs text-[#4A5D52]">
                <p>
                  <span className="font-semibold text-[#111C16]">Districts:</span>{' '}
                  {countyDistricts.length > 0
                    ? countyDistricts.map((d) => d.name).join(', ')
                    : 'County-wide districts'}
                </p>
                {countyLocalities.length > 0 && (
                  <p>
                    <span className="font-semibold text-[#111C16]">Key Hubs:</span>{' '}
                    {countyLocalities.map((l) => l.name).join(', ')}
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

interface RolesViewProps {
  roles: RoleItem[];
  onJoinRole: () => void;
}

export function RolesDirectoryView({ roles, onJoinRole }: RolesViewProps) {
  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#15803D]">
            Role-Based Access &amp; Universal Profiles
          </p>
          <h1 className="text-3xl font-bold text-[#111C16] mt-1">
            Nine Platform Roles
          </h1>
          <p className="text-sm text-[#4A5D52] mt-1 max-w-2xl">
            Every role includes a dedicated workspace, approval governance, and full Universal
            Profile &amp; Profile Picture management.
          </p>
        </div>

        <button
          type="button"
          onClick={onJoinRole}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Users className="w-4 h-4" />
          <span>Register Account</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {roles.map((r, index) => (
          <article
            key={r.code}
            className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-2.5"
          >
            <p className="text-xs font-mono text-[#4A5D52]">
              0{index + 1}. {r.requiresApproval ? 'Admin Verified' : 'Instant Activation'}
            </p>
            <h2 className="text-lg font-bold text-[#111C16]">{r.name}</h2>
            <p className="text-sm text-[#4A5D52] leading-relaxed">{r.description}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
