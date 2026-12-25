import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { CalendarDays, KeyRound, LogOut, Menu, User, X } from 'lucide-react';
import { useAuth, type Role } from '@/auth/AuthContext';
import { canManageOrg } from '@/auth/permissions';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// Khung menu: các task sau sẽ thêm mục (phòng ban, nhân viên, nghỉ phép, tài sản...).
const NAV_ITEMS: { to: string; label: string; end?: boolean; adminOnly?: boolean }[] = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/me', label: 'Của tôi' },
  { to: '/employees', label: 'Nhân viên' },
  { to: '/org', label: 'Phòng ban & chức danh' },
  { to: '/leave', label: 'Nghỉ phép', end: true },
  { to: '/leave/approvals', label: 'Duyệt nghỉ phép' },
  { to: '/leave/types', label: 'Loại nghỉ', adminOnly: true },
  { to: '/leave/balances', label: 'Quỹ phép', adminOnly: true },
  { to: '/assets', label: 'Tài sản' },
  { to: '/accounts', label: 'Tài khoản', adminOnly: true },
];

const ROLE_LABEL: Record<Role, string> = {
  ADMIN_HR: 'Admin / HR',
  MANAGER: 'Quản lý',
  EMPLOYEE: 'Nhân viên',
};

function NavLinks({ onNavigate, role }: { onNavigate: () => void; role?: Role }) {
  return (
    <nav className="flex flex-col gap-1 p-2" aria-label="Menu chính">
      {NAV_ITEMS.filter((i) => !i.adminOnly || canManageOrg(role)).map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'rounded-md px-3 py-2 text-sm font-medium hover:bg-accent',
              isActive && 'bg-accent text-accent-foreground',
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

// Thanh điều hướng dưới cùng trên mobile cho EMPLOYEE.
const BOTTOM_ITEMS = [
  { to: '/me', label: 'Của tôi', icon: User, end: true },
  { to: '/leave', label: 'Nghỉ phép', icon: CalendarDays, end: true },
  { to: '/account/password', label: 'Tài khoản', icon: KeyRound, end: true },
];

function BottomNav() {
  return (
    <nav
      aria-label="Điều hướng nhanh"
      className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t bg-card md:hidden"
    >
      {BOTTOM_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            cn(
              'flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-muted-foreground',
              isActive && 'text-primary',
            )
          }
        >
          <Icon className="h-5 w-5" aria-hidden />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const isEmployee = user?.role === 'EMPLOYEE';

  return (
    <div className="min-h-screen md:flex">
      <aside className={cn('hidden border-b bg-card md:block md:w-60 md:border-b-0 md:border-r')}>
        <div className="hidden h-14 items-center px-4 text-lg font-semibold md:flex">
          <Link to="/">HRM Mini</Link>
        </div>
        <NavLinks onNavigate={() => setOpen(false)} role={user?.role} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-2 border-b bg-card px-3 md:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={open ? 'Đóng menu' : 'Mở menu'}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
          <span className="font-semibold md:hidden">HRM Mini</span>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <div className="hidden min-w-0 text-right text-sm sm:block">
              <div className="truncate font-medium">{user?.email}</div>
              <div className="text-xs text-muted-foreground">{user && ROLE_LABEL[user.role]}</div>
            </div>
            <Button
              asChild
              variant="ghost"
              size="icon"
              aria-label="Đổi mật khẩu"
              title="Đổi mật khẩu"
            >
              <Link to="/account/password">
                <KeyRound className="h-4 w-4" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={logout}>
              <LogOut className="h-4 w-4" />
              Đăng xuất
            </Button>
          </div>
        </header>
        {open && (
          <div className="border-b bg-card md:hidden">
            <NavLinks onNavigate={() => setOpen(false)} role={user?.role} />
          </div>
        )}
        <main className={cn('flex-1 p-4 md:p-6', isEmployee && 'pb-20 md:pb-6')}>
          <Outlet />
        </main>
        {isEmployee && <BottomNav />}
      </div>
    </div>
  );
}
