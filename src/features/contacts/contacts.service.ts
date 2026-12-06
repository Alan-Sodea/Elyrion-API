import { supabase } from '../../lib/supabase';
import { toDb, fromDb, ContactInput, ContactRow } from './contacts.mapper';

// CREATE
export const createContact = async (input: ContactInput) => {
  const { data, error } = await supabase
    .from('contacts')
    .insert([toDb(input)])
    .select()
    .maybeSingle();
  if (error) throw error;
  return fromDb(data as ContactRow | null);
};

// READ ALL (paginated, only non-deleted via the view)
export const getAllContacts = async (
  page: number,
  limit: number,
  filters: { status?: string; type?: string; search?: string } = {}
) => {
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = supabase
    .from('active_contacts')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (filters.status) query = query.eq('status', filters.status);
  if (filters.type) query = query.eq('type', filters.type);
  if (filters.search) {
    const term = `%${filters.search}%`;
    query = query.or(`full_name.ilike.${term},email.ilike.${term}`);
  }

  const { data, error, count } = await query;
  if (error) throw error;
  return { data: (data ?? []).map((r) => fromDb(r as ContactRow)), count: count ?? 0 };
};

// READ ONE
export const getContactById = async (id: string) => {
  const { data, error } = await supabase
    .from('active_contacts')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return fromDb(data as ContactRow | null);
};

// UPDATE
export const updateContact = async (id: string, input: ContactInput) => {
  const { data, error } = await supabase
    .from('contacts')
    .update({ ...toDb(input), updated_at: new Date().toISOString() })
    .eq('id', id)
    .is('deleted_at', null) // don't update soft-deleted records
    .select()
    .maybeSingle();
  if (error) throw error;
  return fromDb(data as ContactRow | null);
};

// DELETE (soft)
export const deleteContact = async (id: string) => {
  const { data, error } = await supabase
    .from('contacts')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
    .is('deleted_at', null) // idempotent: no-op if already deleted
    .select()
    .maybeSingle();
  if (error) throw error;
  return fromDb(data as ContactRow | null);
};

// RESTORE — annule la soft delete
export const restoreContact = async (id: string) => {
  const { data, error } = await supabase
    .from('contacts')
    .update({ deleted_at: null, updated_at: new Date().toISOString() })
    .eq('id', id)
    .not('deleted_at', 'is', null) // uniquement si actuellement supprimé
    .select()
    .maybeSingle();
  if (error) throw error;
  return fromDb(data as ContactRow | null);
};