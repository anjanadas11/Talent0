import React from 'react';
import { useAuthStore } from '../../stores/authStore';
import { LogOut, User as UserIcon, Bell, Sparkles } from 'lucide-react';
import { Badge } from '../ui/Badge';

export const Navbar: React.FC = () => {
  const { user, organization, logout } = useAuthStore();

  return (
    <header className="h-16 border-b border-slate-800 bg-[#0d1322]/90 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-500/20">
          <Sparkles className="h-5 w-5 text-white" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-base tracking-tight text-white">TALENTO</span>
            <Badge variant="blue" size="sm">AI Platform</Badge>
          </div>
          {organization && (
            <p className="text-[11px] text-slate-400 font-medium">{organization.name}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-4">
        <button
          className="p-2 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800/60 transition-colors"
          title="Notifications"
        >
          <Bell className="h-4 w-4" />
        </button>

        <div className="h-5 w-px bg-slate-800" />

        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-semibold text-blue-400">
            {user ? `${user.firstName[0]}${user.lastName[0]}` : <UserIcon className="h-4 w-4" />}
          </div>
          <div className="hidden md:block text-left">
            <div className="text-xs font-semibold text-slate-200">
              {user?.firstName} {user?.lastName}
            </div>
            <div className="text-[10px] text-slate-400 uppercase tracking-wider">{user?.role}</div>
          </div>
        </div>

        <button
          onClick={logout}
          className="p-2 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-rose-500/10 transition-colors"
          title="Sign Out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
