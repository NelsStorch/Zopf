import { z } from 'zod';

export const LoginSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
  remember: z.boolean().optional().default(false),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const PASSWORD_MIN = 10;

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(PASSWORD_MIN).max(200),
});
export type ChangePasswordInput = z.infer<typeof ChangePasswordSchema>;

export const CAMPAIGN_STATUSES = ['DRAFT', 'OPEN', 'CLOSED', 'ARCHIVED'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const PAYMENT_METHODS = ['QR_INVOICE', 'ON_DELIVERY'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** What the public pages get about the running campaign. Texts are HTML rendered and sanitised by the backend. */
export interface PublicCampaign {
  slug: string;
  name: string;
  status: CampaignStatus;
  deliveryDate: string;
  deliveryTimeText: string | null;
  orderDeadline: string;
  infoHtml: string | null;
  purposeHtml: string | null;
  products: import('./campaign.js').PublicProduct[];
  /** QR invoice possible (bank account configured on the server). */
  qrInvoiceAvailable: boolean;
  /** Postal codes of the delivery area. */
  zipCodes: string[];
  /** Live community momentum from confirmed orders (optional for backward compatibility). */
  stats?: {
    confirmedOrders: number;
    orderedPieces: number;
  };
}

export interface SessionUser {
  id: number;
  username: string;
  displayName: string | null;
  mustChangePassword: boolean;
}

export const CreateUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(50)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username must contain only letters, numbers, dots, hyphens, and underscores'),
  displayName: z.string().trim().max(100).optional().nullable(),
  password: z.string().min(PASSWORD_MIN).max(200),
  mustChangePassword: z.boolean().optional().default(true),
});
export type CreateUserInput = z.infer<typeof CreateUserSchema>;

export const UpdateUserSchema = z.object({
  displayName: z.string().trim().max(100).optional().nullable(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(PASSWORD_MIN).max(200).optional().nullable(),
  mustChangePassword: z.boolean().optional(),
});
export type UpdateUserInput = z.infer<typeof UpdateUserSchema>;

export interface AdminUserRow {
  id: number;
  username: string;
  displayName: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditLogRow {
  id: number;
  action: string;
  entity: string | null;
  entityId: number | null;
  data: unknown;
  createdAt: string;
  user: {
    id: number;
    username: string;
    displayName: string | null;
  } | null;
}

export const OrganizationSettingsSchema = z.object({
  orgName: z.string().trim().min(1).max(100),
  appName: z.string().trim().min(1).max(100),
  causeTitle: z.string().trim().max(100).optional().nullable(),
  causeText: z.string().trim().max(500).optional().nullable(),
  causeUrl: z.string().trim().url().optional().nullable().or(z.literal('')),
  contactEmail: z.string().trim().email().optional().nullable().or(z.literal('')),
  postalAddress: z.string().trim().max(300).optional().nullable().or(z.literal('')),
  imprintUrl: z.string().trim().url().optional().nullable().or(z.literal('')),
  primaryColor: z
    .string()
    .trim()
    .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Invalid hex color')
    .optional()
    .nullable()
    .or(z.literal('')),
  secondaryColor: z
    .string()
    .trim()
    .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Invalid hex color')
    .optional()
    .nullable()
    .or(z.literal('')),
  orderConfirmHours: z.coerce.number().int().min(1).max(168),
  /** Mail to the customer when the delivery team marks "not at home". */
  notifyNotHome: z.boolean().default(true),
  /** Mail to the customer when the delivery team marks "delivered". */
  notifyDelivered: z.boolean().default(false),
});
export type OrganizationSettings = z.infer<typeof OrganizationSettingsSchema>;

export interface AdminSettingsResponse {
  settings: OrganizationSettings;
  envPaymentInfo: {
    isIbanConfigured: boolean;
    ibanMasked: string | null;
    creditorName: string | null;
    creditorAddress: string | null;
    creditorZipCity: string | null;
    twintConfigured: boolean;
    notice: string;
  };
}
