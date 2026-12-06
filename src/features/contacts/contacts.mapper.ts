/**
 * Translates between the API representation (camelCase)
 * and the database representation (snake_case).
 */

export type ContactInput = {
  fullName?: string;
  email?: string;
  phone?: string;
  type?: string;
  message?: string | null;
  status?: string;
};

export type ContactRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  type: string;
  message: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

// API → DB (used on insert / update)
export const toDb = (input: ContactInput): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  if (input.fullName !== undefined) out.full_name = input.fullName;
  if (input.email !== undefined) out.email = input.email;
  if (input.phone !== undefined) out.phone = input.phone;
  if (input.type !== undefined) out.type = input.type;
  if (input.message !== undefined) out.message = input.message;
  if (input.status !== undefined) out.status = input.status;
  return out;
};

// DB → API (used on read)
export const fromDb = (row: ContactRow | null) => {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    type: row.type,
    message: row.message,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
};