import { useAuth } from '@/auth/AuthContext';

export function HomePage() {
  const { user } = useAuth();
  return (
    <div>
      <h1 className="text-xl font-semibold">Xin chào, {user?.email}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Chọn một mục trong menu để bắt đầu. Các chức năng sẽ được bổ sung dần.
      </p>
    </div>
  );
}
