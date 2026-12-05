import { FastifyInstance } from 'fastify';
import { OrganizationSettingsSchema, type AdminSettingsResponse } from '@zopf/shared';
import { getEnvPaymentInfo, getSettings, saveSettings } from '../lib/settings.js';
import { audit } from '../lib/audit.js';

export async function adminSettingsRoutes(app: FastifyInstance) {
  app.addHook('preHandler', app.authenticate);

  // ---------------------------------------------------------------- get settings
  app.get('/settings', async (): Promise<AdminSettingsResponse> => {
    return {
      settings: getSettings(),
      envPaymentInfo: getEnvPaymentInfo(),
    };
  });

  // ---------------------------------------------------------------- update settings
  app.put('/settings', { schema: { body: OrganizationSettingsSchema } }, async (request) => {
    const input = OrganizationSettingsSchema.parse(request.body);
    const updated = await saveSettings(input);

    await audit(
      request,
      'settings_updated',
      'settings',
      null,
      {
        orgName: updated.orgName,
        appName: updated.appName,
        causeText: updated.causeText,
        postalAddress: updated.postalAddress,
        orderConfirmHours: updated.orderConfirmHours,
      },
      request.auth.id
    );

    return {
      settings: updated,
      envPaymentInfo: getEnvPaymentInfo(),
    };
  });
}
