import { z } from 'zod';
import { parsePhoneNumberFromString } from 'libphonenumber-js';

const phoneSchema = z.string().refine(
  (val) => {
    const phone = parsePhoneNumberFromString(val);
    return phone?.isValid() ?? false;
  },
  { message: 'Invalid international phone number (use E.164 format, e.g., +237612345678)' }
);

export const createContactSchema = z.object({
  fullName: z.string().min(1).max(255),
  email: z.string().email(),
  phone: phoneSchema,
  type: z.enum(['Residential', 'Tertiary', 'ImmoPromo', 'PublicEquip', 'Other']),
  message: z.string().max(5000).optional().nullable(),
  status: z.enum(['pending', 'treated', 'discarded']).optional(),
});

export const updateContactSchema = createContactSchema.partial();

export const listContactsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['pending', 'treated', 'discarded']).optional(),
  type: z.enum(['Residential', 'Tertiary', 'ImmoPromo', 'PublicEquip', 'Other']).optional(),
  search: z
    .string()
    .max(255)
    .optional()
    .transform((v) => {
      const trimmed = v?.trim();
      if (!trimmed) return undefined;
      // Strip PostgREST filter-breaking chars to prevent injection
      const sanitized = trimmed.replace(/[(),]/g, '');
      return sanitized.length > 0 ? sanitized : undefined;
    }),
});

export type ListContactsQuery = z.infer<typeof listContactsQuerySchema>;