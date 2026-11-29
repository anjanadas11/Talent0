import React, { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { Search, Mail, Bell, Menu } from 'lucide-react';

interface NavbarProps {
  onOpenSidebar?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenSidebar }) => {
  const { user } = useAuthStore();
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <header className="h-16 sm:h-20 px-3 sm:px-6 md:px-8 lg:px-10 flex items-center justify-between sticky top-0 z-20 bg-[#F4F5F7]/90 backdrop-blur-md border-b border-slate-200/50 sm:border-transparent">
      {/* Left: Mobile Menu Toggle + Search Bar Pill */}
      <div className="flex items-center gap-2">
        {onOpenSidebar && (
          <button
            type="button"
            onClick={onOpenSidebar}
            className="lg:hidden p-2 -ml-1 rounded-xl text-slate-700 hover:bg-slate-200/60 active:bg-slate-200 transition-colors"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}

        <div className="relative flex items-center">
          <div className="flex items-center gap-2 sm:gap-2.5 bg-white border border-slate-200/90 rounded-full px-3 sm:px-4 py-2 sm:py-2.5 shadow-[0_2px_8px_rgba(0,0,0,0.02)] hover:border-slate-300 focus-within:border-emerald-600 transition-all w-36 xs:w-48 sm:w-64 md:w-80">
            <Search className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search task"
              className="bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none w-full font-medium"
            />
            <div className="hidden sm:flex items-center gap-0.5 text-[10px] text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200/60 font-mono font-medium">
              <span className="text-[11px]">⌘</span>
              <span>F</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Message, Notifications & User Capsule */}
      <div className="flex items-center gap-2 sm:gap-3 md:gap-4">
        {/* Mail Button */}
        <button
          className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-white border border-slate-200/80 shadow-[0_2px_6px_rgba(0,0,0,0.02)] flex items-center justify-center text-slate-600 hover:text-slate-900 hover:border-slate-300 transition-all cursor-pointer"
          title="Messages"
        >
          <Mail className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-600" />
        </button>

        {/* Notifications Button */}
        <button
          className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-white border border-slate-200/80 shadow-[0_2px_6px_rgba(0,0,0,0.02)] flex items-center justify-center text-slate-600 hover:text-slate-900 hover:border-slate-300 transition-all cursor-pointer relative"
          title="Notifications"
        >
          <Bell className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-600" />
          {/* Subtle notification dot */}
          <span className="absolute top-2 sm:top-2.5 right-2 sm:right-2.5 h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-emerald-600 ring-2 ring-white" />
        </button>

        {/* User Profile Capsule */}
        <div className="flex items-center gap-2 sm:gap-3 pl-1">
          <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-full overflow-hidden bg-slate-200 ring-2 ring-white shadow-sm shrink-0 flex items-center justify-center text-xs font-bold text-slate-700">
            {user ? (
              <span className="bg-emerald-100 text-[#0F392B] w-full h-full flex items-center justify-center font-bold text-xs">
                {(user.firstName || 'T')[0]}
                {(user.lastName || 'M')[0]}
              </span>
            ) : (
              <img
                src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=face"
                alt="Profile"
                className="h-full w-full object-cover"
              />
            )}
          </div>
          <div className="hidden md:block text-left">
            <p className="text-xs font-bold text-slate-900 leading-tight">
              {user ? `${user.firstName || 'Totok'} ${user.lastName || 'Michael'}` : 'Totok Michael'}
            </p>
            <p className="text-[11px] text-slate-400 font-normal leading-tight mt-0.5">
              {user?.email || 'tmichael20@mail.com'}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
};
