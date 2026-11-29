import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutGrid,
  CheckSquare,
  Calendar,
  BarChart2,
  Users2,
  Settings,
  HelpCircle,
  LogOut,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';

interface SidebarProps {
  onClose?: () => void;
  isMobile?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({ onClose, isMobile = false }) => {
  const { logout } = useAuthStore();

  const menuItems = [
    { name: 'Dashboard', href: '/admin', icon: LayoutGrid, exact: true },
    { name: 'Tasks', href: '/admin/assessments', icon: CheckSquare, badge: '12+' },
    { name: 'Calendar', href: '/admin/progression', icon: Calendar },
    { name: 'Analytics', href: '/admin/analytics', icon: BarChart2 },
    { name: 'Team', href: '/admin/candidates', icon: Users2 },
  ];

  const generalItems = [
    { name: 'Settings', href: '/admin/settings', icon: Settings },
    { name: 'Help', href: '/admin/question-bank', icon: HelpCircle },
  ];

  return (
    <aside className="w-64 bg-white border-r border-slate-200/80 flex flex-col shrink-0 h-full select-none">
      {/* Brand Header */}
      <div className="h-16 sm:h-20 px-5 sm:px-6 flex items-center justify-between gap-3 border-b border-slate-100 sm:border-transparent">
        <div className="flex items-center gap-3">
          <img
            src="/talento-logo.jpg"
            alt="Talento Logo"
            className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl object-contain shadow-xs border border-slate-100/80 bg-white p-0.5"
          />
          <span className="font-extrabold text-xl tracking-tight text-slate-900 font-sans">Talento</span>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation Sections */}
      <div className="flex-1 px-4 py-4 space-y-6 overflow-y-auto">
        {/* MENU */}
        <div>
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
            MENU
          </p>
          <div className="space-y-1">
            {menuItems.map((item) => (
              <NavLink
                key={item.name}
                to={item.href}
                end={item.exact}
                onClick={() => onClose?.()}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-[#0F392B] text-white shadow-sm font-semibold'
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                  }`
                }
              >
                <div className="flex items-center gap-3">
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span>{item.name}</span>
                </div>
                {item.badge && (
                  <span className="bg-[#0F392B] text-emerald-300 group-hover:bg-slate-200 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-800/40">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            ))}
          </div>
        </div>

        {/* GENERAL */}
        <div>
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
            GENERAL
          </p>
          <div className="space-y-1">
            {generalItems.map((item) => (
              <NavLink
                key={item.name}
                to={item.href}
                onClick={() => onClose?.()}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-[#0F392B] text-white shadow-sm font-semibold'
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                  }`
                }
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span>{item.name}</span>
              </NavLink>
            ))}

            <button
              onClick={() => {
                onClose?.();
                logout();
              }}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50/50 transition-colors"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Promotional / Mobile App Card */}
      <div className="p-4 mt-auto">
        <div className="relative overflow-hidden rounded-2xl bg-[#0F392B] p-4 text-white shadow-sm">
          {/* Subtle Concentric Rings Texture */}
          <div className="absolute -right-6 -bottom-6 w-32 h-32 rounded-full border border-emerald-700/20 pointer-events-none" />
          <div className="absolute -right-2 -bottom-2 w-24 h-24 rounded-full border border-emerald-700/30 pointer-events-none" />
          <div className="absolute 2 bottom-2 w-16 h-16 rounded-full border border-emerald-700/40 pointer-events-none" />

          {/* Icon Badge */}
          <div className="h-7 w-7 rounded-lg bg-emerald-950/60 border border-emerald-700/40 flex items-center justify-center mb-3">
            <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
          </div>

          <h4 className="text-xs font-bold text-white tracking-tight leading-snug">
            Download our <br />Mobile App
          </h4>
          <p className="text-[10px] text-emerald-200/70 mt-1 mb-3">
            Get easy in another way
          </p>

          <button className="w-full py-1.5 px-3 rounded-lg bg-[#184E3D] hover:bg-[#20604B] text-white text-[11px] font-semibold text-center transition-colors shadow-sm">
            Download
          </button>
        </div>
      </div>
    </aside>
  );
};
