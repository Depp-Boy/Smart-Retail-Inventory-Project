import { Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, MapPin, Package,
  FileText, Activity, ShieldCheck,
} from 'lucide-react';
import Sidebar from '../components/navigation/Sidebar';
import TopBar from '../components/navigation/TopBar';
import { useAuth } from '../context/AuthContext';
import { useIsMobile } from '../hooks/useMediaQuery';

const adminNavItems = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard',     path: '/admin/dashboard',     icon: LayoutDashboard },
      { label: 'System Health', path: '/admin/system-health', icon: Activity },
    ],
  },
  {
    label: 'Platform Administration',
    items: [
      { label: 'User Directory', path: '/admin/users',       icon: Users },
      { label: 'Locations',      path: '/admin/locations',   icon: MapPin },
      { label: 'All Inventory',  path: '/admin/inventory',   icon: Package },
    ],
  },
  {
    label: 'Compliance & Audits',
    items: [
      { label: 'Audit Logs',    path: '/admin/audit-logs',    icon: FileText },
    ],
  },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar
        navItems={adminNavItems}
        role="admin"
        userName={user?.name || 'Administrator'}
        userEmail={user?.email || 'admin@stocksense.com'}
        onLogout={handleLogout}
      />
      <div
        className="flex flex-col flex-1 overflow-hidden min-w-0 transition-all duration-200"
        style={!isMobile ? { marginLeft: 256 } : {}}
      >
        <TopBar
          title="StockSense Administrator"
          userName={user?.name || 'Administrator'}
          userEmail={user?.email || 'admin@stocksense.com'}
          role="System Administrator"
          onLogout={handleLogout}
          notificationPath="/admin/system-health"
          notificationCount={0}
        />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
