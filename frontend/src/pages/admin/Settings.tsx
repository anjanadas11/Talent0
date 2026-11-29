import React, { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import {
  User,
  Building2,
  Palette,
  Globe,
  ShieldCheck,
  Bell,
  Camera,
  Check,
  Save,
  Laptop,
  CheckCircle2,
} from 'lucide-react';

type TabKey = 'profile' | 'organization' | 'appearance' | 'language' | 'security';

export const Settings: React.FC = () => {
  const { user, organization, setAuth, token } = useAuthStore();
  const [activeTab, setActiveTab] = useState<TabKey>('profile');
  const [isSaved, setIsSaved] = useState(false);

  // Profile Form State
  const [profileForm, setProfileForm] = useState({
    firstName: user?.firstName || 'Totok',
    lastName: user?.lastName || 'Michael',
    email: user?.email || 'tmichael20@mail.com',
    phone: '+1 (555) 234-5678',
    jobTitle: 'Lead Talent Acquisition Partner',
    department: 'People & Engineering Recruiting',
    bio: 'Overseeing multi-round AI candidate evaluations, proctoring integrity, and engineering progression pipelines.',
  });

  // Organization Form State
  const [orgForm, setOrgForm] = useState({
    name: organization?.name || 'Talento AI Corp',
    slug: organization?.slug || 'talento-ai',
    size: '100-500 employees',
    industry: 'Artificial Intelligence & Software',
    website: 'https://talento.ai',
  });

  // Appearance State
  const [selectedTheme, setSelectedTheme] = useState('forest');
  const [compactMode, setCompactMode] = useState(false);
  const [highContrast, setHighContrast] = useState(false);

  // Language & Region State
  const [language, setLanguage] = useState('en-US');
  const [dateFormat, setDateFormat] = useState('MM/DD/YYYY');
  const [timeFormat, setTimeFormat] = useState('12h');
  const [timezone, setTimezone] = useState('UTC-5 (Eastern Time)');

  // Notification Toggles
  const [notifications, setNotifications] = useState({
    candidateCompleted: true,
    aiScoreReady: true,
    proctoringAlert: true,
    weeklyDigest: false,
    newApplications: true,
  });

  // Security Form State
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (user) {
      const updatedUser = {
        ...user,
        firstName: profileForm.firstName,
        lastName: profileForm.lastName,
        email: profileForm.email,
      };
      const updatedOrg = organization
        ? { ...organization, name: orgForm.name, slug: orgForm.slug }
        : null;
      setAuth(
        updatedUser,
        updatedOrg,
        token || 'demo-token',
        localStorage.getItem('talento_refresh_token') || 'demo-refresh'
      );
    }
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const tabs: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'profile', label: 'Profile Settings', icon: User },
    { key: 'organization', label: 'Workspace & Org', icon: Building2 },
    { key: 'appearance', label: 'Theme & Appearance', icon: Palette },
    { key: 'language', label: 'Language & Region', icon: Globe },
    { key: 'security', label: 'Security & Alerts', icon: ShieldCheck },
  ];

  const themes = [
    {
      id: 'forest',
      name: 'Forest Pine (Default)',
      color: '#0F392B',
      accent: '#184E3D',
      badge: 'Active Brand',
    },
    {
      id: 'emerald',
      name: 'Emerald Mint',
      color: '#059669',
      accent: '#10B981',
      badge: 'Modern',
    },
    {
      id: 'indigo',
      name: 'Deep Indigo',
      color: '#312E81',
      accent: '#4F46E5',
      badge: 'Corporate',
    },
    {
      id: 'obsidian',
      name: 'Obsidian Slate',
      color: '#0F172A',
      accent: '#334155',
      badge: 'Minimalist',
    },
  ];

  return (
    <div className="space-y-6 pb-12 font-sans antialiased">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-sans">
            Settings
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 font-medium">
            Manage your personal profile, workspace preferences, security, and application appearance.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isSaved && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold animate-fade-in shadow-xs">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Settings Saved
            </span>
          )}
          <button
            onClick={() => handleSave()}
            className="inline-flex items-center gap-1.5 bg-[#0F392B] hover:bg-[#184E3D] text-white px-5 py-2.5 rounded-full text-xs font-semibold shadow-xs transition-all hover:shadow cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Changes</span>
          </button>
        </div>
      </div>

      {/* Main Container: Left Tab Menu + Right Content Panel */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Left Side Sub-Navigation Menu (4 of 12 cols) */}
        <div className="col-span-12 md:col-span-4 lg:col-span-3 space-y-2">
          <div className="bg-white border border-slate-100 rounded-3xl p-3 shadow-[0_4px_20px_rgba(0,0,0,0.02)] space-y-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#0F392B] text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-emerald-300' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Quick Account Summary Card */}
          <div className="bg-white border border-slate-100 rounded-3xl p-5 shadow-[0_4px_20px_rgba(0,0,0,0.02)] space-y-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-emerald-100 text-[#0F392B] flex items-center justify-center font-bold text-xs ring-2 ring-slate-100">
                {(profileForm.firstName || 'T')[0]}
                {(profileForm.lastName || 'M')[0]}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">
                  {profileForm.firstName} {profileForm.lastName}
                </p>
                <p className="text-[11px] text-slate-400 truncate">{profileForm.email}</p>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Role Tier
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                {user?.role || 'ADMIN'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Side Content Panel (8 of 12 cols) */}
        <div className="col-span-12 md:col-span-8 lg:col-span-9">
          {/* TAB 1: PROFILE SETTINGS */}
          {activeTab === 'profile' && (
            <div className="bg-white border border-slate-100 rounded-3xl p-6 sm:p-8 shadow-[0_4px_20px_rgba(0,0,0,0.02)] space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-sans">Profile Details</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Update your personal photo, contact info, and recruiting credentials.
                </p>
              </div>

              {/* Avatar Section */}
              <div className="flex items-center gap-5 p-4 rounded-2xl bg-slate-50 border border-slate-200/60">
                <div className="relative">
                  <div className="h-16 w-16 rounded-full overflow-hidden bg-slate-200 ring-2 ring-white shadow-sm flex items-center justify-center font-bold text-base text-[#0F392B] bg-emerald-100">
                    {(profileForm.firstName || 'T')[0]}
                    {(profileForm.lastName || 'M')[0]}
                  </div>
                  <button
                    type="button"
                    className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-[#0F392B] text-white flex items-center justify-center hover:bg-[#184E3D] shadow-sm cursor-pointer"
                    title="Change Avatar"
                  >
                    <Camera className="h-3 w-3" />
                  </button>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900">Profile Photo</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Recommended 400x400px JPG or PNG. Max size 2MB.
                  </p>
                </div>
              </div>

              {/* Form Fields */}
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">First Name</label>
                    <input
                      type="text"
                      value={profileForm.firstName}
                      onChange={(e) => setProfileForm({ ...profileForm, firstName: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0F392B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Last Name</label>
                    <input
                      type="text"
                      value={profileForm.lastName}
                      onChange={(e) => setProfileForm({ ...profileForm, lastName: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0F392B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Work Email</label>
                    <input
                      type="email"
                      value={profileForm.email}
                      onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0F392B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Phone Number</label>
                    <input
                      type="tel"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0F392B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Job Title</label>
                    <input
                      type="text"
                      value={profileForm.jobTitle}
                      onChange={(e) => setProfileForm({ ...profileForm, jobTitle: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0F392B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Department</label>
                    <input
                      type="text"
                      value={profileForm.department}
                      onChange={(e) => setProfileForm({ ...profileForm, department: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0F392B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Professional Bio</label>
                  <textarea
                    rows={3}
                    value={profileForm.bio}
                    onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0F392B]"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    className="bg-[#0F392B] hover:bg-[#184E3D] text-white px-6 py-2.5 rounded-full text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    Save Profile Changes
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 2: ORGANIZATION SETTINGS */}
          {activeTab === 'organization' && (
            <div className="bg-white border border-slate-100 rounded-3xl p-6 sm:p-8 shadow-[0_4px_20px_rgba(0,0,0,0.02)] space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-sans">Workspace & Organization</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Configure organization branding, team domain, and enterprise tenancy settings.
                </p>
              </div>

              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Organization Name
                    </label>
                    <input
                      type="text"
                      value={orgForm.name}
                      onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F392B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Workspace Slug</label>
                    <div className="flex items-center rounded-xl border border-slate-200/90 overflow-hidden bg-slate-50 focus-within:border-[#0F392B]">
                      <span className="px-3 text-xs text-slate-400 font-mono select-none">talento.ai/</span>
                      <input
                        type="text"
                        value={orgForm.slug}
                        onChange={(e) => setOrgForm({ ...orgForm, slug: e.target.value })}
                        className="w-full px-2 py-2.5 bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Company Size</label>
                    <select
                      value={orgForm.size}
                      onChange={(e) => setOrgForm({ ...orgForm, size: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F392B] bg-white"
                    >
                      <option>1-20 employees</option>
                      <option>20-100 employees</option>
                      <option>100-500 employees</option>
                      <option>500+ enterprise</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Industry</label>
                    <input
                      type="text"
                      value={orgForm.industry}
                      onChange={(e) => setOrgForm({ ...orgForm, industry: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F392B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Company Website</label>
                  <input
                    type="url"
                    value={orgForm.website}
                    onChange={(e) => setOrgForm({ ...orgForm, website: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F392B]"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    className="bg-[#0F392B] hover:bg-[#184E3D] text-white px-6 py-2.5 rounded-full text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    Save Organization Settings
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 3: THEME & APPEARANCE */}
          {activeTab === 'appearance' && (
            <div className="bg-white border border-slate-100 rounded-3xl p-6 sm:p-8 shadow-[0_4px_20px_rgba(0,0,0,0.02)] space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-sans">Theme & Appearance</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Customize the visual palette, card styles, and accessibility preferences.
                </p>
              </div>

              {/* Theme Palette Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-3">Primary Theme Palette</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {themes.map((theme) => {
                    const isSelected = selectedTheme === theme.id;
                    return (
                      <div
                        key={theme.id}
                        onClick={() => setSelectedTheme(theme.id)}
                        className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? 'border-[#0F392B] bg-emerald-50/30 shadow-xs'
                            : 'border-slate-200/70 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="h-8 w-8 rounded-xl shadow-xs shrink-0 flex items-center justify-center text-white"
                            style={{ backgroundColor: theme.color }}
                          >
                            {isSelected && <Check className="h-4 w-4 text-emerald-200" />}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-900">{theme.name}</p>
                            <span className="text-[10px] text-slate-400 font-medium">
                              Accent: {theme.accent}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isSelected
                              ? 'bg-[#0F392B] text-emerald-300'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {theme.badge}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Layout & Accessibility Toggles */}
              <div className="pt-4 border-t border-slate-100 space-y-4">
                <h4 className="text-xs font-bold text-slate-800">Interface Preferences</h4>

                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200/60">
                  <div>
                    <p className="text-xs font-bold text-slate-800">Compact Dashboard Layout</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Reduce padding and card margins for denser information density.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={compactMode}
                    onChange={(e) => setCompactMode(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0F392B] cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200/60">
                  <div>
                    <p className="text-xs font-bold text-slate-800">High Contrast Mode</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Boost contrast on KPI badges, charts, and table text.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={highContrast}
                    onChange={(e) => setHighContrast(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0F392B] cursor-pointer"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleSave()}
                  className="bg-[#0F392B] hover:bg-[#184E3D] text-white px-6 py-2.5 rounded-full text-xs font-semibold shadow-xs cursor-pointer"
                >
                  Apply Theme
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: LANGUAGE & REGION */}
          {activeTab === 'language' && (
            <div className="bg-white border border-slate-100 rounded-3xl p-6 sm:p-8 shadow-[0_4px_20px_rgba(0,0,0,0.02)] space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-sans">Language & Region</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Set language localization, timezone offsets, and date formatting standards.
                </p>
              </div>

              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Display Language
                    </label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F392B] bg-white"
                    >
                      <option value="en-US">English (United States)</option>
                      <option value="es-ES">Spanish (Español)</option>
                      <option value="fr-FR">French (Français)</option>
                      <option value="de-DE">German (Deutsch)</option>
                      <option value="ja-JP">Japanese (日本語)</option>
                      <option value="hi-IN">Hindi (हिंदी)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Timezone</label>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F392B] bg-white"
                    >
                      <option>UTC-5 (Eastern Time - US & Canada)</option>
                      <option>UTC-8 (Pacific Time - US & Canada)</option>
                      <option>UTC+0 (Greenwich Mean Time / UTC)</option>
                      <option>UTC+1 (Central European Time)</option>
                      <option>UTC+5:30 (Indian Standard Time - IST)</option>
                      <option>UTC+9 (Japan Standard Time - JST)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Date Format</label>
                    <select
                      value={dateFormat}
                      onChange={(e) => setDateFormat(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F392B] bg-white"
                    >
                      <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 11/29/2026)</option>
                      <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 29/11/2026)</option>
                      <option value="YYYY-MM-DD">YYYY-MM-DD (ISO standard)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Time Format</label>
                    <select
                      value={timeFormat}
                      onChange={(e) => setTimeFormat(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200/90 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F392B] bg-white"
                    >
                      <option value="12h">12-hour (02:30 PM)</option>
                      <option value="24h">24-hour (14:30)</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    className="bg-[#0F392B] hover:bg-[#184E3D] text-white px-6 py-2.5 rounded-full text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    Save Regional Settings
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 5: SECURITY & ALERTS */}
          {activeTab === 'security' && (
            <div className="bg-white border border-slate-100 rounded-3xl p-6 sm:p-8 shadow-[0_4px_20px_rgba(0,0,0,0.02)] space-y-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-sans">Security & Notifications</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Update password credentials, two-factor authentication, and email alert triggers.
                </p>
              </div>

              {/* Password Change Form */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/60 space-y-3.5">
                <h4 className="text-xs font-bold text-slate-900">Change Password</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="password"
                    placeholder="Current Password"
                    value={passwordForm.currentPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F392B]"
                  />
                  <input
                    type="password"
                    placeholder="New Password (min 8)"
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F392B]"
                  />
                  <input
                    type="password"
                    placeholder="Confirm New Password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F392B]"
                  />
                </div>
              </div>

              {/* Two-Factor Authentication */}
              <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-200/60">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-slate-900">Two-Factor Authentication (2FA)</p>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                      Recommended
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Require an authenticator app (TOTP) code for sign-in verification.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={twoFactorEnabled}
                  onChange={(e) => setTwoFactorEnabled(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0F392B] cursor-pointer"
                />
              </div>

              {/* Notification Toggles */}
              <div className="pt-2 space-y-3">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-slate-700" />
                  <h4 className="text-xs font-bold text-slate-900">Email & Telemetry Alerts</h4>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200/70">
                    <div>
                      <p className="text-xs font-semibold text-slate-800">Candidate Interview Completed</p>
                      <p className="text-[10px] text-slate-400">Receive alert when an interview round finishes.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifications.candidateCompleted}
                      onChange={(e) => setNotifications({ ...notifications, candidateCompleted: e.target.checked })}
                      className="h-4 w-4 rounded accent-[#0F392B] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200/70">
                    <div>
                      <p className="text-xs font-semibold text-slate-800">AI Scoring & Anomaly Ready</p>
                      <p className="text-[10px] text-slate-400">Notifies when multi-round rubric scores are computed.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifications.aiScoreReady}
                      onChange={(e) => setNotifications({ ...notifications, aiScoreReady: e.target.checked })}
                      className="h-4 w-4 rounded accent-[#0F392B] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200/70">
                    <div>
                      <p className="text-xs font-semibold text-slate-800">Proctoring Flagged Violation</p>
                      <p className="text-[10px] text-slate-400">Immediate alert when gaze or multi-person flags exceed threshold.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifications.proctoringAlert}
                      onChange={(e) => setNotifications({ ...notifications, proctoringAlert: e.target.checked })}
                      className="h-4 w-4 rounded accent-[#0F392B] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200/70">
                    <div>
                      <p className="text-xs font-semibold text-slate-800">Weekly Talent Pipeline Digest</p>
                      <p className="text-[10px] text-slate-400">Summary of round completion rates and recruiter overrides.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifications.weeklyDigest}
                      onChange={(e) => setNotifications({ ...notifications, weeklyDigest: e.target.checked })}
                      className="h-4 w-4 rounded accent-[#0F392B] cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Active Sessions */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Laptop className="h-4 w-4 text-emerald-600" />
                  <div>
                    <p className="text-xs font-bold text-slate-800">Current Active Session</p>
                    <p className="text-[10px] text-slate-400">Windows 11 • Chrome 131 • Active now</p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                  This Device
                </span>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleSave()}
                  className="bg-[#0F392B] hover:bg-[#184E3D] text-white px-6 py-2.5 rounded-full text-xs font-semibold shadow-xs cursor-pointer"
                >
                  Save Security Preferences
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
