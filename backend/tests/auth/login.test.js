const request = require('supertest');
const { app } = require('../../app');
const { User, Role } = require('../../models');
const sequelize = require('../../config/database');

beforeAll(async () => {
  await sequelize.query('TRUNCATE "ActivityTrackers", "Users" RESTART IDENTITY CASCADE');
});

test('email + password → dev code in the log → token → profile', async () => {
  const admin = await Role.findOne({ where: { name: 'admin' } });
  await User.create({ UserID: 1, username: 'Admin', email: 'admin@test.flame.edu.in', password: 'S3cret!pass', roleId: admin.id });

  const step1 = await request(app).post('/api/auth/login')
    .set({ 'x-device-id': 'test-device', 'user-agent': 'test-agent' })
    .send({ email: 'admin@test.flame.edu.in', password: 'S3cret!pass', deviceId: 'test-device' })
    .expect(200);
  expect(step1.body).toMatchObject({ message: 'verify', userId: expect.any(Number) });

  const line = console.log.mock.calls.map((c) => String(c[0])).find((l) => /verification code for/.test(l));
  const code = line.match(/verification code for .*: ([A-Z0-9]+)/)[1];

  const step2 = await request(app).post('/api/auth/verify-code')
    .set({ 'x-device-id': 'test-device', 'user-agent': 'test-agent' })
    .send({ userId: step1.body.userId, code, deviceId: 'test-device' })
    .expect(200);
  expect(step2.body).toMatchObject({ message: 'success', token: expect.any(String), expiresAt: expect.anything(), user: { role: 'admin' } });

  await request(app).get('/api/auth/profile')
    .set({ Authorization: `Bearer ${step2.body.token}`, 'x-device-id': 'test-device', 'user-agent': 'test-agent' })
    .expect(200);
});

test('wrong password → 401', async () => {
  await request(app).post('/api/auth/login').send({ email: 'admin@test.flame.edu.in', password: 'nope' }).expect(401);
});
