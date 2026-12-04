// Disposable HTTP workflows for employee and survey APIs.
require('dotenv').config();
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
const { request } = require('../../frontend/node_modules/playwright');

async function main() {
  const prisma = new PrismaClient();
  const contexts = [];
  const calls = [];
  const tag = `API-WORKFLOW-${Date.now()}`;
  let employeeId, surveyId;
  async function login(role, email, password) {
    const api = await request.newContext({ baseURL: 'http://localhost:3000' });
    contexts.push(api);
    const response = await api.post('/api/auth/sign-in', { headers: { 'x-app-role': role }, data: { email, password } });
    assert.equal(response.status(), 201, `${role} sign-in: ${await response.text()}`);
    return api;
  }
  async function call(api, role, method, path, data) {
    const response = await api[method](path, { headers: { 'x-app-role': role }, ...(data === undefined ? {} : { data }) });
    const body = await response.json();
    calls.push({ role, method: method.toUpperCase(), path, status: response.status() });
    assert.ok(response.ok(), `${role} ${method.toUpperCase()} ${path}: ${response.status()} ${JSON.stringify(body).slice(0, 500)}`);
    return body.data ?? body;
  }
  try {
    const admin = await login('admin', process.env.MIVA_TEST_ADMIN_EMAIL || 'admin1@miva.vn', process.env.MIVA_TEST_ADMIN_PASSWORD || 'admin123');
    const vendor = await login('vendor', process.env.MIVA_TEST_VENDOR_EMAIL || 'vendor1@miva.vn', process.env.MIVA_TEST_VENDOR_PASSWORD || 'admin123');
    const password = 'Api-workflow-123!';
    const employee = await call(admin, 'admin', 'post', '/api/employees', { fullName: tag, email: `${tag.toLowerCase()}@example.com`, password, department: tag, position: 'QA', employmentType: 'full_time' });
    employeeId = employee.id;
    assert.ok(employeeId);
    const employeeList = await call(admin, 'admin', 'get', `/api/employees?q=${encodeURIComponent(tag)}`);
    assert.ok(Array.isArray(employeeList.list) && employeeList.list.some(item => item.id === employeeId), 'created employee missing from list');
    await call(admin, 'admin', 'get', '/api/employees/departments');
    await call(admin, 'admin', 'get', `/api/employees/${employeeId}`);
    await call(admin, 'admin', 'patch', `/api/employees/${employeeId}`, { fullName: `${tag} Updated` });
    await call(admin, 'admin', 'patch', `/api/employees/${employeeId}/schedule`, { shiftName: 'Ca sáng', shiftStart: '08:00', shiftEnd: '17:00', shiftHours: 8, workDays: ['T2', 'T3', 'T4', 'T5', 'T6'] });
    await call(admin, 'admin', 'patch', `/api/employees/${employeeId}/status`, { status: 'inactive' });
    await call(admin, 'admin', 'patch', `/api/employees/${employeeId}/status`, { status: 'active' });
    const employeeApi = await login('employee', `${tag.toLowerCase()}@example.com`, password);
    await call(employeeApi, 'employee', 'get', '/api/employees/profile');
    await call(employeeApi, 'employee', 'patch', '/api/employees/profile', { phone: '0900000000' });
    const notification = await call(admin, 'admin', 'post', '/api/employees/notifications/send', { employeeId, title: tag, content: 'API test', type: 'info' });
    assert.ok(notification.notification?.id);
    const myNotifications = await call(employeeApi, 'employee', 'get', '/api/employees/notifications/mine');
    assert.ok(Array.isArray(myNotifications.list) && myNotifications.list.some(item => item.id === notification.notification.id), 'sent notification missing from employee inbox');
    await call(employeeApi, 'employee', 'patch', `/api/employees/notifications/${notification.notification.id}/read`);
    await call(employeeApi, 'employee', 'patch', '/api/employees/notifications/read-all');
    await call(employeeApi, 'employee', 'get', '/api/orders/admin/all');

    const survey = await call(vendor, 'vendor', 'post', '/api/surveys', { title: tag, triggerType: 'manual', questions: [{ question: 'API hoạt động?', type: 'text', required: false, position: 0, options: [] }] });
    surveyId = survey.id;
    assert.ok(surveyId);
    await call(vendor, 'vendor', 'get', `/api/surveys/${surveyId}/manage`);
    await call(vendor, 'vendor', 'patch', `/api/surveys/${surveyId}`, { title: `${tag} Updated` });
    await call(vendor, 'vendor', 'get', `/api/surveys/${surveyId}/results`);
    await call(vendor, 'vendor', 'delete', `/api/surveys/${surveyId}`);
    await call(admin, 'admin', 'delete', `/api/employees/${employeeId}`);
  } finally {
    for (const api of contexts) await api.dispose();
    if (surveyId) await prisma.survey.deleteMany({ where: { id: surveyId, title: { startsWith: tag } } });
    if (employeeId) await prisma.employee.deleteMany({ where: { id: employeeId, email: `${tag.toLowerCase()}@example.com` } });
    await prisma.$disconnect();
  }
  console.log(JSON.stringify({ calls: calls.length, calls }, null, 2));
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; });
