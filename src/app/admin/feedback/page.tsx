"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Star,
  Search,
  MessageSquare,
  Trash2,
  LayoutGrid,
  List,
  ChevronLeft,
  ChevronRight,
  Phone,
  Sparkles,
  RefreshCw,
  ThumbsUp,
  X,
  Quote,
} from "lucide-react";

interface FeedbackItem {
  id: number;
  hotelId: number;
  orderId?: number | null;
  orderNumber?: string | null;
  tableNumber?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  rating: number;
  tags?: string | null;
  comment?: string | null;
  createdAt: string;
}

interface FeedbackStats {
  total: number;
  avgRating: string;
  positivePercentage: number;
  distribution: Record<number, number>;
  topTags: Array<{ name: string; count: number }>;
}

type RatingFilter = "all" | "positive" | "low" | "5" | "4" | "3" | "2" | "1";

function getInitials(name?: string | null): string {
  if (!name) return "GD";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
}

function getSentimentMeta(rating: number) {
  if (rating >= 5) {
    return {
      label: "Excellent",
      badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
      cardAccent: "border-[#E5E2D9] hover:border-emerald-300",
    };
  }
  if (rating === 4) {
    return {
      label: "Great",
      badgeClass: "bg-teal-50 text-teal-800 border-teal-200",
      cardAccent: "border-[#E5E2D9] hover:border-teal-300",
    };
  }
  if (rating === 3) {
    return {
      label: "Good",
      badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
      cardAccent: "border-amber-200/70 hover:border-amber-300",
    };
  }
  return {
    label: "Needs Follow-up",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    cardAccent: "border-rose-200/80 hover:border-rose-300",
  };
}

export default function AdminFeedbackPage() {
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [stats, setStats] = useState<FeedbackStats>({
    total: 0,
    avgRating: "0.0",
    positivePercentage: 0,
    distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    topTags: [],
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>("all");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(12);

  const fetchFeedback = useCallback(async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) setRefreshing(true);
      const res = await fetch(`/api/feedback?_t=${Date.now()}`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.feedbacks) {
        setFeedbacks(data.feedbacks);
        if (data.stats) {
          setStats(data.stats);
        }
      }
    } catch (err) {
      console.error("Failed to load feedbacks:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      try {
        const res = await fetch(`/api/feedback?_t=${Date.now()}`, { cache: "no-store" });
        const data = await res.json();
        if (active && res.ok && data.feedbacks) {
          setFeedbacks(data.feedbacks);
          if (data.stats) {
            setStats(data.stats);
          }
        }
      } catch (err) {
        console.error("Failed to load feedbacks:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadInitial();
    return () => {
      active = false;
    };
  }, []);

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this guest review permanently?")) return;
    try {
      setDeletingId(id);
      const res = await fetch(`/api/feedback?id=${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setFeedbacks((prev) => prev.filter((f) => f.id !== id));
        await fetchFeedback();
      }
    } catch (err) {
      console.error("Failed to delete feedback:", err);
    } finally {
      setDeletingId(null);
    }
  };

  const handleFilterChange = (nextFilter: RatingFilter) => {
    setRatingFilter(nextFilter);
    setCurrentPage(1);
  };

  const filteredFeedbacks = useMemo(() => {
    return feedbacks.filter((f) => {
      if (ratingFilter === "positive") {
        if (f.rating < 4) return false;
      } else if (ratingFilter === "low") {
        if (f.rating > 2) return false;
      } else if (ratingFilter !== "all") {
        if (f.rating !== Number(ratingFilter)) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return Boolean(
          f.customerName?.toLowerCase().includes(q) ||
            f.customerPhone?.toLowerCase().includes(q) ||
            f.orderNumber?.toLowerCase().includes(q) ||
            f.tableNumber?.toLowerCase().includes(q) ||
            f.comment?.toLowerCase().includes(q) ||
            f.tags?.toLowerCase().includes(q)
        );
      }

      return true;
    });
  }, [feedbacks, ratingFilter, searchQuery]);

  const totalPages = Math.ceil(filteredFeedbacks.length / pageSize) || 1;
  const safePage = Math.min(currentPage, totalPages);
  const paginatedFeedbacks = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredFeedbacks.slice(start, start + pageSize);
  }, [filteredFeedbacks, safePage, pageSize]);

  const lowCount = (stats.distribution[1] || 0) + (stats.distribution[2] || 0);

  return (
    <div className="space-y-4 w-full pb-24">
      {/* 1. Compact Header & Inline Insights Strip */}
      <div className="bg-white rounded-2xl p-4 border border-[#E5E2D9] shadow-2xs space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#12372A] to-[#1E4D3C] text-[#E2B755] flex items-center justify-center shadow-xs border border-[#C9A227]/35 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-black text-[#171717] tracking-tight truncate">
                Guest Feedback
              </h1>
              <p className="text-[11px] text-[#6B7280] truncate">
                {stats.total} {stats.total === 1 ? "review" : "reviews"} · {stats.positivePercentage}% positive
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Compact Emerald-Gold Score Pill */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#12372A] text-white border border-[#C9A227]/35 shadow-2xs">
              <Star className="w-3.5 h-3.5 fill-[#C9A227] text-[#C9A227]" />
              <span className="text-xs font-black">
                {stats.total > 0 ? stats.avgRating : "—"}
              </span>
              <span className="hidden sm:inline text-[10px] font-semibold text-white/70">
                / 5.0
              </span>
            </div>

            <button
              type="button"
              onClick={() => fetchFeedback(true)}
              disabled={refreshing}
              className="w-9 h-9 rounded-xl bg-[#FAF9F6] hover:bg-stone-100 border border-[#E5E2D9] text-[#12372A] flex items-center justify-center transition cursor-pointer"
              title="Refresh feedback"
              aria-label="Refresh feedback"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#C9A227]" : ""}`}
              />
            </button>
          </div>
        </div>

        {/* Top Highlights + Compact Star Filter Strip */}
        <div className="pt-3 border-t border-[#E5E2D9]/80 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Compact Star Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 lg:pb-0">
            {[
              { key: "all" as RatingFilter, label: `All (${stats.total})` },
              { key: "5" as RatingFilter, label: `5★ (${stats.distribution[5] || 0})` },
              { key: "4" as RatingFilter, label: `4★ (${stats.distribution[4] || 0})` },
              { key: "3" as RatingFilter, label: `3★ (${stats.distribution[3] || 0})` },
              { key: "low" as RatingFilter, label: `1–2★ (${lowCount})` },
            ].map((pill) => {
              const active = ratingFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => handleFilterChange(pill.key)}
                  className={`shrink-0 whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer border ${
                    active
                      ? "bg-[#12372A] text-white border-[#12372A] shadow-2xs"
                      : "bg-[#FAF9F6] text-stone-700 border-[#E5E2D9] hover:bg-stone-100"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}

            {stats.topTags.slice(0, 3).map((tag) => (
              <span
                key={tag.name}
                className="hidden xl:inline-flex shrink-0 items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200/80 text-[10px] font-bold text-[#12372A]"
              >
                <ThumbsUp className="w-2.5 h-2.5 text-emerald-600" />
                <span>{tag.name}</span>
                <span className="text-emerald-700/70">({tag.count})</span>
              </span>
            ))}
          </div>

          {/* Search & Cards/Table Toggle */}
          <div className="flex items-center gap-2 flex-1 lg:max-w-md">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search guest, phone, order, table..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#FAF9F6] border border-[#E5E2D9] rounded-xl text-[#171717] focus:outline-none focus:border-[#12372A] focus:bg-white transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCurrentPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-0.5 bg-[#FAF9F6] p-0.5 rounded-xl border border-[#E5E2D9] shrink-0">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`p-1.5 px-2 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-[#12372A] text-white shadow-2xs"
                    : "text-[#6B7280] hover:text-[#171717]"
                }`}
                aria-label="Card view"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`p-1.5 px-2 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer ${
                  viewMode === "table"
                    ? "bg-[#12372A] text-white shadow-2xs"
                    : "text-[#6B7280] hover:text-[#171717]"
                }`}
                aria-label="Table view"
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Table</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Reviews Feed / Table */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-48 rounded-3xl bg-white border border-[#E5E2D9] animate-pulse p-5"
            />
          ))}
        </div>
      ) : filteredFeedbacks.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-[#E5E2D9] space-y-3 shadow-2xs">
          <div className="w-14 h-14 rounded-2xl bg-[#FAF9F6] border border-[#E5E2D9] mx-auto flex items-center justify-center text-[#C9A227]">
            <MessageSquare className="w-6 h-6" />
          </div>
          <h4 className="text-base font-black text-[#171717]">No Reviews Found</h4>
          <p className="text-xs text-[#6B7280] max-w-sm mx-auto leading-relaxed">
            {searchQuery || ratingFilter !== "all"
              ? "No customer reviews match your current search or rating filter."
              : "Guest feedback will appear here as soon as diners submit a rating."}
          </p>
          {(searchQuery || ratingFilter !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                handleFilterChange("all");
              }}
              className="px-4 py-2 rounded-xl bg-[#12372A] text-white text-xs font-bold hover:bg-[#0e2b21] transition cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {paginatedFeedbacks.map((fb) => {
            const sentiment = getSentimentMeta(fb.rating);
            const formattedDate = new Date(fb.createdAt).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });

            return (
              <div
                key={fb.id}
                className={`bg-white p-5 rounded-3xl border shadow-xs flex flex-col justify-between gap-4 transition hover:shadow-md ${sentiment.cardAccent}`}
              >
                <div className="space-y-3.5">
                  {/* Top Row: Stars, Sentiment Badge, Delete */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`w-4 h-4 ${
                                star <= fb.rating
                                  ? "fill-[#C9A227] text-[#C9A227]"
                                  : "text-stone-200"
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-xs font-black text-[#171717]">
                          {fb.rating}.0
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap ${sentiment.badgeClass}`}
                        >
                          {sentiment.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#6B7280] font-medium">
                        {formattedDate}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDelete(fb.id)}
                      disabled={deletingId === fb.id}
                      className="text-stone-300 hover:text-rose-600 p-1.5 rounded-xl hover:bg-rose-50 transition cursor-pointer shrink-0 disabled:opacity-50"
                      title="Delete review"
                      aria-label="Delete review"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Guest Card Strip */}
                  <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#FAF9F6] border border-[#E5E2D9]/80">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#12372A] to-[#1E4D3C] text-[#E2B755] font-black text-xs flex items-center justify-center shrink-0">
                      {getInitials(fb.customerName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-[#171717] truncate">
                        {fb.customerName || "Guest Diner"}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] font-mono text-[#6B7280] truncate mt-0.5">
                        <Phone className="w-3 h-3 text-stone-400 shrink-0" />
                        <span className="truncate">{fb.customerPhone || "—"}</span>
                      </div>
                    </div>
                  </div>

                  {/* Written Comment */}
                  {fb.comment && (
                    <div className="p-3 rounded-2xl bg-[#FAF9F6] border border-[#E5E2D9] flex items-start gap-2">
                      <Quote className="w-3.5 h-3.5 text-[#C9A227] shrink-0 mt-0.5" />
                      <p className="text-xs text-[#171717] leading-relaxed italic">
                        {fb.comment}
                      </p>
                    </div>
                  )}

                  {/* Quick Highlight Tags */}
                  {fb.tags && (
                    <div className="flex flex-wrap gap-1.5">
                      {fb.tags
                        .split(",")
                        .map((raw) => raw.trim())
                        .filter(Boolean)
                        .map((tag, idx) => (
                          <span
                            key={idx}
                            className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[10px] font-bold"
                          >
                            ✓ {tag}
                          </span>
                        ))}
                    </div>
                  )}
                </div>

                {/* Footer: Table & Order Metadata */}
                <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    {fb.tableNumber && (
                      <span className="font-extrabold text-[#12372A] bg-[#12372A]/8 border border-[#12372A]/15 px-2.5 py-0.5 rounded-lg text-[11px] whitespace-nowrap">
                        {fb.tableNumber}
                      </span>
                    )}
                    {fb.orderNumber && (
                      <span className="font-mono font-bold text-stone-600 bg-stone-100 px-2 py-0.5 rounded-lg text-[11px] whitespace-nowrap">
                        #{fb.orderNumber}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-[#E5E2D9] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] border-b border-[#E5E2D9] text-[#6B7280] font-black uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3.5 px-4">Guest</th>
                  <th className="py-3.5 px-4">Table / Order</th>
                  <th className="py-3.5 px-4">Rating</th>
                  <th className="py-3.5 px-4">Highlights &amp; Comment</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2D9]">
                {paginatedFeedbacks.map((fb) => {
                  const sentiment = getSentimentMeta(fb.rating);
                  const formattedDate = new Date(fb.createdAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  });

                  return (
                    <tr key={fb.id} className="hover:bg-[#FAF9F6]/80 transition">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-[#12372A] text-[#E2B755] font-black text-[11px] flex items-center justify-center shrink-0">
                            {getInitials(fb.customerName)}
                          </div>
                          <div>
                            <div className="font-bold text-[#171717]">
                              {fb.customerName || "Guest Diner"}
                            </div>
                            <div className="font-mono text-[11px] text-[#6B7280]">
                              {fb.customerPhone || "—"}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {fb.tableNumber && (
                            <span className="font-extrabold text-[#12372A] bg-[#12372A]/8 px-2 py-0.5 rounded-md text-[10px]">
                              {fb.tableNumber}
                            </span>
                          )}
                          {fb.orderNumber && (
                            <span className="font-mono text-stone-600 text-[10px]">
                              #{fb.orderNumber}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 font-black text-[#171717]">
                            <Star className="w-3.5 h-3.5 fill-[#C9A227] text-[#C9A227]" />
                            {fb.rating}.0
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-black border ${sentiment.badgeClass}`}
                          >
                            {sentiment.label}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 max-w-md">
                        {fb.comment && (
                          <p className="text-xs text-[#171717] italic line-clamp-2 mb-1.5">
                            &ldquo;{fb.comment}&rdquo;
                          </p>
                        )}
                        {fb.tags && (
                          <div className="flex flex-wrap gap-1">
                            {fb.tags
                              .split(",")
                              .map((raw) => raw.trim())
                              .filter(Boolean)
                              .map((t, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/70 text-[9px] font-bold"
                                >
                                  ✓ {t}
                                </span>
                              ))}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-[11px] text-[#6B7280]">
                        {formattedDate}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(fb.id)}
                          disabled={deletingId === fb.id}
                          className="text-stone-300 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                          title="Delete review"
                          aria-label="Delete review"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. Pagination Controls */}
      {filteredFeedbacks.length > 0 && (
        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-[#E5E2D9] shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
            <span className="text-[#6B7280] font-medium">
              Showing{" "}
              <strong className="text-[#171717]">{(safePage - 1) * pageSize + 1}</strong> to{" "}
              <strong className="text-[#171717]">
                {Math.min(safePage * pageSize, filteredFeedbacks.length)}
              </strong>{" "}
              of <strong className="text-[#171717]">{filteredFeedbacks.length}</strong>
            </span>

            <div className="flex items-center gap-1.5 sm:pl-3 sm:border-l border-stone-200">
              <span className="text-[11px] text-[#6B7280] font-semibold">Show:</span>
              {[12, 24, 50, 100].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => {
                    setPageSize(size);
                    setCurrentPage(1);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
                    pageSize === size
                      ? "bg-[#12372A] text-white shadow-2xs"
                      : "bg-[#FAF9F6] border border-[#E5E2D9] text-[#6B7280] hover:bg-stone-100 hover:text-[#171717]"
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="px-3 py-1.5 rounded-xl border border-[#E5E2D9] bg-white text-stone-700 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed font-bold flex items-center gap-1 cursor-pointer transition shadow-2xs text-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>

            <span className="px-3 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#E5E2D9] text-xs font-extrabold text-[#12372A]">
              {safePage} / {totalPages}
            </span>

            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="px-3 py-1.5 rounded-xl border border-[#E5E2D9] bg-white text-stone-700 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed font-bold flex items-center gap-1 cursor-pointer transition shadow-2xs text-xs"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
