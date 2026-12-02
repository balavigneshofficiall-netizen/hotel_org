"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Grid,
  QrCode,
  RefreshCw,
  Plus,
  Users,
  CheckCircle2,
  Receipt,
  RotateCcw,
  Download,
  Printer,
  Eye,
  Pencil,
  X,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import QrCodeModal from "@/components/admin/QrCodeModal";
import ManualOrderModal from "@/components/admin/ManualOrderModal";

export default function TablesManagementPage() {
  const [tables, setTables] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"ALL" | "AVAILABLE" | "OCCUPIED" | "RESERVED">("ALL");
  const [selectedTableForQr, setSelectedTableForQr] = useState<any | null>(null);
  const [showManualOrderModal, setShowManualOrderModal] = useState(false);
  const [manualOrderTableId, setManualOrderTableId] = useState<number | null>(null);

  // Add Table state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTableNumber, setNewTableNumber] = useState("");
  const [newCapacity, setNewCapacity] = useState<number>(4);
  const [newFloor, setNewFloor] = useState<string>("Main Dining");
  const [addingTable, setAddingTable] = useState(false);

  // Edit Table state
  const [editingTable, setEditingTable] = useState<any | null>(null);
  const [editTableNumber, setEditTableNumber] = useState<string>("");
  const [editCapacity, setEditCapacity] = useState<number>(4);
  const [editFloor, setEditFloor] = useState<string>("Main Dining");
  const [updatingTable, setUpdatingTable] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [resettingTableId, setResettingTableId] = useState<string | number | null>(null);

  const [networkBaseUrl, setNetworkBaseUrl] = useState<string>(
    typeof window !== "undefined" ? window.location.origin : "http://10.117.226.228:3000"
  );

  const fetchTables = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/tables");
      const data = await res.json();
      if (res.ok) {
        setTables(data.tables || []);
        if (data.networkBaseUrl) {
          setNetworkBaseUrl(data.networkBaseUrl);
        }
      }
    } catch (err) {
      console.error("Failed to load tables:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTables();
  }, [fetchTables]);

  // Keep table occupancy synced with real-time order updates
  useEffect(() => {
    const handleUpdate = () => {
      fetchTables();
    };
    window.addEventListener("admin:orderUpdate", handleUpdate);
    window.addEventListener("app:refresh", handleUpdate);
    return () => {
      window.removeEventListener("admin:orderUpdate", handleUpdate);
      window.removeEventListener("app:refresh", handleUpdate);
    };
  }, [fetchTables]);

  const handleResetTable = async (tbl: {
    id: number | string;
    tableNumber: string;
    capacity?: number;
    activeOrdersCount?: number;
    activeOrders?: unknown[];
  }) => {
    const activeCount = tbl.activeOrdersCount || (tbl.activeOrders?.length ?? 0);
    const cap = tbl.capacity || 4;
    const message =
      activeCount > 0
        ? `Reset ${tbl.tableNumber}? This will clear ${activeCount} active order(s), close open sessions, and free all ${cap} seats.`
        : `Mark ${tbl.tableNumber} as Free / Available?`;

    if (!confirm(message)) return;

    try {
      setResettingTableId(tbl.id);
      const res = await fetch("/api/admin/tables", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableId: tbl.id, action: "RESET_TABLE" }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to reset table");
        return;
      }
      await fetchTables();
      window.dispatchEvent(new CustomEvent("admin:orderUpdate"));
    } catch (err) {
      console.error("Failed to reset table:", err);
      alert("Failed to reset table. Please try again.");
    } finally {
      setResettingTableId(null);
    }
  };

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTableNumber.trim()) return;

    try {
      setAddingTable(true);
      const res = await fetch("/api/admin/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableNumber: newTableNumber.trim(),
          capacity: Math.max(1, Number(newCapacity) || 4),
          floor: newFloor.trim() || "Main Dining",
        }),
      });

      if (res.ok) {
        setNewTableNumber("");
        setNewCapacity(4);
        setNewFloor("Main Dining");
        setShowAddModal(false);
        fetchTables();
      }
    } catch (err) {
      console.error("Failed to add table:", err);
    } finally {
      setAddingTable(false);
    }
  };

  const openEditModal = (tbl: any) => {
    setEditingTable(tbl);
    setEditTableNumber(tbl.tableNumber || "");
    setEditCapacity(tbl.capacity || 4);
    setEditFloor(tbl.floor || "Main Dining");
    setEditError(null);
  };

  const handleUpdateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTable) return;

    const occupiedSeats = editingTable.occupiedSeats || 0;
    const nextCap = Math.max(1, Number(editCapacity) || 4);
    if (nextCap < occupiedSeats) {
      setEditError(
        `Cannot reduce capacity to ${nextCap} while ${occupiedSeats} seat(s) are occupied. Reset the table first.`
      );
      return;
    }

    try {
      setUpdatingTable(true);
      setEditError(null);
      const res = await fetch("/api/admin/tables", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableId: editingTable.id,
          tableNumber: editTableNumber.trim(),
          capacity: nextCap,
          floor: editFloor.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setEditError(data.error || "Failed to update table");
        return;
      }

      setEditingTable(null);
      fetchTables();
    } catch (err) {
      console.error("Failed to update table:", err);
      setEditError("Failed to update table");
    } finally {
      setUpdatingTable(false);
    }
  };

  const handleDeleteTable = async (tableId: number) => {
    if (!confirm("Are you sure you want to delete this table?")) return;
    try {
      const res = await fetch(`/api/admin/tables?id=${tableId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to delete table");
        return;
      }
      setEditingTable(null);
      fetchTables();
    } catch (err) {
      console.error("Failed to delete table:", err);
      alert("Failed to delete table");
    }
  };

  const filteredTables = tables.filter((t) => {
    const cap = t.capacity || 4;
    const occupied = t.occupiedSeats || 0;
    const available = t.availableSeats !== undefined ? t.availableSeats : Math.max(0, cap - occupied);
    const isReserved = t.isReserved ?? (t.status === "RESERVED" && occupied === 0);
    if (filter === "ALL") return true;
    if (filter === "AVAILABLE") return !isReserved && available > 0;
    if (filter === "OCCUPIED") return !isReserved && (occupied > 0 || available === 0);
    if (filter === "RESERVED") return isReserved;
    return t.status === filter;
  });

  const currency = "₹";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#E5E2D9] pb-4">
        <div className="min-w-0">
          <h2 className="text-2xl font-black text-[#171717] tracking-tight">
            Tables & Seat Capacities
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Configure member capacities, visual occupancy & printable QR codes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={fetchTables}
            className="p-2 rounded-xl bg-white border border-[#E5E2D9] hover:bg-stone-50 text-[#6B7280] transition"
            title="Refresh tables"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          <button
            onClick={() => {
              setManualOrderTableId(null);
              setShowManualOrderModal(true);
            }}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#12372A] to-[#1e5843] hover:from-[#0d281e] hover:to-[#174635] active:scale-98 text-white text-xs font-black shadow-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <UtensilsCrossed className="w-3.5 h-3.5 text-[#C9A227] shrink-0" />
            <span>New Order</span>
          </button>

          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 rounded-xl bg-white border border-[#E5E2D9] hover:bg-stone-50 text-[#171717] active:scale-98 text-xs font-bold shadow-2xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#12372A] shrink-0" />
            <span>Add Table</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(["ALL", "AVAILABLE", "OCCUPIED", "RESERVED"] as const).map((st) => (
          <button
            key={st}
            onClick={() => setFilter(st)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
              filter === st
                ? "bg-[#12372A] text-white shadow-2xs"
                : "bg-white border border-[#E5E2D9] text-[#6B7280] hover:text-[#171717]"
            }`}
          >
            {st === "ALL" ? "All Tables" : st}
          </button>
        ))}
      </div>

      {/* Tables Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-stretch">
        {filteredTables.map((tbl) => {
          const cap = tbl.capacity || 4;
          const occupied = tbl.occupiedSeats || 0;
          const available = tbl.availableSeats !== undefined ? tbl.availableSeats : Math.max(0, cap - occupied);
          const isReserved = tbl.isReserved ?? (tbl.status === "RESERVED" && occupied === 0);
          const isFull = tbl.isFull ?? (!isReserved && available === 0);
          const isShared = tbl.isShared ?? (!isReserved && occupied > 0 && available > 0);
          const activeOrders = tbl.activeOrders || (tbl.activeOrder ? [tbl.activeOrder] : []);
          const needsReset = occupied > 0 || activeOrders.length > 0 || isFull || isReserved || tbl.status !== "AVAILABLE";
          const isResetting = resettingTableId === tbl.id;

          return (
            <div
              key={tbl.id}
              className={`bg-white rounded-3xl p-4 sm:p-5 border-2 transition-all flex flex-col gap-3.5 h-full min-w-0 overflow-hidden shadow-2xs hover:shadow-md ${
                isFull
                  ? "border-red-200 hover:border-red-400"
                  : isShared
                  ? "border-amber-200 hover:border-amber-400"
                  : isReserved
                  ? "border-slate-300 hover:border-slate-400"
                  : "border-[#E5E2D9] hover:border-[#12372A]/40"
              }`}
            >
              {/* Card top */}
              <div className="flex items-start justify-between gap-2 shrink-0">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h3 className="text-xl font-black text-[#171717] truncate">
                      {tbl.tableNumber}
                    </h3>
                    <button
                      onClick={() => openEditModal(tbl)}
                      className="p-1 rounded-lg hover:bg-stone-100 text-[#6B7280] hover:text-[#12372A] transition shrink-0"
                      title="Edit Seat Capacity"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="text-[11px] text-[#6B7280] flex items-center flex-wrap gap-x-1.5 gap-y-0.5 mt-0.5">
                    <span className="truncate max-w-full">{tbl.floor}</span>
                    <span>·</span>
                    <strong className="text-[#12372A] font-extrabold whitespace-nowrap">{cap} Seats Capacity</strong>
                  </div>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                    isFull
                      ? "bg-red-50 text-red-700 border border-red-200"
                      : isShared
                      ? "bg-amber-50 text-amber-800 border border-amber-200"
                      : isReserved
                      ? "bg-slate-100 text-slate-700 border border-slate-300"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isFull ? "bg-red-500" : isShared ? "bg-amber-500" : isReserved ? "bg-slate-500" : "bg-emerald-500"
                    }`}
                  />
                  <span>
                    {isFull ? "Full" : isShared ? `${available} Free` : isReserved ? "Reserved" : "Free"}
                  </span>
                </span>
              </div>

              {/* Seat occupancy bar */}
              <div className="shrink-0">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#6B7280] mb-1">
                  <span className="truncate">Seats Occupied</span>
                  <span
                    className={`whitespace-nowrap shrink-0 ${
                      isFull ? "text-red-700 font-extrabold" : isShared ? "text-amber-700 font-extrabold" : "text-emerald-700 font-extrabold"
                    }`}
                  >
                    {occupied} / {cap} ({available} free)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-stone-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isFull ? "bg-red-500" : isShared ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${Math.min(100, (occupied / cap) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Active Orders snippet */}
              <div className="flex-1 min-h-0 flex flex-col">
                {activeOrders.length > 0 ? (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {activeOrders.map((ord: any) => (
                      <div key={ord.id} className="bg-[#FAF9F6] rounded-2xl p-2.5 border border-[#E5E2D9] space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-bold text-[#171717] truncate min-w-0">#{ord.orderNumber}</span>
                          <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                            <Users className="w-2.5 h-2.5 text-amber-700 shrink-0" />
                            <span>{ord.guestCount || 1} {ord.guestCount === 1 ? "Guest" : "Guests"}</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[#171717]">
                          <span className="truncate min-w-0 flex-1 text-[11px] font-medium text-[#6B7280]">{ord.customerName}</span>
                          <span className="font-extrabold text-[#12372A] shrink-0 whitespace-nowrap">
                            {currency}{ord.totalAmount?.toFixed(0)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-[#FAF9F6] rounded-2xl p-3 border border-[#E5E2D9] text-center text-xs text-[#6B7280] font-medium">
                    {isReserved ? "Table reserved — reset to seat guests" : `Ready for new guests (${cap} seats free)`}
                  </div>
                )}
              </div>

              {/* Actions row: View QR, Edit Capacity, Reset/Print */}
              <div className="mt-auto pt-2.5 border-t border-black/5 grid grid-cols-2 gap-1.5 shrink-0">
                <button
                  onClick={() => {
                    setManualOrderTableId(tbl.id);
                    setShowManualOrderModal(true);
                  }}
                  disabled={isReserved || (isFull && activeOrders.length === 0)}
                  className="py-2 px-2.5 rounded-xl bg-[#12372A] hover:bg-[#0e2b21] active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-2xs cursor-pointer whitespace-nowrap"
                  title={isReserved ? "Reset reserved table first" : "Punch manual order for this table"}
                >
                  <UtensilsCrossed className="w-3.5 h-3.5 text-[#C9A227] shrink-0" />
                  <span>Order</span>
                </button>

                <button
                  onClick={() => setSelectedTableForQr(tbl)}
                  className="py-2 px-2.5 rounded-xl border border-[#E5E2D9] hover:bg-stone-50 text-[#171717] text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  title="View / Print QR"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#12372A] shrink-0" />
                  <span>QR</span>
                </button>

                <button
                  onClick={() => openEditModal(tbl)}
                  className="py-2 px-2.5 rounded-xl border border-[#E5E2D9] hover:bg-stone-50 text-[#171717] text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  title="Edit Seat Capacity & Details"
                >
                  <Pencil className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>Seats</span>
                </button>

                {needsReset ? (
                  <button
                    onClick={() => handleResetTable(tbl)}
                    disabled={isResetting}
                    className="py-2 px-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 disabled:opacity-50 text-red-600 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    title="Clear active orders and reset table to Free"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 shrink-0 ${isResetting ? "animate-spin" : ""}`} />
                    <span>{isResetting ? "Resetting" : "Reset"}</span>
                  </button>
                ) : (
                  <button
                    onClick={() => setSelectedTableForQr(tbl)}
                    className="py-2 px-2.5 rounded-xl bg-[#12372A] hover:bg-[#0e2b21] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                    title="Print QR"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#C9A227] shrink-0" />
                    <span>Print</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* QR Code Printable Modal */}
      <QrCodeModal
        isOpen={Boolean(selectedTableForQr)}
        onClose={() => setSelectedTableForQr(null)}
        table={selectedTableForQr}
        networkBaseUrl={networkBaseUrl}
      />

      {/* ═══ ADD TABLE MODAL (With Seat Capacity) ═══ */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-5 border border-[#E5E2D9] shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-black text-[#171717]">
                  Add New Dining Table
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Specify table number and maximum seat capacity
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="w-7 h-7 rounded-full bg-stone-100 flex items-center justify-center text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddTable} className="space-y-4">
              {/* Table Number */}
              <div>
                <label className="text-xs font-bold text-[#171717] block mb-1">
                  Table Number / Name
                </label>
                <input
                  type="text"
                  value={newTableNumber}
                  onChange={(e) => setNewTableNumber(e.target.value)}
                  placeholder="e.g. Table 09"
                  className="w-full px-3 py-2 text-xs bg-[#F7F5EF] border border-[#E5E2D9] rounded-xl text-[#171717] font-bold focus:outline-none focus:ring-1 focus:ring-[#12372A]"
                  required
                />
              </div>

              {/* Seat Capacity */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-[#171717]">
                    Seat Capacity (Max Members)
                  </label>
                  <span className="text-xs font-black text-[#12372A] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    {newCapacity} Seats
                  </span>
                </div>

                {/* Quick preset chips */}
                <div className="grid grid-cols-6 gap-1.5 mb-2">
                  {[2, 4, 6, 8, 10, 12].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setNewCapacity(num)}
                      className={`py-1.5 rounded-lg text-xs font-bold transition border ${
                        newCapacity === num
                          ? "bg-[#12372A] text-white border-[#12372A]"
                          : "bg-[#FAF9F6] text-[#171717] border-[#E5E2D9] hover:bg-stone-100"
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>

                {/* Stepper */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewCapacity(Math.max(1, newCapacity - 1))}
                    className="w-9 h-9 rounded-xl border border-[#E5E2D9] bg-stone-50 font-black text-sm flex items-center justify-center hover:bg-stone-100 active:scale-95"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(Math.max(1, parseInt(e.target.value) || 1))}
                    className="flex-1 text-center py-2 text-xs bg-[#F7F5EF] border border-[#E5E2D9] rounded-xl font-black text-[#171717] focus:outline-none focus:ring-1 focus:ring-[#12372A]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setNewCapacity(newCapacity + 1)}
                    className="w-9 h-9 rounded-xl border border-[#E5E2D9] bg-stone-50 font-black text-sm flex items-center justify-center hover:bg-stone-100 active:scale-95"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Floor / Section */}
              <div>
                <label className="text-xs font-bold text-[#171717] block mb-1">
                  Floor / Dining Section
                </label>
                <input
                  type="text"
                  value={newFloor}
                  onChange={(e) => setNewFloor(e.target.value)}
                  placeholder="e.g. Main Dining, AC Hall, Verandah"
                  className="w-full px-3 py-2 text-xs bg-[#F7F5EF] border border-[#E5E2D9] rounded-xl text-[#171717] focus:outline-none focus:ring-1 focus:ring-[#12372A]"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {["Main Dining", "AC Hall", "Verandah", "Rooftop"].map((fl) => (
                    <button
                      key={fl}
                      type="button"
                      onClick={() => setNewFloor(fl)}
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-md transition ${
                        newFloor === fl
                          ? "bg-[#12372A] text-white"
                          : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                      }`}
                    >
                      {fl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-[#6B7280] hover:bg-stone-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingTable}
                  className="px-5 py-2 rounded-xl bg-[#12372A] text-white text-xs font-bold shadow-xs hover:bg-[#0e2b21] flex items-center gap-1.5"
                >
                  {addingTable ? "Creating..." : `Create Table (${newCapacity} Seats)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══ EDIT TABLE MODAL (Update Capacity & Details) ═══ */}
      {editingTable && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingTable(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-5 border border-[#E5E2D9] shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-black text-[#171717]">
                  Edit Table Capacity
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Update seat capacity for {editingTable.tableNumber}
                </p>
              </div>
              <button
                onClick={() => setEditingTable(null)}
                className="w-7 h-7 rounded-full bg-stone-100 flex items-center justify-center text-stone-500 hover:text-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateTable} className="space-y-4">
              {/* Table Name */}
              <div>
                <label className="text-xs font-bold text-[#171717] block mb-1">
                  Table Name
                </label>
                <input
                  type="text"
                  value={editTableNumber}
                  onChange={(e) => setEditTableNumber(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F7F5EF] border border-[#E5E2D9] rounded-xl text-[#171717] font-bold focus:outline-none focus:ring-1 focus:ring-[#12372A]"
                  required
                />
              </div>

              {/* Seat Capacity */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-[#171717]">
                    Max Seat Capacity (Members Allowed)
                  </label>
                  <span className="text-xs font-black text-[#12372A] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    {editCapacity} Seats
                  </span>
                </div>

                {/* Quick preset chips */}
                <div className="grid grid-cols-6 gap-1.5 mb-2">
                  {[2, 4, 6, 8, 10, 12].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setEditCapacity(num)}
                      className={`py-1.5 rounded-lg text-xs font-bold transition border ${
                        editCapacity === num
                          ? "bg-[#12372A] text-white border-[#12372A]"
                          : "bg-[#FAF9F6] text-[#171717] border-[#E5E2D9] hover:bg-stone-100"
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>

                {/* Stepper */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditCapacity(Math.max(1, editCapacity - 1))}
                    className="w-9 h-9 rounded-xl border border-[#E5E2D9] bg-stone-50 font-black text-sm flex items-center justify-center hover:bg-stone-100 active:scale-95"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={editCapacity}
                    onChange={(e) => setEditCapacity(Math.max(1, parseInt(e.target.value) || 1))}
                    className="flex-1 text-center py-2 text-xs bg-[#F7F5EF] border border-[#E5E2D9] rounded-xl font-black text-[#171717] focus:outline-none focus:ring-1 focus:ring-[#12372A]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setEditCapacity(editCapacity + 1)}
                    className="w-9 h-9 rounded-xl border border-[#E5E2D9] bg-stone-50 font-black text-sm flex items-center justify-center hover:bg-stone-100 active:scale-95"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Floor / Section */}
              <div>
                <label className="text-xs font-bold text-[#171717] block mb-1">
                  Floor / Dining Section
                </label>
                <input
                  type="text"
                  value={editFloor}
                  onChange={(e) => setEditFloor(e.target.value)}
                  placeholder="e.g. Main Dining, AC Hall, Verandah"
                  className="w-full px-3 py-2 text-xs bg-[#F7F5EF] border border-[#E5E2D9] rounded-xl text-[#171717] focus:outline-none focus:ring-1 focus:ring-[#12372A]"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {["Main Dining", "AC Hall", "Verandah", "Rooftop"].map((fl) => (
                    <button
                      key={fl}
                      type="button"
                      onClick={() => setEditFloor(fl)}
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-md transition ${
                        editFloor === fl
                          ? "bg-[#12372A] text-white"
                          : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                      }`}
                    >
                      {fl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Currently occupied notice */}
              {editingTable.occupiedSeats > 0 && (
                <div className="bg-amber-50 border border-amber-200 p-2.5 rounded-xl text-[11px] text-amber-900 leading-tight">
                  <strong>Notice:</strong> Currently <strong>{editingTable.occupiedSeats} seats</strong> are in use by active diners.
                  {editCapacity < editingTable.occupiedSeats && (
                    <span className="block text-red-600 font-bold mt-1">
                      ⚠️ Cannot set capacity ({editCapacity}) below currently occupied seats ({editingTable.occupiedSeats}). Reset the table first.
                    </span>
                  )}
                </div>
              )}

              {editError && (
                <div className="bg-red-50 border border-red-200 p-2.5 rounded-xl text-[11px] font-bold text-red-700">
                  {editError}
                </div>
              )}

              {/* Actions */}
              <div className="pt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleDeleteTable(editingTable.id)}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 border border-red-200 flex items-center gap-1 transition"
                  title="Delete Table"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTable(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-[#6B7280] hover:bg-stone-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updatingTable || editCapacity < (editingTable.occupiedSeats || 0)}
                    className="px-5 py-2 rounded-xl bg-[#12372A] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs hover:bg-[#0e2b21] flex items-center gap-1.5"
                  >
                    {updatingTable ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Order Modal */}
      <ManualOrderModal
        isOpen={showManualOrderModal}
        onClose={() => {
          setShowManualOrderModal(false);
          setManualOrderTableId(null);
        }}
        initialTableId={manualOrderTableId}
        onOrderCreated={() => {
          fetchTables();
        }}
      />
    </div>
  );
}
