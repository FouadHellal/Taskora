import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, makeCompany, makeContact, userClient, type Client, type TestContext } from './helpers.js';

let ctx: TestContext;
let admin: Client & { userId: number };
let tech: Client & { userId: number };
let readOnly: Client & { userId: number };
let companyId: number;

beforeAll(async () => {
  ctx = await createTestApp();
  admin = await userClient(ctx, 'administrator');
  tech = await userClient(ctx, 'technician');
  readOnly = await userClient(ctx, 'read_only');
  companyId = (await makeCompany(admin, 'Notes Client')).id;
});
afterAll(async () => ctx.close());

describe('record notes', () => {
  it('adds, lists, edits and deletes notes on companies, contacts and CIs', async () => {
    const n = await admin.post(`/api/v1/records/company/${companyId}/notes`, { body: '**QBR** planned for March' });
    expect(n.status).toBe(201);
    expect((await admin.get(`/api/v1/records/company/${companyId}/notes`)).body.data[0]).toMatchObject({ body: '**QBR** planned for March', userName: expect.any(String) });
    const e = await admin.patch(`/api/v1/records/company/${companyId}/notes/${n.body.id}`, { body: 'QBR moved to April' });
    expect(e.body.body).toBe('QBR moved to April');

    const contact = await makeContact(admin, companyId, 'Note', 'Person');
    expect((await admin.post(`/api/v1/records/contact/${contact.id}/notes`, { body: 'Prefers Teams calls' })).status).toBe(201);
    const lookups = (await admin.get('/api/v1/lookups')).body;
    const ci = (await admin.post('/api/v1/configuration-items', { name: 'NOTE-PC', ciTypeId: lookups.ciTypes[0].id, companyId })).body;
    expect((await admin.post(`/api/v1/records/ci/${ci.id}/notes`, { body: 'Disk replaced in 2025' })).status).toBe(201);

    expect((await admin.delete(`/api/v1/records/company/${companyId}/notes/${n.body.id}`)).status).toBe(200);
    expect((await admin.get(`/api/v1/records/company/${companyId}/notes`)).body.data).toHaveLength(0);
  });

  it('checks the record type, existence, permission and authorship', async () => {
    expect((await admin.get('/api/v1/records/invoice/1/notes')).status).toBe(404);
    expect((await admin.get('/api/v1/records/company/999999/notes')).status).toBe(404);
    expect((await admin.post(`/api/v1/records/company/${companyId}/notes`, { body: '' })).status).toBe(400);
    expect((await readOnly.post(`/api/v1/records/company/${companyId}/notes`, { body: 'nope' })).status).toBe(403);
    expect((await readOnly.get(`/api/v1/records/company/${companyId}/notes`)).status).toBe(200);
    const mine = (await tech.post(`/api/v1/records/company/${companyId}/notes`, { body: 'Tech note' })).body;
    const other = await userClient(ctx, 'technician');
    expect((await other.patch(`/api/v1/records/company/${companyId}/notes/${mine.id}`, { body: 'hijack' })).status).toBe(403);
  });
});

describe('record to-dos', () => {
  it('creates to-dos (assigned to me by default), completes and lists my open ones', async () => {
    const due = new Date(Date.now() + 86400_000).toISOString();
    const a = await tech.post(`/api/v1/records/company/${companyId}/todos`, { title: 'Send renewal quote', dueAt: due });
    expect(a.status).toBe(201);
    expect(a.body.assignedUserId).toBe(tech.userId);
    const b = (await admin.post(`/api/v1/records/company/${companyId}/todos`, { title: 'Call the CFO', assignedUserId: tech.userId })).body;
    let mine = (await tech.get('/api/v1/todos/mine')).body.data;
    expect(mine.map((t: any) => t.title)).toEqual(expect.arrayContaining(['Send renewal quote', 'Call the CFO']));
    expect(mine[0].recordName).toBe('Notes Client');

    const done = await tech.patch(`/api/v1/records/company/${companyId}/todos/${b.id}`, { done: true });
    expect(done.body.doneAt).toBeTruthy();
    mine = (await tech.get('/api/v1/todos/mine')).body.data;
    expect(mine.map((t: any) => t.title)).not.toContain('Call the CFO');
    const list = (await tech.get(`/api/v1/records/company/${companyId}/todos`)).body.data;
    expect(list.at(-1).title).toBe('Call the CFO'); // done items sort last
    expect((await tech.delete(`/api/v1/records/company/${companyId}/todos/${b.id}`)).status).toBe(200);
  });
});
