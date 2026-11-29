import React from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Navbar } from './Navbar';

export const AdminLayout: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#F4F5F7] text-slate-800 flex font-sans antialiased overflow-hidden">
      {/* Left Sidebar */}
      <Sidebar />

      {/* Main Content View */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
        <Navbar />
        <main className="flex-1 px-4 sm:px-6 md:px-8 lg:px-10 py-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
