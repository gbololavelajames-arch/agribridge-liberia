import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeDollarSign,
  CheckCircle2,
  ExternalLink,
  LineChart,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type {
  AdminFinancialOverviewData,
  CommissionItem,
  PaymentProviderStatusItem,
} from '../../types/agribridge.ts';

interface ReportedMessageRow {
  id: string;
  subject: string;
  senderName: string;
  recipientName: string;
  reportedByName: string;
  body: string;
  reportReason: string;
  moderationStatus: string;
  createdAt: string;
}

interface AdminFinancialOverviewPanelProps {
  onRefreshGovernance: () => Promise<void>;
  onFeedback: (type: 'success' | 'error', text: string) => void;
}

export function AdminFinancialOverviewPanel({
  onRefreshGovernance,
  onFeedback,
}: AdminFinancialOverviewPanelProps) {
  const [data, setData] = useState<AdminFinancialOverviewData | null>(null);
  const [commissions, setCommissions] = useState<CommissionItem[]>([]);
  const [reportedMsgs, setReportedMsgs] = useState<ReportedMessageRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Commission Policy form
  const todayYmd = new Date().toISOString().slice(0, 10);
  const [policyName, setPolicyName] = useState('AgriBridge Free-Launch Policy');
  const [policyRate, setPolicyRate] = useState('0.00');
  const [policyMinUsd, setPolicyMinUsd] = useState('0.00');
  const [policyMaxUsd, setPolicyMaxUsd] = useState('');
  const [policyEffectiveDate, setPolicyEffectiveDate] = useState(todayYmd);
  const [policyNotes, setPolicyNotes] = useState('');
  const [confirmPolicyActivation, setConfirmPolicyActivation] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Commission decision modal / inline
  const [disputingCommId, setDisputingCommId] = useState<string | null>(null);
  const [commDecisionNote, setCommDecisionNote] = useState('');

  // Provider edits
  const [providerEdits, setProviderEdits] = useState<
    Record<
      string,
      { mode: PaymentProviderStatusItem['mode']; isEnabled: boolean; merchantName: string; merchantCode: string; instructions: string }
    >
  >({});

  async function loadAll() {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ period });
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);

      const [overviewRes, commRes, msgRes] = await Promise.all([
        apiFetch<AdminFinancialOverviewData>(`/api/admin/financial-overview?${qs.toString()}`),
        apiFetch<{ commissions: CommissionItem[] }>('/api/admin/commissions'),
        apiFetch<{ messages: ReportedMessageRow[] }>('/api/admin/messages/reported'),
      ]);
      setData(overviewRes);
      setCommissions(commRes.commissions);
      setReportedMsgs(msgRes.messages);

      const map: typeof providerEdits = {};
      for (const p of overviewRes.paymentProviders) {
        map[p.providerCode] = {
          mode: p.mode,
          isEnabled: p.isEnabled,
          merchantName: p.merchantName,
          merchantCode: p.merchantCode,
          instructions: p.instructions,
        };
      }
      setProviderEdits(map);
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to load financial overview.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [period]);

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    const numericRate = Number(policyRate);
    if (numericRate > 0 && !confirmPolicyActivation) {
      onFeedback(
        'error',
        'Please check the Super Admin confirmation box to acknowledge the effective date and non-retroactive policy before activating a commission fee.'
      );
      return;
    }

    setSavingPolicy(true);
    try {
      const res = await apiFetch<{ isScheduledFuture?: boolean }>('/api/admin/commission-policies', {
        method: 'POST',
        body: JSON.stringify({
          name: policyName,
          ratePercent: numericRate,
          minCommissionUsd: numericRate === 0 ? 0 : Number(policyMinUsd || 0),
          maxCommissionUsd: numericRate === 0 ? null : policyMaxUsd ? Number(policyMaxUsd) : null,
          applicableTransactionTypes: ['produce_sale'],
          appliesToNewOnly: true,
          effectiveFrom: policyEffectiveDate,
          confirmActivation: numericRate === 0 ? true : confirmPolicyActivation,
          notes: policyNotes,
          activateNow: true,
        }),
      });
      onFeedback(
        'success',
        res.isScheduledFuture
          ? `Scheduled future commission policy "${policyName}" (${numericRate}%) effective ${policyEffectiveDate}. Marketplace remains 0% free until that date.`
          : `Saved commission policy "${policyName}" (${numericRate}%).`
      );
      setPolicyNotes('');
      setConfirmPolicyActivation(false);
      await loadAll();
      await onRefreshGovernance();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to create policy.');
    } finally {
      setSavingPolicy(false);
    }
  }

  async function handleRestoreFreeLaunch() {
    setSavingPolicy(true);
    try {
      await apiFetch('/api/admin/commission-policies', {
        method: 'POST',
        body: JSON.stringify({
          name: 'AgriBridge Free-Launch Policy',
          ratePercent: 0,
          minCommissionUsd: 0,
          maxCommissionUsd: null,
          applicableTransactionTypes: ['produce_sale'],
          appliesToNewOnly: true,
          effectiveFrom: todayYmd,
          confirmActivation: true,
          notes:
            'Official Free-Launch Policy restored: 0% marketplace commission, zero hidden fees, direct buyer-to-farmer payments.',
          activateNow: true,
        }),
      });
      setPolicyName('AgriBridge Free-Launch Policy');
      setPolicyRate('0.00');
      setPolicyMinUsd('0.00');
      setPolicyMaxUsd('');
      setConfirmPolicyActivation(false);
      onFeedback('success', 'Restored 0% AgriBridge Free-Launch Policy.');
      await loadAll();
      await onRefreshGovernance();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to restore free-launch policy.');
    } finally {
      setSavingPolicy(false);
    }
  }

  async function handleCommissionDecision(
    id: string,
    decision: 'confirm_paid' | 'dispute' | 'waive',
    notes?: string
  ) {
    try {
      await apiFetch(`/api/commissions/${id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, notes }),
      });
      setDisputingCommId(null);
      setCommDecisionNote('');
      onFeedback(
        'success',
        decision === 'confirm_paid'
          ? 'Commission payment verified and official commission receipt issued.'
          : decision === 'waive'
            ? 'Commission waived and recorded in audit trail.'
            : 'Commission marked as disputed.'
      );
      await loadAll();
      await onRefreshGovernance();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Failed to update commission.');
    }
  }

  async function handleSaveProvider(code: 'orange_money_liberia' | 'mtn_momo_liberia') {
    const edit = providerEdits[code];
    if (!edit) return;
    try {
      await apiFetch(`/api/admin/payment-providers/${code}`, {
        method: 'PATCH',
        body: JSON.stringify(edit),
      });
      onFeedback('success', `Updated ${code.replace(/_/g, ' ')} merchant settings.`);
      await loadAll();
      await onRefreshGovernance();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Failed to update provider.');
    }
  }

  async function handleModerateMsg(messageId: string, status: 'reviewed_clean' | 'flagged_hidden') {
    try {
      await apiFetch(`/api/admin/messages/${messageId}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onFeedback('success', `Message moderation status updated to ${status.replace('_', ' ')}.`);
      await loadAll();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to moderate message.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Live Filter Bar */}
      <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#16834B]">
              Super Admin Financial &amp; Commission Command
            </p>
            <h2 className="font-display text-xl font-bold text-[#123B2A] flex items-center gap-2 mt-0.5">
              <LineChart className="w-5 h-5 text-[#16834B]" />
              <span>Financial Overview, Direct Payments &amp; Commission Revenue</span>
            </h2>
            <p className="text-xs text-[#51635B] mt-0.5">
              Live database figures from Neon PostgreSQL. Direct Buyer-to-Farmer produce payments
              and AgriBridge Commission Revenue are strictly separated (test records excluded).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as typeof period)}
              className="px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-[#F8F7F0]"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From date"
              className="px-2.5 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-[#F8F7F0]"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To date"
              className="px-2.5 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-[#F8F7F0]"
            />
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#123B2A] text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </section>

      {loading && !data ? (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-8 text-sm text-[#51635B]">
          Loading live Neon PostgreSQL financial analytics...
        </div>
      ) : data ? (
        <>
          {/* OFFICIAL FREE-LAUNCH STATUS BANNER & SEPARATED TOP KPIs */}
          {(() => {
            const currentRate =
              data.financialPerformance.currentCommissionRatePercent ??
              Number(data.activePolicy?.ratePercent ?? 0);
            const isFreeLaunch = data.financialPerformance.isFreeLaunchActive ?? currentRate === 0;
            const completedSalesUsd =
              data.financialPerformance.directFarmerPayments.completedSalesValueUsd ??
              data.marketplacePerformance.completedSalesValueUsd ??
              0;
            const otherRevenueUsd = data.financialPerformance.otherPlatformRevenueUsd ?? 0;

            return (
              <>
                <section
                  className={`rounded-xl p-5 border flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 ${
                    isFreeLaunch
                      ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]'
                      : 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
                  }`}
                >
                  <div className="space-y-1">
                    <p className="text-sm font-extrabold tracking-wide uppercase">
                      {isFreeLaunch
                        ? 'AGRIBRIDGE MARKETPLACE — CURRENTLY FREE'
                        : `ACTIVE MARKETPLACE COMMISSION: ${currentRate.toFixed(2)}%`}
                    </p>
                    <p className="text-xs leading-relaxed">
                      {isFreeLaunch
                        ? 'Free-Launch Policy is active: 0% marketplace commission, $0.00 commission collected, zero commission debts or hidden fees. Buyers pay farmers directly.'
                        : `Policy "${data.activePolicy?.name}" applies strictly to new qualifying orders from its effective date onward (never retroactively).`}
                    </p>
                    {data.scheduledPolicy && (
                      <p className="text-xs font-semibold">
                        Scheduled Future Policy: &ldquo;{data.scheduledPolicy.name}&rdquo; (
                        {Number(data.scheduledPolicy.ratePercent).toFixed(2)}%) effective{' '}
                        {new Date(data.scheduledPolicy.effectiveFrom).toLocaleDateString()} — does
                        not affect orders placed before that date.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                    <span className="px-3 py-1.5 rounded-lg bg-white border border-current/20 font-mono font-bold">
                      Rate: {currentRate.toFixed(2)}%
                    </span>
                    <span className="px-3 py-1.5 rounded-lg bg-white border border-current/20 font-mono font-bold">
                      Commission Collected: $
                      {data.financialPerformance.agriBridgeCommissions.commissionCollectedUsd.toFixed(2)}
                    </span>
                  </div>
                </section>

                {/* REQUIRED SEPARATED SUMMARY CARDS (FARMER TRADE VS AGRIBRIDGE REVENUE) */}
                <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
                  <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#51635B]">
                      Total Produce Transaction Value
                    </p>
                    <p className="text-xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
                      ${data.financialPerformance.directFarmerPayments.grossProduceOrderValueUsd.toFixed(2)}
                    </p>
                    <p className="text-[11px] text-[#51635B] mt-0.5">
                      Confirmed Direct: $
                      {data.financialPerformance.directFarmerPayments.confirmedDirectPaymentsUsd.toFixed(2)}
                    </p>
                  </div>

                  <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#166534]">
                      Total Completed Sales
                    </p>
                    <p className="text-xl font-bold font-mono tabular-nums text-[#166534] mt-1">
                      ${completedSalesUsd.toFixed(2)}
                    </p>
                    <p className="text-[11px] text-[#51635B] mt-0.5">
                      {data.marketplacePerformance.completedOrdersCount} completed order(s)
                    </p>
                  </div>

                  <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#123B2A]">
                      Total AgriBridge Commission Collected
                    </p>
                    <p className="text-xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
                      ${data.financialPerformance.agriBridgeCommissions.commissionCollectedUsd.toFixed(2)}
                    </p>
                    <p className="text-[11px] text-[#51635B] mt-0.5">
                      {isFreeLaunch ? '$0 during free launch' : 'Verified merchant transfers'}
                    </p>
                  </div>

                  <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#16834B]">
                      Current Marketplace Commission Rate
                    </p>
                    <p className="text-xl font-bold font-mono tabular-nums text-[#16834B] mt-1">
                      {currentRate.toFixed(2)}%
                    </p>
                    <p className="text-[11px] text-[#51635B] mt-0.5">
                      {isFreeLaunch ? 'Free-Launch Growth Phase' : data.activePolicy?.name}
                    </p>
                  </div>

                  <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#51635B]">
                      Other Legitimate Platform Revenue
                    </p>
                    <p className="text-xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
                      ${otherRevenueUsd.toFixed(2)}
                    </p>
                    <p className="text-[11px] text-[#51635B] mt-0.5">
                      No other active revenue fees
                    </p>
                  </div>
                </section>
              </>
            );
          })()}

          {/* STRICTLY SEPARATED FINANCIAL BREAKDOWN CARDS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Section A: Direct Buyer-to-Farmer Payments (AgriBridge does NOT hold these funds) */}
            <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
              <div className="border-b border-[#E6ECE3] pb-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16834B]">
                  Direct Produce Trade (Paid Directly Buyer → Farmer)
                </p>
                <h3 className="font-display text-base font-bold text-[#123B2A]">
                  Direct Farmer Payment Volume
                </h3>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-[#F8F7F0] border border-[#E6ECE3]">
                  <p className="text-xs text-[#51635B]">Gross Produce Order Value</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
                    ${data.financialPerformance.directFarmerPayments.grossProduceOrderValueUsd.toFixed(2)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0]">
                  <p className="text-xs text-[#166534]">Confirmed Direct Payments</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#166534] mt-1">
                    ${data.financialPerformance.directFarmerPayments.confirmedDirectPaymentsUsd.toFixed(2)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE]">
                  <p className="text-xs text-[#1E40AF]">Reported (Awaiting Farmer)</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#1E40AF] mt-1">
                    ${data.financialPerformance.directFarmerPayments.reportedAwaitingConfirmationUsd.toFixed(2)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
                  <p className="text-xs text-[#991B1B]">Disputed Direct Payments</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#991B1B] mt-1">
                    ${data.financialPerformance.directFarmerPayments.disputedDirectPaymentsUsd.toFixed(2)}
                  </p>
                </div>
              </div>
            </section>

            {/* Section B: AgriBridge Commission Revenue */}
            <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
              <div className="border-b border-[#E6ECE3] pb-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D97706]">
                  AgriBridge Platform Revenue (Strictly Separate from Farmer Sales)
                </p>
                <h3 className="font-display text-base font-bold text-[#123B2A]">
                  AgriBridge Commission Revenue &amp; Balances
                </h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-[#F8F7F0] border border-[#E6ECE3]">
                  <p className="text-xs text-[#51635B]">Commission Earned</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
                    ${data.financialPerformance.agriBridgeCommissions.commissionEarnedUsd.toFixed(2)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0]">
                  <p className="text-xs text-[#166534]">Commission Collected</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#166534] mt-1">
                    ${data.financialPerformance.agriBridgeCommissions.commissionCollectedUsd.toFixed(2)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE]">
                  <p className="text-xs text-[#1E40AF]">Reported (Verify)</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#1E40AF] mt-1">
                    ${data.financialPerformance.agriBridgeCommissions.commissionReportedAwaitingAdminUsd.toFixed(2)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]">
                  <p className="text-xs text-[#92400E]">Payable Balance</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#92400E] mt-1">
                    ${data.financialPerformance.agriBridgeCommissions.commissionOutstandingPayableUsd.toFixed(2)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F8F7F0] border border-[#E6ECE3]">
                  <p className="text-xs text-[#51635B]">Not Yet Due</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#123B2A] mt-1">
                    ${data.financialPerformance.agriBridgeCommissions.commissionNotYetDueUsd.toFixed(2)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
                  <p className="text-xs text-[#991B1B]">Disputed / Waived</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-[#991B1B] mt-1">
                    ${data.financialPerformance.agriBridgeCommissions.commissionDisputedUsd.toFixed(2)} /{' '}
                    ${data.financialPerformance.agriBridgeCommissions.commissionWaivedUsd.toFixed(2)}
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Marketplace Performance Strip */}
          <section className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {[
              { label: 'Approved Farmers', val: data.marketplacePerformance.approvedFarmersCount },
              { label: 'Approved Buyers', val: data.marketplacePerformance.approvedBuyersCount },
              { label: 'Listing Views', val: data.marketplacePerformance.listingViewsCount },
              {
                label: 'Quotations / Conv.',
                val: `${data.marketplacePerformance.quotationsSubmittedCount} (${data.marketplacePerformance.quotationConversionRatePercent}%)`,
              },
              {
                label: 'Orders (Completed)',
                val: `${data.marketplacePerformance.totalOrdersCount} (${data.marketplacePerformance.completedOrdersCount})`,
              },
              {
                label: 'Avg Order Value',
                val: `$${data.marketplacePerformance.averageOrderValueUsd.toFixed(2)}`,
              },
            ].map((item) => (
              <div key={item.label} className="bg-white border border-[#DCE2D8] rounded-xl p-4">
                <p className="text-[11px] text-[#51635B]">{item.label}</p>
                <p className="text-lg font-bold font-mono tabular-nums text-[#123B2A] mt-1">
                  {item.val}
                </p>
              </div>
            ))}
          </section>

          {/* Commission Policy Configuration + Payment Provider Readiness */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={(e) => void handleSavePolicy(e)}
              className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-[#123B2A] flex items-center gap-2">
                    <BadgeDollarSign className="w-4 h-4 text-[#16834B]" />
                    <span>Platform Pricing &amp; Commission Policy</span>
                  </h3>
                  <p className="text-xs text-[#51635B] mt-0.5">
                    Currently 0% for Free Launch. Activating a future commission requires Super
                    Admin confirmation, an announced effective date, and never applies
                    retroactively.
                  </p>
                </div>
                {Number(data.activePolicy?.ratePercent ?? 0) > 0 && (
                  <button
                    type="button"
                    disabled={savingPolicy}
                    onClick={() => void handleRestoreFreeLaunch()}
                    className="px-3 py-1.5 rounded-lg border border-[#16834B] text-[#16834B] text-xs font-semibold hover:bg-[#ECFDF5] cursor-pointer"
                  >
                    Restore 0% Free Launch
                  </button>
                )}
              </div>

              {data.activePolicy && (
                <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534]">
                  <strong>Current Effective Policy:</strong> {data.activePolicy.name} —{' '}
                  <span className="font-mono font-bold">
                    {Number(data.activePolicy.ratePercent).toFixed(2)}%
                  </span>{' '}
                  (Effective{' '}
                  {new Date(data.activePolicy.effectiveFrom).toLocaleDateString()} · Min $
                  {Number(data.activePolicy.minCommissionUsd).toFixed(2)}
                  {data.activePolicy.maxCommissionUsd !== null
                    ? `, Max $${Number(data.activePolicy.maxCommissionUsd).toFixed(2)}`
                    : ''}
                  )
                </div>
              )}

              {data.scheduledPolicy && (
                <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
                  <strong>Scheduled Future Policy:</strong> {data.scheduledPolicy.name} —{' '}
                  <span className="font-mono font-bold">
                    {Number(data.scheduledPolicy.ratePercent).toFixed(2)}%
                  </span>{' '}
                  starting{' '}
                  <span className="font-semibold">
                    {new Date(data.scheduledPolicy.effectiveFrom).toLocaleDateString()}
                  </span>{' '}
                  (New orders from that date onward only).
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                    Policy Name
                  </label>
                  <input
                    type="text"
                    required
                    value={policyName}
                    onChange={(e) => setPolicyName(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-[#F8F7F0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                    Rate Percentage (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.1"
                    required
                    value={policyRate}
                    onChange={(e) => setPolicyRate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCE2D8] bg-[#F8F7F0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                    Effective Date (Non-Retroactive)
                  </label>
                  <input
                    type="date"
                    min={todayYmd}
                    required
                    value={policyEffectiveDate}
                    onChange={(e) => setPolicyEffectiveDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCE2D8] bg-[#F8F7F0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                    Minimum Fee (USD)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={Number(policyRate) === 0}
                    value={policyMinUsd}
                    onChange={(e) => setPolicyMinUsd(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                    Max Cap (USD, Optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="No cap"
                    disabled={Number(policyRate) === 0}
                    value={policyMaxUsd}
                    onChange={(e) => setPolicyMaxUsd(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] disabled:opacity-60"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                    Policy Communication &amp; Effective Notice{' '}
                    {Number(policyRate) > 0 ? '(Required)' : '(Optional)'}
                  </label>
                  <input
                    type="text"
                    required={Number(policyRate) > 0}
                    placeholder="e.g. Announced 2% marketplace fee effective July 1 for new orders only"
                    value={policyNotes}
                    onChange={(e) => setPolicyNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-[#F8F7F0]"
                  />
                </div>
              </div>

              {Number(policyRate) > 0 && (
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmPolicyActivation}
                    onChange={(e) => setConfirmPolicyActivation(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    <strong>Super Admin Confirmation:</strong> I confirm activating/scheduling a{' '}
                    <strong>{Number(policyRate).toFixed(2)}%</strong> commission effective{' '}
                    <strong>{policyEffectiveDate}</strong>. This applies strictly to qualifying
                    new orders from that date onward and will <strong>never</strong> be applied
                    retroactively to prior transactions.
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={savingPolicy}
                className="px-4 py-2 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
              >
                {savingPolicy
                  ? 'Saving Policy...'
                  : Number(policyRate) === 0
                    ? 'Save 0% Free-Launch Policy'
                    : policyEffectiveDate > todayYmd
                      ? 'Schedule Future Commission Policy'
                      : 'Confirm & Activate Commission Policy'}
              </button>
            </form>

            {/* Mobile Money Payment Provider Readiness */}
            <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#123B2A] flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[#16834B]" />
                  <span>Mobile Money Provider Readiness &amp; Merchant Codes</span>
                </h3>
                <p className="text-xs text-[#51635B] mt-0.5">
                  Configure Orange Money Liberia &amp; MTN Mobile Money Liberia merchant codes for
                  commission settlement. Live API automation remains gated until official API keys
                  are configured in environment variables.
                </p>
              </div>

              <div className="space-y-4">
                {data.paymentProviders.map((prov) => {
                  const edit = providerEdits[prov.providerCode];
                  if (!edit) return null;
                  return (
                    <div
                      key={prov.providerCode}
                      className="p-4 rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#123B2A]">{prov.displayName}</span>
                        <span className="text-[11px] font-semibold text-[#16834B]">
                          {prov.readinessLabel}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={edit.mode}
                          onChange={(e) =>
                            setProviderEdits((prev) => ({
                              ...prev,
                              [prov.providerCode]: {
                                ...edit,
                                mode: e.target.value as PaymentProviderStatusItem['mode'],
                              },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded border border-[#DCE2D8] bg-white"
                        >
                          <option value="disabled">Disabled</option>
                          <option value="manual_merchant">Manual Merchant Arrangement</option>
                          <option value="sandbox_ready">Sandbox Ready</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Merchant Account Name"
                          value={edit.merchantName}
                          onChange={(e) =>
                            setProviderEdits((prev) => ({
                              ...prev,
                              [prov.providerCode]: { ...edit, merchantName: e.target.value },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded border border-[#DCE2D8] bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Merchant Code / Phone"
                          value={edit.merchantCode}
                          onChange={(e) =>
                            setProviderEdits((prev) => ({
                              ...prev,
                              [prov.providerCode]: { ...edit, merchantCode: e.target.value },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded border border-[#DCE2D8] bg-white font-mono"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          type="text"
                          placeholder="Payment instructions shown to farmers..."
                          value={edit.instructions}
                          onChange={(e) =>
                            setProviderEdits((prev) => ({
                              ...prev,
                              [prov.providerCode]: { ...edit, instructions: e.target.value },
                            }))
                          }
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded border border-[#DCE2D8] bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveProvider(prov.providerCode)}
                          className="px-3 py-1.5 rounded bg-[#123B2A] text-white font-semibold cursor-pointer"
                        >
                          Save Provider
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Commission Verification Queue */}
          <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#123B2A] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#16834B]" />
                <span>Commission Verification &amp; Settlement Queue ({commissions.length})</span>
              </h3>
              <p className="text-xs text-[#51635B] mt-0.5">
                Verify farmer commission transfers before issuing official commission receipts.
              </p>
            </div>

            {commissions.length === 0 ? (
              <p className="text-xs text-[#51635B]">No commissions recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E6ECE3]">
                {commissions.map((c) => (
                  <div key={c.id} className="py-3.5 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#123B2A]">
                          {c.commissionCode} · {c.farmerName} ({c.orderCode} — {c.productName})
                        </p>
                        <p className="text-xs text-[#51635B]">
                          Status:{' '}
                          <span className="font-semibold uppercase text-[#123B2A]">
                            {c.status.replace(/_/g, ' ')}
                          </span>{' '}
                          · {c.calculationBasis}
                          {c.transactionReference
                            ? ` · Ref: ${c.transactionReference} (${c.merchantPaymentMethod})`
                            : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#123B2A]">
                          ${Number(c.commissionAmount).toFixed(2)}
                        </span>
                        {c.hasEvidence && (
                          <a
                            href={`/api/commissions/${c.id}/evidence`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#DCE2D8] text-xs font-semibold text-[#123B2A]"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Proof</span>
                          </a>
                        )}
                        {c.status === 'payment_reported' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleCommissionDecision(c.id, 'confirm_paid')}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[#16834B] text-white text-xs font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Verify &amp; Issue Receipt</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDisputingCommId(c.id)}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded border border-[#FECACA] text-[#991B1B] text-xs font-semibold cursor-pointer"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              <span>Dispute</span>
                            </button>
                          </>
                        )}
                        {['payable', 'not_yet_due', 'disputed'].includes(c.status) && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleCommissionDecision(
                                c.id,
                                'waive',
                                'Waived by Super Admin'
                              )
                            }
                            className="px-2.5 py-1 rounded border border-[#DCE2D8] text-xs font-semibold text-[#51635B] cursor-pointer"
                          >
                            Waive
                          </button>
                        )}
                      </div>
                    </div>

                    {disputingCommId === c.id && (
                      <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder="Reason for disputing commission payment..."
                          value={commDecisionNote}
                          onChange={(e) => setCommDecisionNote(e.target.value)}
                          className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded border border-[#FECACA] bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setDisputingCommId(null)}
                          className="px-2.5 py-1.5 text-xs text-[#51635B] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCommissionDecision(c.id, 'dispute', commDecisionNote)
                          }
                          className="px-3 py-1.5 rounded bg-[#991B1B] text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm Dispute
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Time Series & County Analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-3 overflow-x-auto">
              <h3 className="font-display text-base font-bold text-[#123B2A]">
                Period Breakdown ({period})
              </h3>
              {data.timeSeries.length === 0 ? (
                <p className="text-xs text-[#51635B]">No transaction periods recorded yet.</p>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[#DCE2D8] text-[#51635B]">
                      <th className="py-2 pr-3">Period</th>
                      <th className="py-2 pr-3 text-right">Orders</th>
                      <th className="py-2 pr-3 text-right">Direct Farmer ($)</th>
                      <th className="py-2 text-right">Comm. Collected ($)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECE3]">
                    {data.timeSeries.map((row) => (
                      <tr key={row.label}>
                        <td className="py-2 pr-3 font-mono font-semibold text-[#123B2A]">
                          {row.label}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono">{row.ordersCount}</td>
                        <td className="py-2 pr-3 text-right font-mono text-[#16834B]">
                          ${row.confirmedDirectFarmerUsd.toFixed(2)}
                        </td>
                        <td className="py-2 text-right font-mono text-[#D97706]">
                          ${row.commissionCollectedUsd.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-3 overflow-x-auto">
              <h3 className="font-display text-base font-bold text-[#123B2A]">
                Most Viewed Listings &amp; Popular Crops
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-[#51635B] mb-2">Top Viewed Produce Lots</p>
                  {data.mostViewedListings.length === 0 ? (
                    <p className="text-[#51635B]">No listing views recorded yet.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {data.mostViewedListings.map((l) => (
                        <li key={l.listingId} className="flex justify-between gap-2">
                          <span className="truncate text-[#123B2A] font-medium">
                            {l.cropName} ({l.countyName})
                          </span>
                          <span className="font-mono font-bold">{l.views}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <p className="font-semibold text-[#51635B] mb-2">Popular Crops by Volume</p>
                  {data.popularCrops.length === 0 ? (
                    <p className="text-[#51635B]">No crop orders recorded yet.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {data.popularCrops.map((c) => (
                        <li key={c.cropName} className="flex justify-between gap-2">
                          <span className="truncate text-[#123B2A] font-medium">{c.cropName}</span>
                          <span className="font-mono font-bold text-[#16834B]">
                            ${c.volumeUsd.toFixed(2)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Reported Messages Moderation Queue */}
          <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-[#123B2A]">
              Reported Trade Messages ({reportedMsgs.length})
            </h3>
            {reportedMsgs.length === 0 ? (
              <p className="text-xs text-[#51635B]">No reported messages awaiting moderation.</p>
            ) : (
              <div className="divide-y divide-[#E6ECE3]">
                {reportedMsgs.map((m) => (
                  <div
                    key={m.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#123B2A]">
                        {m.subject} · {m.senderName} → {m.recipientName} ({m.moderationStatus})
                      </p>
                      <p className="text-[#202B27] mt-0.5">&ldquo;{m.body}&rdquo;</p>
                      <p className="text-[#991B1B] mt-0.5">
                        Reported by {m.reportedByName}: {m.reportReason}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleModerateMsg(m.id, 'reviewed_clean')}
                        className="px-2.5 py-1 rounded border border-[#DCE2D8] text-[#123B2A] font-semibold cursor-pointer"
                      >
                        Mark Clean
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerateMsg(m.id, 'flagged_hidden')}
                        className="px-2.5 py-1 rounded bg-[#991B1B] text-white font-semibold cursor-pointer"
                      >
                        Hide Message
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
