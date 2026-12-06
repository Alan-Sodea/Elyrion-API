import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import app from '../src/app';
import { config } from '../src/config';
import { supabase } from '../src/lib/supabase';

const AUTH = { 'x-api-key': config.API_KEY };
const TEST_DOMAIN = '@apitest.local';
const TEST_SCOPE = 'apitest.local'; // utilisé pour scoper les queries list
const UNKNOWN_UUID = '00000000-0000-0000-0000-000000000000';

const buildContact = (overrides: Record<string, unknown> = {}) => ({
  fullName: 'Test User',
  email: `test-${randomUUID()}${TEST_DOMAIN}`,
  phone: '+237612345678',
  type: 'Residential',
  message: 'Automated test',
  ...overrides,
});

const createContact = (overrides: Record<string, unknown> = {}) =>
  request(app).post('/api/v1/contacts').set(AUTH).send(buildContact(overrides));

// Helper : construit une URL de list scoping uniquement sur les données de test
const listUrl = (params: Record<string, string | number> = {}) => {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) search.set(k, String(v));
  search.set('search', TEST_SCOPE);
  return `/api/v1/contacts?${search.toString()}`;
};

// Chaque test démarre avec une DB propre (uniquement les données de test)
beforeEach(async () => {
  await supabase.from('contacts').delete().like('email', `%${TEST_DOMAIN}`);
});

/* ------------------------------------------------------------------ */
/* 1. Health                                                          */
/* ------------------------------------------------------------------ */
describe('GET /health', () => {
  it('returns 200 with status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

/* ------------------------------------------------------------------ */
/* 2. Auth                                                            */
/* ------------------------------------------------------------------ */
describe('Authentication', () => {
  it('rejects missing api key → 401', async () => {
    const res = await request(app).get('/api/v1/contacts');
    expect(res.status).toBe(401);
  });

  it('rejects wrong api key → 401', async () => {
    const res = await request(app).get('/api/v1/contacts').set('x-api-key', 'nope');
    expect(res.status).toBe(401);
  });
});

/* ------------------------------------------------------------------ */
/* 3. POST /contacts                                                  */
/* ------------------------------------------------------------------ */
describe('POST /api/v1/contacts', () => {
  it('creates a contact → 201 with pending status', async () => {
    const res = await createContact();
    expect(res.status).toBe(201);
    expect(res.body.data.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.data.status).toBe('pending');
    expect(res.body.data.deletedAt).toBeNull();
  });

  it('rejects missing fullName → 400', async () => {
    const res = await request(app).post('/api/v1/contacts').set(AUTH).send({
      email: 'x@apitest.local',
      phone: '+237612345678',
      type: 'Other',
    });
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe('fullName');
  });

  it('rejects invalid email → 400', async () => {
    const res = await createContact({ email: 'bad' });
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe('email');
  });

  it('rejects invalid phone → 400', async () => {
    const res = await createContact({ phone: '123' });
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe('phone');
  });

  it('rejects invalid enum type → 400', async () => {
    const res = await createContact({ type: 'Bogus' });
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe('type');
  });

  it('rejects invalid enum status → 400', async () => {
    const res = await createContact({ status: 'bogus' });
    expect(res.status).toBe(400);
  });

  it('rejects message > 5000 chars → 400', async () => {
    const res = await createContact({ message: 'a'.repeat(5001) });
    expect(res.status).toBe(400);
  });
});

/* ------------------------------------------------------------------ */
/* 4. GET /contacts — list, pagination, filters                       */
/* ------------------------------------------------------------------ */
describe('GET /api/v1/contacts', () => {
  it('returns empty list when no data', async () => {
    const res = await request(app).get(listUrl()).set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });

  it('paginates correctly', async () => {
    await createContact();
    await createContact();
    await createContact();

    const res = await request(app)
      .get(listUrl({ page: 1, limit: 2 }))
      .set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta).toMatchObject({ page: 1, limit: 2, total: 3 });
  });

  it('filters by status', async () => {
    await createContact({ status: 'pending' });
    await createContact({ status: 'treated' });

    const res = await request(app).get(listUrl({ status: 'treated' })).set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].status).toBe('treated');
  });

  it('filters by type', async () => {
    await createContact({ type: 'Residential' });
    await createContact({ type: 'Tertiary' });

    const res = await request(app).get(listUrl({ type: 'Tertiary' })).set(AUTH);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].type).toBe('Tertiary');
  });

  it('searches by fullName / email', async () => {
    await createContact({ fullName: 'Alice Wonderland' });
    await createContact({ fullName: 'Bob Marley' });

    // On n'utilise PAS listUrl ici, sinon 'search=Alice' est écrasé par 'apitest.local'.
    // On filtre côté JS sur le domaine de test pour isoler des données de dev.
    const res = await request(app)
        .get('/api/v1/contacts?search=Alice')
        .set(AUTH);

    const testOnly = res.body.data.filter((c: { email: string }) =>
        c.email.includes(TEST_DOMAIN)
    );

    expect(testOnly).toHaveLength(1);
    expect(testOnly[0].fullName).toBe('Alice Wonderland');
  });

  it('combines filters', async () => {
    await createContact({ fullName: 'Combined A', status: 'pending', type: 'Residential' });
    await createContact({ fullName: 'Combined B', status: 'treated', type: 'Residential' });
    await createContact({ fullName: 'Combined C', status: 'pending', type: 'Tertiary' });

    const res = await request(app)
      .get(listUrl({ status: 'pending', type: 'Residential', search: 'Combined' }))
      .set(AUTH);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].fullName).toBe('Combined A');
  });

  it('rejects invalid status filter → 400', async () => {
    const res = await request(app).get(listUrl({ status: 'bogus' })).set(AUTH);
    expect(res.status).toBe(400);
  });

  it('rejects limit > 100 → 400', async () => {
    const res = await request(app).get(listUrl({ limit: 999 })).set(AUTH);
    expect(res.status).toBe(400);
  });
});

/* ------------------------------------------------------------------ */
/* 5. GET /contacts/:id                                               */
/* ------------------------------------------------------------------ */
describe('GET /api/v1/contacts/:id', () => {
  it('returns a contact by id', async () => {
    const create = await createContact();
    const res = await request(app).get(`/api/v1/contacts/${create.body.data.id}`).set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(create.body.data.id);
  });

  it('returns 404 for unknown uuid', async () => {
    const res = await request(app).get(`/api/v1/contacts/${UNKNOWN_UUID}`).set(AUTH);
    expect(res.status).toBe(404);
  });

  it('returns 400 for malformed id', async () => {
    const res = await request(app).get('/api/v1/contacts/not-a-uuid').set(AUTH);
    expect(res.status).toBe(400);
  });
});

/* ------------------------------------------------------------------ */
/* 6. PATCH /contacts/:id                                             */
/* ------------------------------------------------------------------ */
describe('PATCH /api/v1/contacts/:id', () => {
  it('updates status', async () => {
    const create = await createContact();
    const res = await request(app)
      .patch(`/api/v1/contacts/${create.body.data.id}`)
      .set(AUTH)
      .send({ status: 'treated' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('treated');
    expect(res.body.data.updatedAt).not.toBe(res.body.data.createdAt);
  });

  it('updates multiple fields', async () => {
    const create = await createContact();
    const res = await request(app)
      .patch(`/api/v1/contacts/${create.body.data.id}`)
      .set(AUTH)
      .send({ type: 'ImmoPromo', message: 'updated' });
    expect(res.status).toBe(200);
    expect(res.body.data.type).toBe('ImmoPromo');
    expect(res.body.data.message).toBe('updated');
  });

  it('rejects invalid update → 400', async () => {
    const create = await createContact();
    const res = await request(app)
      .patch(`/api/v1/contacts/${create.body.data.id}`)
      .set(AUTH)
      .send({ email: 'nope' });
    expect(res.status).toBe(400);
  });

  it('returns 404 for unknown uuid', async () => {
    const res = await request(app)
      .patch(`/api/v1/contacts/${UNKNOWN_UUID}`)
      .set(AUTH)
      .send({ status: 'treated' });
    expect(res.status).toBe(404);
  });
});

/* ------------------------------------------------------------------ */
/* 7. DELETE (soft) + restore                                         */
/* ------------------------------------------------------------------ */
describe('DELETE /api/v1/contacts/:id (soft) + restore', () => {
  it('soft-deletes and hides the contact', async () => {
    const create = await createContact();
    const id = create.body.data.id;

    const del = await request(app).delete(`/api/v1/contacts/${id}`).set(AUTH);
    expect(del.status).toBe(204);

    const get = await request(app).get(`/api/v1/contacts/${id}`).set(AUTH);
    expect(get.status).toBe(404);
  });

  it('is idempotent: second delete → 404', async () => {
    const create = await createContact();
    const id = create.body.data.id;

    await request(app).delete(`/api/v1/contacts/${id}`).set(AUTH);
    const second = await request(app).delete(`/api/v1/contacts/${id}`).set(AUTH);
    expect(second.status).toBe(404);
  });

  it('keeps the row in the DB (deleted_at set)', async () => {
    const create = await createContact();
    const id = create.body.data.id;
    await request(app).delete(`/api/v1/contacts/${id}`).set(AUTH);

    const { data } = await supabase
      .from('contacts')
      .select('id, deleted_at')
      .eq('id', id)
      .single();

    expect(data).not.toBeNull();
    expect(data!.deleted_at).not.toBeNull();
  });

  it('restores a soft-deleted contact', async () => {
    const create = await createContact();
    const id = create.body.data.id;
    await request(app).delete(`/api/v1/contacts/${id}`).set(AUTH);

    const restore = await request(app).patch(`/api/v1/contacts/${id}/restore`).set(AUTH);
    expect(restore.status).toBe(200);
    expect(restore.body.data.deletedAt).toBeNull();

    const get = await request(app).get(`/api/v1/contacts/${id}`).set(AUTH);
    expect(get.status).toBe(200);
  });

  it('restore on a non-deleted contact → 404', async () => {
    const create = await createContact();
    const res = await request(app)
      .patch(`/api/v1/contacts/${create.body.data.id}/restore`)
      .set(AUTH);
    expect(res.status).toBe(404);
  });

  it('restore on unknown uuid → 404', async () => {
    const res = await request(app)
      .patch(`/api/v1/contacts/${UNKNOWN_UUID}/restore`)
      .set(AUTH);
    expect(res.status).toBe(404);
  });

  it('restore on malformed uuid → 400', async () => {
    const res = await request(app).patch('/api/v1/contacts/bogus/restore').set(AUTH);
    expect(res.status).toBe(400);
  });
});