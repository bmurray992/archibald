import { Outlet } from 'react-router-dom';
import { ArchieSidebar } from '../components/sidebar';
import Header from '../components/layout/Header';

export function ArchieAppShell() {
  return (
    <div className="flex h-screen bg-bg text-ink overflow-y-hidden overflow-x-visible">
      {/* Sidebar - sticky */}
      <ArchieSidebar />

      {/* Main content area with header */}
      <div className="flex flex-col flex-1 h-screen relative z-10">
        {/* Header with universal search - sticky */}
        <Header />

        {/* Page content - scrollable */}
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
