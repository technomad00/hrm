import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { changePasswordSchema } from '@/lib/accounts';

export function ChangePasswordPage() {
  const [v, setV] = useState({ oldPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [ok, setOk] = useState(false);
  const m = useMutation({
    mutationFn: () =>
      api('/auth/change-password', {
        method: 'POST',
        body: { oldPassword: v.oldPassword, newPassword: v.newPassword },
      }),
    onSuccess: () => {
      setOk(true);
      setError('');
      setV({ oldPassword: '', newPassword: '', confirm: '' });
    },
    onError: (e) => {
      setOk(false);
      setError(e.message);
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const r = changePasswordSchema.safeParse(v);
    if (!r.success) return setError(r.error.issues[0].message);
    setError('');
    setOk(false);
    m.mutate();
  }
  const field = (key: keyof typeof v, label: string, autoComplete: string) => (
    <div className="space-y-1">
      <Label htmlFor={key}>{label}</Label>
      <Input
        id={key}
        type="password"
        autoComplete={autoComplete}
        value={v[key]}
        onChange={(e) => setV({ ...v, [key]: e.target.value })}
      />
    </div>
  );

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle>Đổi mật khẩu</CardTitle>
      </CardHeader>
      <CardContent>
        <form noValidate className="space-y-4" onSubmit={submit}>
          {field('oldPassword', 'Mật khẩu hiện tại', 'current-password')}
          {field('newPassword', 'Mật khẩu mới (tối thiểu 8 ký tự)', 'new-password')}
          {field('confirm', 'Nhập lại mật khẩu mới', 'new-password')}
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          {ok && <p className="text-sm font-medium text-green-700">Đã đổi mật khẩu.</p>}
          <Button type="submit" disabled={m.isPending}>
            {m.isPending ? 'Đang lưu…' : 'Đổi mật khẩu'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
