import { useState } from 'react';
import { CheckCircle2, ExternalLink, Mail, Phone, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { TeamMemberItem } from '../../types/agribridge.ts';

function getMemberInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function LeadershipPortrait({
  fullName,
  roleTitle,
  photoUrl,
}: {
  fullName: string;
  roleTitle: string;
  photoUrl: string | null;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(photoUrl) && failedUrl !== photoUrl;

  return (
    <div className="w-full aspect-[4/3] bg-[#F8F7F0] border-b border-[#DCE2D8] overflow-hidden relative flex items-center justify-center">
      {showImage ? (
        <img
          src={photoUrl!}
          alt={`Official portrait of ${fullName}, ${roleTitle} at AgriBridge Liberia`}
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(photoUrl)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <div className="flex flex-col items-center justify-center text-center px-4">
          <div className="w-20 h-20 rounded-full bg-[#123B2A] text-[#F8F7F0] flex items-center justify-center font-display text-2xl font-bold border-2 border-[#E5AD42]">
            {getMemberInitials(fullName)}
          </div>
          <span className="mt-2 text-xs font-medium text-[#51635B]">AgriBridge Liberia</span>
        </div>
      )}
    </div>
  );
}

export function AboutAgriBridgeView({
  teamMembers,
  onNavigateContact,
}: {
  teamMembers: TeamMemberItem[];
  onNavigateContact: () => void;
}) {
  return (
    <section className="space-y-12">
      <div className="bg-white border border-[#DCE2D8] rounded-2xl p-7 sm:p-12 space-y-6">
        <div className="space-y-2 max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#16834B]">
            Organization &amp; Mission
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#123B2A]">
            About AgriBridge Liberia
          </h1>
          <p className="text-base text-[#51635B] leading-relaxed">
            AgriBridge Liberia is a national agricultural supply chain network and digital trade
            infrastructure connecting producers, farmer cooperatives, agribusiness buyers, input
            suppliers, warehouse operators, extension officers, and freight providers across all 15
            counties of Liberia.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
          <div className="p-5 rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] space-y-1.5">
            <h2 className="text-base font-bold text-[#123B2A]">Our Mission</h2>
            <p className="text-sm text-[#51635B] leading-relaxed">
              Reduce post-harvest losses and market fragmentation by linking rural Liberian farms
              directly to reliable buyers, dry storage, and freight transport.
            </p>
          </div>
          <div className="p-5 rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] space-y-1.5">
            <h2 className="text-base font-bold text-[#123B2A]">Our Vision</h2>
            <p className="text-sm text-[#51635B] leading-relaxed">
              Transparent, verifiable agricultural trade corridors across every Liberian county—starting
              in Nimba and Bong and scaling nationwide.
            </p>
          </div>
          <div className="p-5 rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] space-y-1.5">
            <h2 className="text-base font-bold text-[#123B2A]">Coordination Desk</h2>
            <p className="text-sm text-[#51635B] leading-relaxed">
              Platform administration and stakeholder onboarding are coordinated via{' '}
              <a
                href="mailto:kpelleonltd8@gmail.com"
                className="font-semibold text-[#16834B] hover:underline"
              >
                kpelleonltd8@gmail.com
              </a>
              .
            </p>
          </div>
        </div>
      </div>

      {/* Official Leadership Team Section (Positioned directly before Footer) */}
      <div
        id="leadership-team"
        className="scroll-mt-24 bg-white border border-[#DCE2D8] rounded-2xl p-7 sm:p-12 space-y-8"
      >
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b border-[#DCE2D8] pb-6">
          <div className="max-w-3xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#16834B]">
              Official Leadership Team
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#123B2A]">
              Meet the Leadership Behind AgriBridge Liberia
            </h2>
            <p className="text-sm sm:text-base text-[#51635B] leading-relaxed">
              AgriBridge Liberia is guided by a leadership team committed to strengthening
              agricultural connections, supporting market access and creating opportunities across
              Liberia&apos;s agricultural value chain.
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateContact}
            className="text-xs font-semibold text-[#16834B] hover:text-[#123B2A] hover:underline whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
          >
            Contact Leadership Coordination →
          </button>
        </div>

        {teamMembers.length === 0 ? (
          <p className="text-sm text-[#51635B]">
            Official leadership profiles are managed by AgriBridge Liberia coordination.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {teamMembers.map((member) => {
              const hasContact =
                Boolean(member.publicEmail) ||
                Boolean(member.publicPhone) ||
                (Boolean(member.contactUrl) && isSafeHttpUrl(member.contactUrl));

              return (
                <article
                  key={member.id}
                  className="flex flex-col bg-[#F8F7F0] border border-[#DCE2D8] rounded-xl overflow-hidden"
                >
                  <LeadershipPortrait
                    fullName={member.fullName}
                    roleTitle={member.roleTitle}
                    photoUrl={member.photoUrl}
                  />

                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4 bg-white">
                    <div className="space-y-2.5">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#16834B]">
                          {member.roleTitle}
                        </p>
                        <h3 className="text-lg font-bold text-[#123B2A] mt-0.5">
                          {member.fullName}
                        </h3>
                        {member.department && (
                          <p className="text-xs font-medium text-[#51635B] mt-0.5">
                            {member.department}
                          </p>
                        )}
                      </div>

                      {member.bio && (
                        <p className="text-sm text-[#51635B] leading-relaxed">{member.bio}</p>
                      )}
                    </div>

                    {hasContact && (
                      <div className="pt-3 border-t border-[#DCE2D8] space-y-1.5 text-xs">
                        {member.publicEmail && (
                          <a
                            href={`mailto:${member.publicEmail}`}
                            className="flex items-center gap-2 text-[#123B2A] hover:text-[#16834B] font-medium break-all"
                          >
                            <Mail className="w-3.5 h-3.5 text-[#16834B] shrink-0" />
                            <span>{member.publicEmail}</span>
                          </a>
                        )}
                        {member.publicPhone && (
                          <a
                            href={`tel:${member.publicPhone}`}
                            className="flex items-center gap-2 text-[#123B2A] hover:text-[#16834B] font-medium"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#16834B] shrink-0" />
                            <span>{member.publicPhone}</span>
                          </a>
                        )}
                        {member.contactUrl && isSafeHttpUrl(member.contactUrl) && (
                          <a
                            href={member.contactUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-[#16834B] hover:text-[#123B2A] font-semibold"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span>Official Profile Link</span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export function ContactCoordinationView() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState('Platform Coordination');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSent(false);
    try {
      await apiFetch('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, phone, category, subject, message }),
      });
      setSent(true);
      setFullName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to submit enquiry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-5 bg-[#123B2A] text-[#F8F7F0] rounded-2xl p-7 sm:p-9 space-y-5">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#E5AD42]">
          Platform Coordination
        </p>
        <h1 className="text-3xl font-bold tracking-tight">Contact AgriBridge Liberia</h1>
        <p className="text-sm text-[#C7D6CD] leading-relaxed">
          Reach our coordination desk regarding cooperative onboarding, county administrator
          partnerships, institutional procurement, freight logistics, or data privacy requests.
        </p>

        <div className="pt-3 border-t border-white/15 space-y-3 text-sm">
          <div className="flex items-center gap-3">
            <Mail className="w-4 h-4 text-[#E5AD42] shrink-0" />
            <div>
              <p className="text-xs text-[#C7D6CD]">Platform Coordination Email</p>
              <a
                href="mailto:kpelleonltd8@gmail.com"
                className="font-semibold text-[#F8F7F0] hover:text-[#E5AD42]"
              >
                kpelleonltd8@gmail.com
              </a>
            </div>
          </div>
          <p className="text-xs text-[#C7D6CD]">
            Every enquiry submitted here is stored securely and reviewed by the National Super
            Administrator.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-white border border-[#DCE2D8] rounded-2xl p-7 sm:p-9 space-y-4"
      >
        <h2 className="text-xl font-bold text-[#123B2A]">Send a Coordination Message</h2>

        {sent && (
          <div
            role="status"
            className="p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-sm font-medium text-[#166534] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Your message has been recorded and forwarded to AgriBridge Liberia coordination.
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm font-medium text-[#991B1B]"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#202B27] mb-1">Full Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#202B27] mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#202B27] mb-1">
              Phone (Optional)
            </label>
            <input
              type="tel"
              placeholder="+231 77 000 0000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#202B27] mb-1">Topic</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
            >
              <option value="Platform Coordination">Platform Coordination</option>
              <option value="Cooperative Onboarding">Cooperative Onboarding</option>
              <option value="Institutional Procurement">Institutional Procurement</option>
              <option value="Freight & Logistics">Freight &amp; Logistics</option>
              <option value="Privacy & Account Support">Privacy &amp; Account Support</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#202B27] mb-1">Subject</label>
          <input
            type="text"
            required
            minLength={3}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#202B27] mb-1">Message</label>
          <textarea
            rows={4}
            required
            minLength={10}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-3 rounded-lg bg-[#16834B] text-white text-sm font-semibold hover:bg-[#12683B] cursor-pointer min-h-[44px]"
          >
            {submitting ? 'Sending...' : 'Submit Message'}
          </button>
        </div>
      </form>
    </section>
  );
}

export function PrivacyPolicyView() {
  return (
    <section className="bg-white border border-[#DCE2D8] rounded-2xl p-7 sm:p-12 max-w-4xl mx-auto space-y-6">
      <div className="space-y-2 border-b border-[#E6ECE3] pb-6">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#16834B]">
          <ShieldCheck className="w-4 h-4" />
          <span>Data Governance</span>
        </div>
        <h1 className="text-3xl font-bold text-[#123B2A]">Privacy Policy</h1>
        <p className="text-sm text-[#51635B]">
          AgriBridge Liberia — National Agricultural Supply Chain Network
        </p>
      </div>

      <div className="space-y-6 text-sm text-[#202B27] leading-relaxed">
        <div className="space-y-2">
          <h2 className="text-lg font-bold text-[#123B2A]">1. Information We Collect</h2>
          <p className="text-[#51635B]">
            AgriBridge Liberia collects information you provide when registering or updating your
            account, including your full name, email address, phone number, county, district,
            locality, organizational or farm name, optional profile photograph, and operational
            records such as farm plots, crop harvests, produce listings, orders, and transport runs.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-bold text-[#123B2A]">2. How We Use Information</h2>
          <p className="text-[#51635B]">
            We use your information strictly to verify agricultural supply chain accounts, display
            approved public directory profiles (without exposing private emails or personal phone
            numbers to unauthenticated visitors), process marketplace orders and freight requests,
            publish county extension advisories, and maintain administrative audit trails.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-bold text-[#123B2A]">3. Data Protection &amp; Access Controls</h2>
          <p className="text-[#51635B]">
            Account passwords are salted and hashed with bcrypt, authentication tokens are signed
            with server-side secrets, and protected workspaces enforce strict server-side role and
            approval verification before allowing access to operational or county governance data.
            Pending or suspended accounts cannot access protected operational records.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-bold text-[#123B2A]">4. Contact &amp; Data Requests</h2>
          <p className="text-[#51635B]">
            To request profile corrections, account deactivation, or clarification regarding your
            data on AgriBridge Liberia, contact Platform Coordination at{' '}
            <a
              href="mailto:kpelleonltd8@gmail.com"
              className="font-semibold text-[#16834B] hover:underline"
            >
              kpelleonltd8@gmail.com
            </a>
            .
          </p>
        </div>
      </div>
    </section>
  );
}

export function TermsOfServiceView() {
  return (
    <section className="bg-white border border-[#DCE2D8] rounded-2xl p-7 sm:p-12 max-w-4xl mx-auto space-y-6">
      <div className="space-y-2 border-b border-[#E6ECE3] pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#16834B]">
          Platform Governance
        </p>
        <h1 className="text-3xl font-bold text-[#123B2A]">Terms of Service</h1>
        <p className="text-sm text-[#51635B]">
          Governing use of AgriBridge Liberia across the Republic of Liberia
        </p>
      </div>

      <div className="space-y-6 text-sm text-[#202B27] leading-relaxed">
        <div className="space-y-2">
          <h2 className="text-lg font-bold text-[#123B2A]">1. Platform Scope &amp; Purpose</h2>
          <p className="text-[#51635B]">
            AgriBridge Liberia provides digital agricultural supply chain infrastructure, produce
            trading directories, freight coordination, and market price reporting across the Republic
            of Liberia. By registering or using the platform, you agree to provide accurate identity
            and location information.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-bold text-[#123B2A]">2. Account Verification &amp; Roles</h2>
          <p className="text-[#51635B]">
            Operational roles—including Farmers, Buyers, Transporters, Cooperatives, Agricultural
            Suppliers, Extension Officers, and Warehouse Operators—require review and approval by an
            authorized County Administrator or National Super Administrator before publishing trade
            records. Administrative roles cannot be self-registered.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-bold text-[#123B2A]">3. Marketplace, Freight &amp; Conduct</h2>
          <p className="text-[#51635B]">
            Sellers are responsible for representing harvest quantities, quality grades, and pickup
            locations honestly. Buyers and transporters must honor confirmed orders, negotiated
            offers, and claimed freight dispatches. Administrators reserve authority to suspend
            fraudulent listings, mediate disputed orders, or deactivate non-compliant accounts.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-bold text-[#123B2A]">4. Coordination Contact</h2>
          <p className="text-[#51635B]">
            Questions or dispute escalations may be directed to{' '}
            <a
              href="mailto:kpelleonltd8@gmail.com"
              className="font-semibold text-[#16834B] hover:underline"
            >
              kpelleonltd8@gmail.com
            </a>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
