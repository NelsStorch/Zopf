import type { AdminAuditLogRow } from '@zopf/shared';
import { serverApi } from '@/lib/api';
import { getI18n } from '@/lib/i18n';

export const metadata = { title: 'Aktivitätsprotokoll · Admin' };

export default async function AuditLogPage() {
  const { locale, t } = await getI18n();
  const { data: logs } = await serverApi<AdminAuditLogRow[]>('/api/v1/admin/audit-logs');

  const actionColors: Record<string, string> = {
    login: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300',
    login_failed: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300',
    user_created: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300',
    user_updated: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300',
    user_deleted: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300',
    campaign_created: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300',
    campaign_status: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950 dark:text-sky-300',
    payment_status: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100">{t('audit.title')}</h1>
        <p className="text-xs text-zinc-500 max-w-xl dark:text-zinc-400">{t('audit.intro')}</p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-2xs dark:border-zinc-800/80 dark:bg-zinc-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="border-b border-zinc-100 bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3.5">{t('audit.date')}</th>
                <th className="px-4 py-3.5">{t('audit.action')}</th>
                <th className="px-4 py-3.5">{t('audit.user')}</th>
                <th className="px-4 py-3.5">Objekt</th>
                <th className="px-4 py-3.5">{t('audit.details')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {logs && logs.length > 0 ? (
                logs.map((log) => {
                  const colorClass =
                    actionColors[log.action] ?? 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300';

                  return (
                    <tr key={log.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/40 transition-colors">
                      <td className="px-4 py-3 text-zinc-500 whitespace-nowrap tabular-nums">
                        {new Date(log.createdAt).toLocaleDateString(locale === 'de' ? 'de-CH' : 'en-GB', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${colorClass}`}>
                          {log.action}
                        </span>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {log.user ? (
                          <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                            {log.user.displayName || log.user.username}
                          </span>
                        ) : (
                          <span className="text-zinc-400 italic">System / Route</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                        {log.entity ? (
                          <span>
                            {log.entity} #{log.entityId}
                          </span>
                        ) : (
                          '–'
                        )}
                      </td>

                      <td className="px-4 py-3 max-w-xs truncate text-[11px] text-zinc-500 font-mono">
                        {log.data ? JSON.stringify(log.data) : '–'}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-zinc-400">
                    {t('audit.empty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
