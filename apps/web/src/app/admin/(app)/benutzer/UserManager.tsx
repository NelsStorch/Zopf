'use client';

import { useState } from 'react';
import {
  PASSWORD_MIN,
  translator,
  type AdminUserRow,
  type CreateUserInput,
  type Locale,
  type SessionUser,
  type UpdateUserInput,
} from '@zopf/shared';
import { Button, Field, inputClass, Notice } from '@/components/admin/ui';
import { api, errorMessage } from '@/lib/client';

export function UserManager({
  locale,
  initialUsers,
  currentUser,
}: {
  locale: Locale;
  initialUsers: AdminUserRow[];
  currentUser: SessionUser;
}) {
  const t = translator(locale);
  const [users, setUsers] = useState<AdminUserRow[]>(initialUsers);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [resettingUser, setResettingUser] = useState<AdminUserRow | null>(null);
  const [busy, setBusy] = useState(false);

  // Form states for creation
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newMustChange, setNewMustChange] = useState(true);

  // Form states for edit
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editIsActive, setEditIsActive] = useState(true);
  const [editMustChange, setEditMustChange] = useState(false);

  // Form states for password reset
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  const formatDate = (iso: string | null) => {
    if (!iso) return t('users.never');
    return new Date(iso).toLocaleDateString(locale === 'de' ? 'de-CH' : 'en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);

    const payload: CreateUserInput = {
      username: newUsername.trim().toLowerCase(),
      displayName: newDisplayName.trim() || undefined,
      password: newPassword,
      mustChangePassword: newMustChange,
    };

    const res = await api<AdminUserRow>('/api/v1/admin/users', 'POST', payload);
    setBusy(false);

    if (res.ok && res.data) {
      setUsers((prev) => [...prev, res.data!]);
      setShowCreateModal(false);
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setNewMustChange(true);
      setNotice({ kind: 'ok', text: t('users.createdSuccess') });
    } else {
      setNotice({ kind: 'error', text: errorMessage(locale, res) });
    }
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setBusy(true);
    setNotice(null);

    const payload: UpdateUserInput = {
      displayName: editDisplayName.trim() || null,
      isActive: editIsActive,
      mustChangePassword: editMustChange,
    };

    const res = await api<AdminUserRow>(`/api/v1/admin/users/${editingUser.id}`, 'PATCH', payload);
    setBusy(false);

    if (res.ok && res.data) {
      setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? res.data! : u)));
      setEditingUser(null);
      setNotice({ kind: 'ok', text: t('users.saved') });
    } else {
      setNotice({ kind: 'error', text: errorMessage(locale, res) });
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resettingUser) return;
    setBusy(true);
    setNotice(null);

    const payload: UpdateUserInput = {
      newPassword: resetPasswordVal,
      mustChangePassword: true,
    };

    const res = await api<AdminUserRow>(`/api/v1/admin/users/${resettingUser.id}`, 'PATCH', payload);
    setBusy(false);

    if (res.ok && res.data) {
      setUsers((prev) => prev.map((u) => (u.id === resettingUser.id ? res.data! : u)));
      setResettingUser(null);
      setResetPasswordVal('');
      setNotice({ kind: 'ok', text: t('users.saved') });
    } else {
      setNotice({ kind: 'error', text: errorMessage(locale, res) });
    }
  }

  async function handleDelete(user: AdminUserRow) {
    if (!window.confirm(t('users.deleteConfirm'))) return;
    setBusy(true);
    setNotice(null);

    const res = await api(`/api/v1/admin/users/${user.id}`, 'DELETE');
    setBusy(false);

    if (res.ok) {
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      setNotice({ kind: 'ok', text: t('users.deletedSuccess') });
    } else {
      setNotice({ kind: 'error', text: errorMessage(locale, res) });
    }
  }

  return (
    <div className="space-y-6">
      {/* Header and Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100">{t('users.title')}</h1>
          <p className="mt-1 text-xs text-zinc-500 max-w-xl dark:text-zinc-400">{t('users.intro')}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNotice(null);
            setShowCreateModal(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-xs font-bold text-on-brand shadow-xs hover:brightness-110 active:scale-95"
        >
          <span>+</span>
          <span>{t('users.new')}</span>
        </button>
      </div>

      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}

      {/* Users Data Table */}
      <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-2xs dark:border-zinc-800/80 dark:bg-zinc-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="border-b border-zinc-100 bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3.5">Benutzer</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">{t('users.lastLogin')}</th>
                <th className="px-4 py-3.5">{t('users.created')}</th>
                <th className="px-4 py-3.5 text-right">{t('users.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {users.map((u) => {
                const isSelf = u.id === currentUser.id;
                const initials = (u.displayName || u.username)
                  .split(/\s+/)
                  .map((s) => s[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();

                return (
                  <tr key={u.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-xs font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                          {initials}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-zinc-900 dark:text-zinc-100">{u.displayName || u.username}</span>
                            {isSelf && (
                              <span className="rounded-md bg-zinc-100 px-1.5 py-0.2 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                                Du
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-zinc-400">@{u.username}</span>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            u.isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-zinc-100 text-zinc-600 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700'
                          }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${u.isActive ? 'bg-emerald-500' : 'bg-zinc-400'}`} />
                          {u.isActive ? t('users.active') : t('users.inactive')}
                        </span>
                        {u.mustChangePassword && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                            PW-Wechsel nötig
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-zinc-500 tabular-nums">{formatDate(u.lastLoginAt)}</td>

                    <td className="px-4 py-3.5 text-zinc-500 tabular-nums">{formatDate(u.createdAt)}</td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUser(u);
                            setEditDisplayName(u.displayName || '');
                            setEditIsActive(u.isActive);
                            setEditMustChange(u.mustChangePassword);
                          }}
                          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                        >
                          {t('users.edit')}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setResettingUser(u);
                            setResetPasswordVal('');
                          }}
                          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                        >
                          🔑 PW
                        </button>

                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleDelete(u)}
                            className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-zinc-800 dark:text-red-400"
                          >
                            {t('users.delete')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Create User */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">{t('users.new')}</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <Field label={t('users.username')} hint="Kleinbuchstaben, Zahlen, Punkte">
                <input
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="z. B. nels"
                  className={inputClass}
                />
              </Field>

              <Field label={t('users.displayName')} hint="Vorname & Nachname">
                <input
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  placeholder="z. B. Nels Storch"
                  className={inputClass}
                />
              </Field>

              <Field label={t('users.password')} hint={`Mindestens ${PASSWORD_MIN} Zeichen`}>
                <input
                  type="password"
                  required
                  minLength={PASSWORD_MIN}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={inputClass}
                />
              </Field>

              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newMustChange}
                  onChange={(e) => setNewMustChange(e.target.checked)}
                  className="rounded border-zinc-300 text-brand"
                />
                <span>{t('users.mustChange')}</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <Button variant="ghost" onClick={() => setShowCreateModal(false)}>
                  {t('common.cancel')}
                </Button>
                <Button type="submit" variant="primary" disabled={busy}>
                  {busy ? t('common.loading') : t('users.new')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit User */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">{editingUser.username} bearbeiten</h2>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdate} className="mt-4 space-y-4">
              <Field label={t('users.displayName')}>
                <input value={editDisplayName} onChange={(e) => setEditDisplayName(e.target.value)} className={inputClass} />
              </Field>

              {editingUser.id !== currentUser.id && (
                <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editIsActive}
                    onChange={(e) => setEditIsActive(e.target.checked)}
                    className="rounded border-zinc-300 text-brand"
                  />
                  <span>Konto aktiv (Zugang erlaubt)</span>
                </label>
              )}

              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editMustChange}
                  onChange={(e) => setEditMustChange(e.target.checked)}
                  className="rounded border-zinc-300 text-brand"
                />
                <span>{t('users.mustChange')}</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <Button variant="ghost" onClick={() => setEditingUser(null)}>
                  {t('common.cancel')}
                </Button>
                <Button type="submit" variant="primary" disabled={busy}>
                  {busy ? t('common.loading') : t('common.save')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reset Password */}
      {resettingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Passwort zurücksetzen: {resettingUser.username}</h2>
              <button
                type="button"
                onClick={() => setResettingUser(null)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              <Field label={t('users.newPassword')} hint={`Mindestens ${PASSWORD_MIN} Zeichen`}>
                <input
                  type="password"
                  required
                  minLength={PASSWORD_MIN}
                  value={resetPasswordVal}
                  onChange={(e) => setResetPasswordVal(e.target.value)}
                  className={inputClass}
                />
              </Field>

              <p className="text-xs text-zinc-500">
                Der Benutzer wird beim nächsten Anmelden aufgefordert, dieses Passwort durch ein eigenes zu ersetzen.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <Button variant="ghost" onClick={() => setResettingUser(null)}>
                  {t('common.cancel')}
                </Button>
                <Button type="submit" variant="primary" disabled={busy}>
                  {busy ? t('common.loading') : t('users.resetPassword')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
