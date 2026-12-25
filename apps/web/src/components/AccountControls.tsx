import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { ROLE_OPTIONS, SELECT_CLASS, type Account } from '@/lib/accounts';
import type { Role } from '@/auth/AuthContext';

// Đổi vai trò / khóa-mở / đặt lại mật khẩu cho 1 tài khoản (dùng ở trang Tài khoản và chi tiết nhân viên).
export function AccountControls({ account, isSelf }: { account: Account; isSelf: boolean }) {
  const qc = useQueryClient();
  const [error, setError] = useState('');
  const [resetting, setResetting] = useState(false);
  const [pw, setPw] = useState('');
  const [done, setDone] = useState('');
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['accounts'] });
    void qc.invalidateQueries({ queryKey: ['account-of'] });
  };
  const patch = useMutation({
    mutationFn: (body: { role?: Role; isActive?: boolean }) =>
      api<Account>(`/accounts/${account.id}`, { method: 'PATCH', body }),
    onSuccess: () => {
      setError('');
      setDone('');
      refresh();
    },
    onError: (e) => setError(e.message),
  });
  const reset = useMutation({
    mutationFn: (newPassword: string) =>
      api(`/accounts/${account.id}/reset-password`, { method: 'POST', body: { newPassword } }),
    onSuccess: () => {
      setError('');
      setResetting(false);
      setPw('');
      setDone('Đã đặt lại mật khẩu. Hãy báo mật khẩu mới cho nhân viên.');
    },
    onError: (e) => setError(e.message),
  });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={`Vai trò của ${account.email}`}
          className={`${SELECT_CLASS} w-auto`}
          value={account.role}
          disabled={isSelf || patch.isPending}
          onChange={(e) => {
            if (window.confirm('Đổi vai trò của tài khoản này?')) {
              patch.mutate({ role: e.target.value as Role });
            }
          }}
        >
          {ROLE_OPTIONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          variant={account.isActive ? 'destructive' : 'outline'}
          disabled={isSelf || patch.isPending}
          onClick={() => {
            const msg = account.isActive
              ? 'Khóa tài khoản này? Người dùng sẽ bị đăng xuất ngay.'
              : 'Mở khóa tài khoản này?';
            if (window.confirm(msg)) patch.mutate({ isActive: !account.isActive });
          }}
        >
          {account.isActive ? 'Khóa' : 'Mở khóa'}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setResetting((v) => !v)}>
          Đặt lại mật khẩu
        </Button>
      </div>
      {resetting && (
        <form
          noValidate
          className="flex flex-wrap items-end gap-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (pw.length < 8) return setError('Mật khẩu phải có ít nhất 8 ký tự');
            reset.mutate(pw);
          }}
        >
          <div className="space-y-1">
            <Label htmlFor={`pw-${account.id}`}>Mật khẩu mới</Label>
            <Input
              id={`pw-${account.id}`}
              type="text"
              autoComplete="off"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
            />
          </div>
          <Button type="submit" size="sm" disabled={reset.isPending}>
            {reset.isPending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </form>
      )}
      {isSelf && (
        <p className="text-xs text-muted-foreground">
          Không thể tự khóa hoặc đổi vai trò của mình.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {done && <p className="text-sm text-green-700">{done}</p>}
    </div>
  );
}
