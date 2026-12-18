import { useMemo, useState } from 'react';
import { BarChart3, Download, Printer } from 'lucide-react';
import type {
  FarmCropItem,
  FarmerSalesSummary,
  FarmItem,
  OrderItem,
  PaymentItem,
  ProduceListingItem,
  UserProfile,
} from '../../../types/agribridge.ts';

interface FarmerReportsTabProps {
  user: UserProfile;
  farms: FarmItem[];
  farmCrops: FarmCropItem[];
  myListings: ProduceListingItem[];
  orders: OrderItem[];
  payments: PaymentItem[];
  salesSummary: FarmerSalesSummary | null;
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function FarmerReportsTab({
  user,
  farms,
  farmCrops,
  myListings,
  orders,
  payments,
  salesSummary,
}: FarmerReportsTabProps) {
  const [reportSection, setReportSection] = useState<'all' | 'production' | 'availability' | 'sales'>('all');
  const sellerOrders = useMemo(
    () => orders.filter((o) => o.sellerId === user.id),
    [orders, user.id]
  );

  const reportTotals = useMemo(() => {
    const totalEstimated = farmCrops.reduce(
      (acc, c) => acc + (Number(c.estimatedProduction) || 0),
      0
    );
    const totalProduced = farmCrops.reduce((acc, c) => acc + (Number(c.producedQuantity) || 0), 0);
    const totalHarvested = farmCrops.reduce(
      (acc, c) => acc + (Number(c.actualHarvestedQuantity) || 0),
      0
    );
    const totalAvailable = farmCrops.reduce(
      (acc, c) => acc + (Number(c.availableQuantity) || 0),
      0
    );
    const totalSoldQty = farmCrops.reduce((acc, c) => acc + (Number(c.soldQuantity) || 0), 0);
    const activeListedValue = myListings
      .filter((l) => l.status === 'active')
      .reduce((acc, l) => acc + (Number(l.quantity) || 0) * (Number(l.pricePerUnit) || 0), 0);

    return {
      totalEstimated,
      totalProduced,
      totalHarvested,
      totalAvailable,
      totalSoldQty,
      activeListedValue,
    };
  }, [farmCrops, myListings]);

  function exportProductionCsv() {
    const today = new Date().toISOString().slice(0, 10);
    downloadCsvFile(
      `agribridge_production_harvest_${today}.csv`,
      [
        'Farm Plot',
        'County',
        'Crop Name',
        'Planting Date',
        'Expected Harvest',
        'Last Harvest Date',
        'Estimated Yield',
        'Produced Qty',
        'Harvested Qty',
        'Available Qty',
        'Sold Qty',
        'Unit',
        'Farm Location',
        'Status',
      ],
      farmCrops.map((c) => [
        c.farmName ?? 'Farm Plot',
        c.farmCountyName ?? 'Liberia',
        c.cropName,
        c.plantingDate,
        c.expectedHarvestDate,
        c.harvestDate,
        c.estimatedProduction,
        c.producedQuantity,
        c.actualHarvestedQuantity,
        c.availableQuantity,
        c.soldQuantity,
        c.unit,
        c.farmLocation,
        c.status,
      ])
    );
  }

  function exportSalesCsv() {
    const today = new Date().toISOString().slice(0, 10);
    downloadCsvFile(
      `agribridge_sales_orders_${today}.csv`,
      [
        'Order Code',
        'Product Name',
        'Buyer',
        'Quantity',
        'Unit',
        'Agreed Unit Price USD',
        'Total Value USD',
        'Delivery Location',
        'Order Status',
        'Payment Status',
        'Created At',
      ],
      sellerOrders.map((o) => [
        o.orderCode,
        o.productName,
        o.buyerName,
        o.quantity,
        o.unit,
        o.agreedPricePerUnit,
        o.totalValue,
        o.deliveryLocation,
        o.orderStatus,
        o.paymentStatus,
        o.createdAt,
      ])
    );
  }

  function exportPaymentsCsv() {
    const today = new Date().toISOString().slice(0, 10);
    downloadCsvFile(
      `agribridge_payments_ledger_${today}.csv`,
      [
        'Payment Reference',
        'Order Code',
        'Product Name',
        'Payer Name',
        'Amount USD',
        'Method',
        'Payment Status',
        'Order Status',
        'Notes',
        'Updated At',
      ],
      payments.map((p) => [
        p.reference,
        p.orderCode,
        p.productName,
        p.payerName,
        p.amount,
        p.method,
        p.status,
        p.orderStatus,
        p.notes,
        p.updatedAt,
      ])
    );
  }

  function exportCompleteReportCsv() {
    const today = new Date().toISOString().slice(0, 10);
    const rows: Array<Array<unknown>> = [
      ['FARMER SUMMARY', user.fullName, user.countyName ?? 'Liberia', '', '', ''],
      ['Active Farms', farms.filter((f) => f.status === 'active').length, 'Total Crops', farmCrops.length, 'Gross Sales USD', salesSummary?.grossSalesUsd ?? 0],
      ['Settled Earnings USD', salesSummary?.settledEarningsUsd ?? 0, 'Outstanding USD', salesSummary?.outstandingPaymentsUsd ?? 0, 'Completed Orders', salesSummary?.completedOrdersCount ?? 0],
      [],
      ['CROP PRODUCTION & HARVEST', 'Farm', 'Produced', 'Harvested', 'Available', 'Sold', 'Unit'],
      ...farmCrops.map((c) => [
        c.cropName,
        c.farmName ?? 'Farm Plot',
        c.producedQuantity,
        c.actualHarvestedQuantity,
        c.availableQuantity,
        c.soldQuantity,
        c.unit,
      ]),
      [],
      ['SALES ORDERS', 'Order Code', 'Buyer', 'Quantity', 'Total USD', 'Order Status', 'Payment Status'],
      ...sellerOrders.map((o) => [
        o.productName,
        o.orderCode,
        o.buyerName,
        `${o.quantity} ${o.unit}`,
        o.totalValue,
        o.orderStatus,
        o.paymentStatus,
      ]),
    ];

    downloadCsvFile(
      `agribridge_farmer_report_${today}.csv`,
      ['Section / Item', 'Col 2', 'Col 3', 'Col 4', 'Col 5', 'Col 6', 'Col 7'],
      rows
    );
  }

  return (
    <div className="space-y-6">
      {/* Export Toolbar */}
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <BarChart3 className="w-5 h-5 text-[#15803D] mt-0.5 shrink-0" />
            <div>
              <h2 className="text-lg font-bold text-[#111C16]">
                Production, Harvest &amp; Sales Reports
              </h2>
              <p className="text-xs text-[#4A5D52]">
                Live reports computed from your Neon PostgreSQL farm plots, crop yields, harvest
                inventories, orders, and payment settlements.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={exportProductionCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#15803D]" />
              <span>Production CSV</span>
            </button>
            <button
              type="button"
              onClick={exportSalesCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#15803D]" />
              <span>Sales Orders CSV</span>
            </button>
            <button
              type="button"
              onClick={exportPaymentsCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#15803D]" />
              <span>Payments CSV</span>
            </button>
            <button
              type="button"
              onClick={exportCompleteReportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export All CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#111C16] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAEFE7] rounded-lg self-start print:hidden">
          {(
            [
              { id: 'all', label: 'All Reports' },
              { id: 'production', label: 'Production & Crop Performance' },
              { id: 'availability', label: 'Harvest & Produce Availability' },
              { id: 'sales', label: 'Sales, Orders & Earnings' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReportSection(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                reportSection === tab.id ? 'bg-white text-[#111C16]' : 'text-[#4A5D52]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div className="p-4 rounded-lg border border-[#E2E6DF] bg-[#FAFBF9]">
            <p className="text-xs text-[#4A5D52]">Total Produced Volume</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#111C16] mt-1">
              {reportTotals.totalProduced.toLocaleString()}
            </p>
            <p className="text-[11px] text-[#4A5D52]">
              Est. Target: {reportTotals.totalEstimated.toLocaleString()}
            </p>
          </div>
          <div className="p-4 rounded-lg border border-[#E2E6DF] bg-[#FAFBF9]">
            <p className="text-xs text-[#4A5D52]">Total Harvested / Available</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
              {reportTotals.totalHarvested.toLocaleString()} /{' '}
              {reportTotals.totalAvailable.toLocaleString()}
            </p>
            <p className="text-[11px] text-[#4A5D52]">
              Sold Units: {reportTotals.totalSoldQty.toLocaleString()}
            </p>
          </div>
          <div className="p-4 rounded-lg border border-[#E2E6DF] bg-[#FAFBF9]">
            <p className="text-xs text-[#4A5D52]">Active Listed Stock Value</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#111C16] mt-1">
              ${reportTotals.activeListedValue.toFixed(2)}
            </p>
            <p className="text-[11px] text-[#4A5D52]">
              {myListings.filter((l) => l.status === 'active').length} active lots on market
            </p>
          </div>
          <div className="p-4 rounded-lg border border-[#E2E6DF] bg-[#FAFBF9]">
            <p className="text-xs text-[#4A5D52]">Settled / Gross Sales</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
              ${(salesSummary?.settledEarningsUsd ?? 0).toFixed(2)} / $
              {(salesSummary?.grossSalesUsd ?? 0).toFixed(2)}
            </p>
            <p className="text-[11px] text-[#4A5D52]">
              {salesSummary?.completedOrdersCount ?? 0} completed orders
            </p>
          </div>
        </div>
      </section>

      {(reportSection === 'all' || reportSection === 'production' || reportSection === 'availability') && (
        <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-3">
          <h3 className="text-base font-bold text-[#111C16]">
            Crop Production, Harvest History &amp; Produce Availability
          </h3>
          {farmCrops.length === 0 ? (
            <p className="text-sm text-[#4A5D52]">
              No crop production records available for reporting yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E6DF] text-[#4A5D52]">
                    <th className="py-2 pr-3 font-semibold">Crop</th>
                    <th className="py-2 px-3 font-semibold">Farm Plot</th>
                    <th className="py-2 px-3 font-semibold">Condition</th>
                    <th className="py-2 px-3 font-semibold text-right">Estimated</th>
                    <th className="py-2 px-3 font-semibold text-right">Produced</th>
                    <th className="py-2 px-3 font-semibold text-right">Harvested</th>
                    <th className="py-2 px-3 font-semibold text-right">Available</th>
                    <th className="py-2 px-3 font-semibold text-right">Sold</th>
                    <th className="py-2 pl-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6DF]">
                  {farmCrops.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3 font-semibold text-[#111C16]">{c.cropName}</td>
                      <td className="py-2.5 px-3 text-[#4A5D52]">{c.farmName}</td>
                      <td className="py-2.5 px-3 text-[#4A5D52]">{c.cropCondition || 'Healthy'}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {Number(c.estimatedProduction || 0).toLocaleString()} {c.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {Number(c.producedQuantity || 0).toLocaleString()} {c.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {Number(c.actualHarvestedQuantity || 0).toLocaleString()} {c.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#15803D]">
                        {Number(c.availableQuantity || 0).toLocaleString()} {c.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {Number(c.soldQuantity || 0).toLocaleString()} {c.unit}
                      </td>
                      <td className="py-2.5 pl-3 capitalize">{c.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {(reportSection === 'all' || reportSection === 'sales') && (
        <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-3">
          <h3 className="text-base font-bold text-[#111C16]">
            Sales, Orders &amp; Earnings Report
          </h3>
          {sellerOrders.length === 0 ? (
            <p className="text-sm text-[#4A5D52]">No sales orders recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E6DF] text-[#4A5D52]">
                    <th className="py-2 pr-3 font-semibold">Order</th>
                    <th className="py-2 px-3 font-semibold">Product</th>
                    <th className="py-2 px-3 font-semibold">Buyer</th>
                    <th className="py-2 px-3 font-semibold text-right">Qty</th>
                    <th className="py-2 px-3 font-semibold text-right">Total USD</th>
                    <th className="py-2 px-3 font-semibold">Order Status</th>
                    <th className="py-2 pl-3 font-semibold">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6DF]">
                  {sellerOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-[#111C16]">
                        {o.orderCode}
                      </td>
                      <td className="py-2.5 px-3 text-[#111C16]">{o.productName}</td>
                      <td className="py-2.5 px-3 text-[#4A5D52]">{o.buyerName}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {Number(o.quantity).toLocaleString()} {o.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#15803D]">
                        ${Number(o.totalValue).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 capitalize">{o.orderStatus}</td>
                      <td className="py-2.5 pl-3 capitalize">{o.paymentStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
