import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';

export default function DashboardLayout() {
  const { pathname } = useLocation();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);

  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    if (mobileSidebarOpen) setMobileSidebarOpen(false);
  }

  return (
    <div className="flex h-screen bg-[#F4F5F3] dark:bg-[#0B110E] text-slate-800 dark:text-slate-100 overflow-hidden font-sans transition-colors">
      <Sidebar
        mobileOpen={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0 min-h-screen overflow-hidden">
        <Header onOpenMenu={() => setMobileSidebarOpen(true)} />
        <main className="flex-1 bg-[#F4F5F3] dark:bg-[#0B110E] text-slate-800 dark:text-slate-100 p-4 sm:p-6 overflow-y-auto custom-scrollbar transition-colors">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
