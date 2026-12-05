'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';

const input =
  'w-full rounded-xl border border-zinc-200 bg-white/90 px-3.5 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-900/90 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 shadow-xs focus:outline-hidden focus:border-brand focus:ring-2 focus:ring-brand/20 transition-all';

export function LoginForm({
  labels,
}: {
  labels: Record<'username' | 'password' | 'remember' | 'submit' | 'failed' | 'locked' | 'error', string>;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: form.get('username'),
          password: form.get('password'),
          remember: form.get('remember') === 'on',
        }),
      });
      if (res.ok) {
        router.replace('/admin');
        router.refresh();
        return;
      }
      setError(res.status === 429 ? labels.locked : res.status === 401 ? labels.failed : labels.error);
    } catch {
      setError(labels.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-4">
      <label className="block space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">{labels.username}</span>
        <input name="username" autoComplete="username" required className={input} />
      </label>

      <label className="block space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">{labels.password}</span>
        <input name="password" type="password" autoComplete="current-password" required className={input} />
      </label>

      <label className="flex items-center gap-2.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 cursor-pointer">
        <input name="remember" type="checkbox" className="h-4 w-4 rounded border-zinc-300 text-brand focus:ring-brand" />
        <span>{labels.remember}</span>
      </label>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50/80 p-3 text-xs font-semibold text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          ⚠️ {error}
        </div>
      )}

      <button
        type="submit"
        disabled={busy}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-bold text-on-brand shadow-xs shadow-brand/25 transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? <span>Anmelden…</span> : <span>{labels.submit} →</span>}
      </button>
    </form>
  );
}
