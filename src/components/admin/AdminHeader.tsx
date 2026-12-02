"use client";

import React, { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  Bell,
  Volume2,
  VolumeX,
  Menu,
  ChevronDown,
  X,
  LogOut,
  ShieldCheck,
} from "lucide-react";

export interface AdminUser {
  id: number | string;
  name: string;
  email: string;
  role: string;
  permissions?: string[];
  hotel?: {
    id: number | string;
    name: string;
    slug: string;
    currency?: string;
  };
}

interface AdminHeaderProps {
  onOpenMobileMenu: () => void;
  isLiveConnected: boolean;
  soundEnabled: boolean;
  setSoundEnabled: (val: boolean) => void;
  recentNotifications?: {
    id: string;
    title: string;
    desc: string;
    time: string;
    type: "new" | "ready" | "alert";
  }[];
  searchQuery?: string;
  setSearchQuery?: (q: string) => void;
  currentUser?: AdminUser | null;
  onLogout?: () => void;
}

const ROUTE_LABELS: Record<string, string> = {
  "/admin/dashboard": "Dashboard",
  "/admin/orders": "Live Orders",
  "/admin/orders/history": "Order History",
  "/admin/online-orders": "Delivery Orders",
  "/admin/integrations": "Integrations",
  "/admin/tables": "Tables",
  "/admin/menu": "Menu",
  "/admin/categories": "Categories",
  "/admin/announcements": "Announcements",
  "/admin/customers": "Customers",
  "/admin/feedback": "Feedback",
  "/admin/payments": "Payments & Bills",
  "/admin/reports": "Reports",
  "/admin/staff": "Team & Staff",
  "/admin/notifications": "Notifications",
  "/admin/settings": "Settings",
};

function getRouteLabel(pathname: string | null): string {
  if (!pathname) return "Operations";
  if (ROUTE_LABELS[pathname]) return ROUTE_LABELS[pathname];
  const matched = Object.keys(ROUTE_LABELS).find((route) =>
    pathname.startsWith(route + "/")
  );
  return matched ? ROUTE_LABELS[matched] : "Operations";
}

export default function AdminHeader({
  onOpenMobileMenu,
  isLiveConnected,
  soundEnabled,
  setSoundEnabled,
  recentNotifications = [],
  currentUser,
  onLogout,
}: AdminHeaderProps) {
  const pathname = usePathname();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const notificationRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target as Node)
      ) {
        setShowNotifications(false);
      }
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      ) {
        setShowProfileMenu(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSignOut = async () => {
    if (onLogout) {
      onLogout();
      return;
    }
    setIsLoggingOut(true);
    try {
      await fetch("/api/admin/auth/logout", { method: "POST" });
    } catch (e) {
      console.error("Logout error:", e);
    }
    window.location.href = "/admin/login";
  };

  const userFirstLetter = currentUser?.name?.trim()
    ? currentUser.name.trim().charAt(0).toUpperCase()
    : "A";
  const shortName = currentUser?.name?.trim()?.split(/\s+/)[0] || "Admin";
  const hotelName = currentUser?.hotel?.name || "Hotel Annapoorna";
  const sectionLabel = getRouteLabel(pathname);
  const notifCount = recentNotifications.length;

  return (
    <header className="h-14 bg-white/95 backdrop-blur-md border-b border-[#EAE6DF] px-3.5 sm:px-6 flex items-center justify-between gap-3 shrink-0 z-20">
      {/* Left: Mobile drawer trigger + Compact Brand/Section Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="md:hidden w-9 h-9 rounded-xl text-stone-800 bg-[#F5F3EF] hover:bg-stone-200/80 active:scale-95 border border-[#E5E2D9] transition shrink-0 cursor-pointer flex items-center justify-center"
          aria-label="Open navigation"
        >
          <Menu className="w-4 h-4 text-stone-800" />
        </button>

        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[#FAF9F6] border border-[#E5E2D9]/90 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isLiveConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-400"
            }`}
            title={isLiveConnected ? "Live updates connected" : "Connecting..."}
          />
          <span className="hidden sm:inline text-[11px] font-bold text-[#6B7280] truncate max-w-[140px]">
            {hotelName}
          </span>
          <span className="hidden sm:inline text-stone-300 text-xs">/</span>
          <span className="text-xs font-black text-[#12372A] tracking-tight truncate">
            {sectionLabel}
          </span>
        </div>
      </div>

      {/* Right: Compact Utility Cluster */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Compact Sound Toggle */}
        <button
          type="button"
          onClick={() => setSoundEnabled(!soundEnabled)}
          className={`w-9 h-9 rounded-xl border flex items-center justify-center transition active:scale-95 cursor-pointer relative ${
            soundEnabled
              ? "bg-emerald-50 border-emerald-200 text-[#12372A] hover:bg-emerald-100/70"
              : "bg-[#F5F3EF] border-[#E5E2D9] text-stone-500 hover:bg-stone-200/60"
          }`}
          title={soundEnabled ? "Alert sound ON (click to mute)" : "Alert sound muted"}
          aria-label="Toggle notification sound"
        >
          {soundEnabled ? (
            <Volume2 className="w-4 h-4 text-emerald-700" />
          ) : (
            <VolumeX className="w-4 h-4 text-stone-500" />
          )}
        </button>

        {/* Compact Notification Bell */}
        <div className="relative" ref={notificationRef}>
          <button
            type="button"
            onClick={() => {
              setShowNotifications(!showNotifications);
              setShowProfileMenu(false);
            }}
            className="relative w-9 h-9 rounded-xl border border-[#E5E2D9] bg-[#F5F3EF] hover:bg-[#EFECE5] text-[#171717] flex items-center justify-center transition cursor-pointer"
            aria-label="Notifications"
            title="Notifications"
          >
            <Bell className="w-4 h-4 text-stone-600" />
            {notifCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#C9A227] text-black text-[9px] font-black flex items-center justify-center shadow-xs">
                {notifCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-[#E5E2D9] overflow-hidden z-50 animate-in fade-in zoom-in-95">
              <div className="p-3.5 bg-[#FAF9F6] border-b border-[#E5E2D9] flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-extrabold text-xs text-[#171717]">
                  <Bell className="w-3.5 h-3.5 text-[#C9A227]" />
                  <span>Activity &amp; Notifications</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNotifications(false)}
                  className="w-6 h-6 rounded-lg hover:bg-black/5 flex items-center justify-center text-[#6B7280] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {recentNotifications.length === 0 ? (
                <div className="p-8 text-center text-[#6B7280]">
                  <Bell className="w-6 h-6 mx-auto text-stone-300 mb-2" />
                  <p className="text-xs font-bold text-[#171717]">No new notifications</p>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">
                    Real-time table updates will appear here
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-black/5 max-h-80 overflow-y-auto">
                  {Array.from(
                    new Map(recentNotifications.map((n) => [n.id, n])).values()
                  ).map((n) => (
                    <div
                      key={n.id}
                      className="p-3 hover:bg-[#F7F5EF] transition flex items-start gap-3 text-xs"
                    >
                      <div className="w-7 h-7 rounded-xl bg-emerald-100 text-[#12372A] flex items-center justify-center shrink-0 mt-0.5 font-bold">
                        {n.type === "new" ? "🛎" : "✓"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-[#171717]">{n.title}</h4>
                        <p className="text-[#6B7280] text-[11px] leading-snug">{n.desc}</p>
                        <span className="text-[10px] text-[#C9A227] font-semibold mt-1 block">
                          {n.time}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-2.5 bg-[#FAF9F6] border-t border-[#E5E2D9] text-center">
                <button
                  type="button"
                  onClick={() => setShowNotifications(false)}
                  className="text-[11px] font-bold text-[#12372A] hover:underline cursor-pointer"
                >
                  Close notifications
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Compact Profile Chip */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setShowProfileMenu(!showProfileMenu);
              setShowNotifications(false);
            }}
            className="h-9 flex items-center gap-2 pl-1 pr-2 sm:pr-2.5 rounded-xl bg-[#FAF9F6] hover:bg-stone-100 border border-[#E5E2D9] transition focus:outline-none cursor-pointer"
            title="Admin account & sign out"
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#12372A] to-[#1E4D3C] text-[#E2B755] font-black flex items-center justify-center text-xs shadow-2xs shrink-0">
              {userFirstLetter}
            </div>
            <span className="hidden sm:inline text-xs font-extrabold text-[#171717] max-w-[90px] truncate">
              {shortName}
            </span>
            <ChevronDown className="w-3 h-3 text-stone-400 shrink-0" />
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-[#E5E2D9] overflow-hidden z-50 animate-in fade-in zoom-in-95">
              <div className="p-4 bg-[#FAF9F6] border-b border-[#E5E2D9]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#12372A] to-[#1E4D3C] text-[#C9A227] font-black flex items-center justify-center text-base shadow-xs ring-2 ring-[#C9A227]/20 shrink-0">
                    {userFirstLetter}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-xs text-[#171717] truncate">
                      {currentUser?.name || "Admin"}
                    </p>
                    <p className="text-[11px] text-[#6B7280] truncate">
                      {currentUser?.email || "admin@hotelannapoorna.com"}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#12372A] text-[#C9A227] font-bold text-[9px] tracking-wider uppercase">
                        <ShieldCheck className="w-2.5 h-2.5 text-[#C9A227]" />
                        {currentUser?.role || "ADMIN"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-2">
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={isLoggingOut}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-xs font-bold text-red-600 hover:bg-red-50 rounded-xl transition disabled:opacity-50 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{isLoggingOut ? "Signing Out..." : "Sign Out of Admin"}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
