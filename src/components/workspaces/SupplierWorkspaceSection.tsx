import { useState } from 'react';
import { AlertTriangle, Pencil } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { InputSupplyItem, SupplyOrderItem } from '../../types/agribridge.ts';

import { OrdersAndInputsSection } from './OrdersAndInputsSection.tsx';
import type { UserProfile } from '../../types/agribridge.ts';

interface SupplierWorkspaceSectionProps {
  user?: UserProfile;
  isApproved: boolean;
  mySupplies: InputSupplyItem[];
  supplyOrders: SupplyOrderItem[];
  activeSection?: string;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
}

export function SupplierWorkspaceSection({
  user,
  isApproved,
  mySupplies,
  supplyOrders,
  activeSection,
  onRunAction,
}: SupplierWorkspaceSectionProps) {
  const [supplyName, setSupplyName] = useState('');
  const [supplyCategory, setSupplyCategory] = useState('Certified Seeds');
  const [supplyUnit, setSupplyUnit] = useState('bag');
  const [supplyPrice, setSupplyPrice] = useState('18.00');
  const [supplyStock, setSupplyStock] = useState('40');
  const [lowThreshold, setLowThreshold] = useState('5');
  const [supplyDescription, setSupplyDescription] = useState('');

  const [editingSupply, setEditingSupply] = useState<InputSupplyItem | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editStock, setEditStock] = useState('');
  const [editThreshold, setEditThreshold] = useState('');
  const [editDescription, setEditDescription] = useState('');

  const totalSales = supplyOrders
    .filter((o) => o.deliveryStatus !== 'cancelled')
    .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
  const lowStockCount = mySupplies.filter((s) => s.lowStock).length;

  const showKpis = !activeSection || activeSection === 'dashboard' || activeSection === 'inventory';
  const showAddForm = !activeSection || activeSection === 'add_product';
  const showCatalog =
    !activeSection ||
    activeSection === 'dashboard' ||
    activeSection === 'catalog' ||
    activeSection === 'inventory';
  const showOrdersReceived = activeSection === 'orders_received' || activeSection === 'dashboard';
  const displayedSupplies =
    activeSection === 'inventory'
      ? [...mySupplies].sort((a, b) => Number(b.lowStock ?? false) - Number(a.lowStock ?? false))
      : mySupplies;

  return (
    <div className="space-y-6">
      {showKpis && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E2E6DF] rounded-xl p-4">
            <p className="text-xs text-[#4A5D52]">Catalog Items</p>
            <p className="text-xl font-bold font-mono text-[#111C16] mt-1">{mySupplies.length}</p>
          </div>
          <div className="bg-white border border-[#E2E6DF] rounded-xl p-4">
            <p className="text-xs text-[#4A5D52]">Low-Stock Alerts</p>
            <p className="text-xl font-bold font-mono text-[#B45309] mt-1">{lowStockCount}</p>
          </div>
          <div className="bg-white border border-[#E2E6DF] rounded-xl p-4">
            <p className="text-xs text-[#4A5D52]">Input Orders</p>
            <p className="text-xl font-bold font-mono text-[#111C16] mt-1">{supplyOrders.length}</p>
          </div>
          <div className="bg-white border border-[#E2E6DF] rounded-xl p-4">
            <p className="text-xs text-[#4A5D52]">Total Sales Revenue</p>
            <p className="text-xl font-bold font-mono text-[#15803D] mt-1">
              ${totalSales.toFixed(2)}
            </p>
          </div>
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onRunAction(async () => {
              await apiFetch('/api/supplies', {
                method: 'POST',
                body: JSON.stringify({
                  name: supplyName,
                  category: supplyCategory,
                  unit: supplyUnit,
                  pricePerUnit: Number(supplyPrice),
                  stockQuantity: Number(supplyStock),
                  lowStockThreshold: Number(lowThreshold),
                  description: supplyDescription,
                }),
              });
              setSupplyName('');
              setSupplyDescription('');
            }, 'Agricultural input supply published.');
          }}
          className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4"
        >
          <h2 className="text-lg font-bold text-[#111C16]">Add Farm Input Product</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Product Name (e.g. NERICA-L19 Rice Seed)"
              value={supplyName}
              onChange={(e) => setSupplyName(e.target.value)}
              className="sm:col-span-2 px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
            />
            <select
              value={supplyCategory}
              onChange={(e) => setSupplyCategory(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
            >
              <option>Certified Seeds</option>
              <option>Organic &amp; Mineral Fertilizer</option>
              <option>Hand Tools &amp; Equipment</option>
              <option>Post-Harvest Storage Bags</option>
            </select>
            <input
              type="text"
              placeholder="Unit (bag, bottle, set)"
              value={supplyUnit}
              onChange={(e) => setSupplyUnit(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
            />
            <input
              type="number"
              step="0.01"
              required
              placeholder="Price USD"
              value={supplyPrice}
              onChange={(e) => setSupplyPrice(e.target.value)}
              className="px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
            />
            <input
              type="number"
              min="0"
              required
              placeholder="Stock Qty"
              value={supplyStock}
              onChange={(e) => setSupplyStock(e.target.value)}
              className="px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
            />
            <input
              type="number"
              min="1"
              placeholder="Low Stock Alert Threshold"
              value={lowThreshold}
              onChange={(e) => setLowThreshold(e.target.value)}
              className="px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
            />
            <input
              type="text"
              placeholder="Usage notes / specifications"
              value={supplyDescription}
              onChange={(e) => setSupplyDescription(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
            />
          </div>
          <button
            type="submit"
            disabled={!isApproved}
            className="px-4 py-2.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
          >
            Publish Supply Product
          </button>
        </form>
      )}

      {showOrdersReceived && user && (
        <OrdersAndInputsSection
          user={user}
          orders={[]}
          supplyOrders={supplyOrders}
          offers={[]}
          onRunAction={onRunAction}
        />
      )}

      {showCatalog && (
        <div className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
          <h3 className="text-base font-bold text-[#111C16]">
            {activeSection === 'inventory'
              ? `Inventory Stock Monitor (${displayedSupplies.length})`
              : `My Product Catalog (${displayedSupplies.length})`}
          </h3>
          {displayedSupplies.length === 0 ? (
            <p className="text-sm text-[#4A5D52]">No input products published yet.</p>
          ) : (
            <div className="divide-y divide-[#E2E6DF]">
              {displayedSupplies.map((item) => (
              <div
                key={item.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#111C16]">
                      {item.name} ·{' '}
                      <span className="font-mono text-[#15803D]">
                        ${Number(item.pricePerUnit).toFixed(2)}/{item.unit}
                      </span>
                    </p>
                    {item.lowStock && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309]">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Low Stock ({item.stockQuantity} left)
                      </span>
                    )}
                    {item.isActive === false && (
                      <span className="text-[11px] font-semibold text-[#991B1B]">Inactive</span>
                    )}
                  </div>
                  <p className="text-xs text-[#4A5D52]">
                    {item.category} · Stock: {item.stockQuantity} {item.unit}(s) · Alert below{' '}
                    {item.lowStockThreshold ?? 5}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSupply(item);
                      setEditPrice(String(item.pricePerUnit));
                      setEditStock(String(item.stockQuantity));
                      setEditThreshold(String(item.lowStockThreshold ?? 5));
                      setEditDescription(item.description);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit Stock/Price</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onRunAction(
                        () =>
                          apiFetch(`/api/supplies/${item.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ isActive: item.isActive === false }),
                          }),
                        item.isActive === false
                          ? `${item.name} reactivated.`
                          : `${item.name} deactivated from catalog.`
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#4A5D52] cursor-pointer"
                  >
                    {item.isActive === false ? 'Activate' : 'Deactivate'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        </div>
      )}

      {editingSupply && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch(`/api/supplies/${editingSupply.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    pricePerUnit: Number(editPrice),
                    stockQuantity: Number(editStock),
                    lowStockThreshold: Number(editThreshold),
                    description: editDescription,
                  }),
                });
                setEditingSupply(null);
              }, `Updated ${editingSupply.name}.`);
            }}
            className="w-full max-w-md bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#111C16]">Update {editingSupply.name}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Price (USD)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Stock Quantity</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={editStock}
                  onChange={(e) => setEditStock(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">Low-Stock Alert Threshold</label>
                <input
                  type="number"
                  min="0"
                  value={editThreshold}
                  onChange={(e) => setEditThreshold(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSupply(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[#D4DDD0] text-[#4A5D52] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
