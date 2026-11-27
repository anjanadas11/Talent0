import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  Video,
  HelpCircle,
  FileCheck2,
  ShieldAlert,
  BarChart3,
  UserCheck,
  Settings,
} from 'lucide-react';

const navigationItems = [
  { name: 'Overview', href: '/admin', icon: LayoutDashboard },
  { name: 'Assessments', href: '/admin/assessments', icon: ClipboardList },
  { name: 'Candidates', href: '/admin/candidates', icon: Users },
  { name: 'Round Progression & Overrides', href: '/admin/progression', icon: Video },
  { name: 'Question Bank', href: '/admin/question-bank', icon: HelpCircle },
  { name: 'AI Evaluations', href: '/admin/evaluations', icon: FileCheck2 },
  { name: 'Proctoring Reports', href: '/admin/proctoring', icon: ShieldAlert },
  { name: 'Analytics', href: '/admin/analytics', icon: BarChart3 },
  { name: 'Recruiters & Users', href: '/admin/users', icon: UserCheck },
  { name: 'Settings', href: '/admin/settings', icon: Settings },
];

export const Sidebar: React.FC = () => {
  return (
    <aside className="w-64 border-r border-slate-800 bg-[#090e1a] flex flex-col shrink-0 min-h-[calc(100vh-4rem)]">
      <div className="px-3 py-4 space-y-1">
        <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
          Platform Controls
        </p>
        {navigationItems.map((item) => (
          <NavLink
            key={item.name}
            to={item.href}
            end={item.href === '/admin'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-blue-600/10 text-blue-400 border border-blue-500/30'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`
            }
          >
            <item.icon className="h-4 w-4 shrink-0" />
            <span>{item.name}</span>
          </NavLink>
        ))}
      </div>

      <div className="mt-auto p-4 m-3 rounded-xl bg-gradient-to-b from-blue-950/30 to-slate-900 border border-blue-900/20">
        <div className="flex items-center gap-2 mb-1.5">
          <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-semibold text-slate-300">Live AI Interview Engine</span>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Autonomous Q&A, voice synthesis, whiteboard and proctoring operational.
        </p>
      </div>
    </aside>
  );
};
