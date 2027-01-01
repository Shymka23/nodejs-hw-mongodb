import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';

// Synthetic configuration only: no external SMTP or cloud request is made.
Object.assign(process.env, { NODE_ENV: 'production', SMTP_HOST: '127.0.0.1', SMTP_PORT: '2525', SMTP_USER: 'test', SMTP_PASSWORD: 'test', SMTP_FROM: 'test@example.com', APP_DOMAIN: 'https://example.invalid', JWT_SECRET: 'synthetic-only', CLOUDINARY_CLOUD_NAME: 'test', CLOUDINARY_API_KEY: 'synthetic-only', CLOUDINARY_API_SECRET: 'synthetic-only' });
const { createApp } = await import('../src/server.js');
const { SessionsCollection } = await import('../src/db/models/session.js');
const { UsersCollection } = await import('../src/db/models/user.js');

async function withServer(fn) {
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { await new Promise(resolve => server.close(resolve)); }
}

test('unauthorized and malformed cookie access is rejected without querying MongoDB', async () => {
  const find = SessionsCollection.findOneAndDelete;
  const del = SessionsCollection.deleteOne;
  let calls = 0;
  SessionsCollection.findOneAndDelete = () => { calls++; throw Error('unexpected DB access'); };
  SessionsCollection.deleteOne = () => { calls++; throw Error('unexpected DB access'); };
  try {
    await withServer(async base => {
      assert.equal((await fetch(`${base}/contacts`)).status, 401);
      const cookie = 'refreshToken=' + encodeURIComponent('j:{"$ne":null}');
      assert.equal((await fetch(`${base}/auth/refresh`, { method: 'POST', headers: { cookie } })).status, 401);
      assert.equal((await fetch(`${base}/auth/logout`, { method: 'POST', headers: { cookie } })).status, 204);
      assert.equal(calls, 0);
    });
  } finally { SessionsCollection.findOneAndDelete = find; SessionsCollection.deleteOne = del; }
});

test('Nodemailer constructs mail using local JSON transport only', async () => {
  const mail = await nodemailer.createTransport({ jsonTransport: true }).sendMail({ from: 'test@example.com', to: 'recipient@example.com', subject: 'Synthetic', text: 'No external SMTP request' });
  assert.match(mail.message, /No external SMTP request/);
});

const URI = 'mongodb://127.0.0.1:27017/dot_hw_mongodb_test';
if (process.env.TEST_MONGO_URI && process.env.TEST_MONGO_URI !== URI) throw Error('Refusing non-local database');
test('Mongo integration: contact CRUD isolation and refresh/logout', { skip: process.env.TEST_MONGO_URI !== URI }, async () => {
  await mongoose.connect(URI, { serverSelectionTimeoutMS: 5000 });
  try {
    await UsersCollection.init();
    await withServer(async base => {
      const request = (path, method, data, accessToken, cookie) => fetch(`${base}${path}`, { method, headers: { ...(data === undefined ? {} : { 'content-type': 'application/json' }), ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}), ...(cookie ? { cookie } : {}) }, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
      const password = 'SyntheticPassword123!';
      const createUser = async name => {
        const email = `${randomUUID()}@example.com`;
        const registration = await request('/auth/register', 'POST', { name, email, password });
        assert.equal(registration.status, 201);
        assert.ok(!('password' in (await registration.json()).data));
        const response = await request('/auth/login', 'POST', { email, password });
        assert.equal(response.status, 200);
        const header = response.headers.getSetCookie()[0];
        assert.match(header, /HttpOnly/i);
        assert.match(header, /Secure/i);
        return { accessToken: (await response.json()).data.accessToken, cookie: header.split(';')[0] };
      };
      const a = await createUser('Test A'), b = await createUser('Test B');
      const response = await request('/contacts', 'POST', { name: 'Synthetic', phoneNumber: '123456789', contactType: 'work' }, a.accessToken);
      assert.equal(response.status, 201);
      const contact = (await response.json()).data;
      const path = `/contacts/${contact._id}`;
      assert.equal((await request(path, 'GET', undefined, b.accessToken)).status, 404);
      assert.equal((await request(path, 'PATCH', { name: 'Unauthorized' }, b.accessToken)).status, 404);
      assert.equal((await request(path, 'DELETE', undefined, b.accessToken)).status, 404);
      assert.equal((await request(path, 'PATCH', { name: 'Updated' }, a.accessToken)).status, 200);
      assert.equal((await (await request(path, 'GET', undefined, a.accessToken)).json()).data.name, 'Updated');
      assert.equal((await (await request('/contacts', 'GET', undefined, b.accessToken)).json()).data.totalItems, 0);
      const refresh = await Promise.all([request('/auth/refresh', 'POST', undefined, undefined, a.cookie), request('/auth/refresh', 'POST', undefined, undefined, a.cookie)]);
      assert.deepEqual(refresh.map(r => r.status).sort(), [200, 401]);
      const replacement = refresh.find(r => r.status === 200);
      const newToken = (await replacement.json()).data.accessToken;
      const newCookie = replacement.headers.getSetCookie()[0].split(';')[0];
      assert.equal((await request('/contacts', 'GET', undefined, a.accessToken)).status, 401);
      assert.equal((await request(path, 'DELETE', undefined, newToken)).status, 204);
      assert.equal((await request('/auth/logout', 'POST', undefined, undefined, newCookie)).status, 204);
      assert.equal((await request('/contacts', 'GET', undefined, newToken)).status, 401);
      assert.equal((await request('/contacts', 'GET', undefined, b.accessToken)).status, 200);
    });
  } finally { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); }
});


test('unauthorized contact image update has no external side effect', async () => {
  const { patchContactController } = await import('../src/controllers/contacts.js');
  const { ContactsCollection } = await import('../src/db/models/contact.js');
  const { v2: cloudinary } = await import('cloudinary');
  const { writeFile, access, mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const oldFind = ContactsCollection.findOne, oldUpload = cloudinary.uploader.upload;
  const ownerId = new mongoose.Types.ObjectId(), contactId = new mongoose.Types.ObjectId().toString();
  const cwd = await mkdtemp(join(tmpdir(), 'hw-upload-test-'));
  const path = join(cwd, 'synthetic.jpg');
  let called = 0;
  try {
    await writeFile(path, Buffer.from([0xff, 0xd8, 0xff]));
    ContactsCollection.findOne = async filter => { assert.deepEqual(filter, { _id: contactId, userId: ownerId }); return null; };
    cloudinary.uploader.upload = async () => { called++; throw Error('unexpected external upload'); };
    await assert.rejects(patchContactController({ params: { contactId }, user: { _id: ownerId }, body: {}, file: { path } }, { json: () => assert.fail('denied request must not succeed') }), { status: 404 });
    assert.equal(called, 0);
    await assert.rejects(access(path), { code: 'ENOENT' });
  } finally {
    ContactsCollection.findOne = oldFind;
    cloudinary.uploader.upload = oldUpload;
    await rm(cwd, { force: true, recursive: true });
  }
});
