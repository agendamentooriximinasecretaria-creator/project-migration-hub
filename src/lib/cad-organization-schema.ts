import { z } from 'zod';

export const cadOrganizationSchema = z.object({
  name: z.string().trim().min(3).max(160),
  slug: z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  acronym: z.string().trim().max(24).optional(),
  city: z.string().trim().max(120).optional(),
  state: z.string().trim().length(2).transform((value) => value.toUpperCase()),
  admin_full_name: z.string().trim().min(3).max(160),
  admin_email: z.email().trim().toLowerCase(),
  admin_password: z.string().min(12).max(128),
});

export type CadOrganizationInput = z.infer<typeof cadOrganizationSchema>;

export const cadOrganizationStatusSchema = z.object({
  id: z.uuid(),
  status: z.enum(['active', 'suspended']),
});

export type CadOrganizationStatusInput = z.infer<typeof cadOrganizationStatusSchema>;

export const cadOrganizationUpdateSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(3).max(160),
  acronym: z.string().trim().max(24).nullable(),
  city: z.string().trim().max(120).nullable(),
  state: z.string().trim().length(2).transform((value) => value.toUpperCase()).nullable(),
});

export type CadOrganizationUpdateInput = z.infer<typeof cadOrganizationUpdateSchema>;

export const cadOrganizationAdminSchema = z.object({
  organization_id: z.uuid(),
  admin_full_name: z.string().trim().min(3).max(160),
  admin_email: z.email().trim().toLowerCase(),
  admin_password: z.string().min(12).max(128),
});

export type CadOrganizationAdminInput = z.infer<typeof cadOrganizationAdminSchema>;
