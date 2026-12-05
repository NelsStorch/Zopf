import { redirect } from 'next/navigation';
import type { AdminUserRow, SessionUser } from '@zopf/shared';
import { serverApi } from '@/lib/api';
import { getI18n } from '@/lib/i18n';
import { UserManager } from './UserManager';

export const metadata = { title: 'Team & Zugänge · Admin' };

export default async function AdminUsersPage() {
  const { locale } = await getI18n();
  const [{ data: user }, { data: users }] = await Promise.all([
    serverApi<SessionUser>('/api/v1/auth/me'),
    serverApi<AdminUserRow[]>('/api/v1/admin/users'),
  ]);

  if (!user) redirect('/admin/login');

  return <UserManager locale={locale} initialUsers={users ?? []} currentUser={user} />;
}
