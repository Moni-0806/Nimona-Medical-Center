import assert from "node:assert/strict";
import { test } from "node:test";

process.env.ADMIN_EMAIL = "admin@example.test";
process.env.ADMIN_PASSWORD = "test-admin-password";
process.env.ADMIN_JWT_SECRET = "unit-test-admin-signing-secret-that-is-long-enough";

const {
  createAdminToken,
  requireAdminAuth,
  verifyAdminToken,
} = await import("../middleware/adminAuth.js");
const { loginAdmin } = await import("../controllers/adminAuthController.js");

function invokeLogin(body) {
  const response = mockResponse();
  loginAdmin({ body }, response);
  return response;
}

function mockResponse() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    set(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    },
  };
}

test("admin login issues a verifiable admin token", () => {
  const response = invokeLogin({
    email: " ADMIN@example.test ",
    password: "test-admin-password",
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(verifyAdminToken(response.body.token)?.role, "admin");
  assert.equal(response.headers["Cache-Control"], "no-store");
});

test("admin login rejects invalid credentials", () => {
  const response = invokeLogin({
    email: "admin@example.test",
    password: "incorrect-password",
  });

  assert.equal(response.statusCode, 401);
  assert.equal(response.body.success, false);
  assert.equal(response.body.token, undefined);
});

test("admin token verification rejects tampered tokens", () => {
  const token = createAdminToken("admin@example.test");
  const [header, payload, signature] = token.split(".");
  const changedSignature = `${signature[0] === "a" ? "b" : "a"}${signature.slice(1)}`;
  const tampered = `${header}.${payload}.${changedSignature}`;

  assert.equal(verifyAdminToken(tampered), null);
});

test("admin middleware requires a valid bearer token", () => {
  const response = mockResponse();
  let nextCalled = false;
  requireAdminAuth(
    { get: () => "" },
    response,
    () => {
      nextCalled = true;
    },
  );
  assert.equal(response.statusCode, 401);
  assert.equal(nextCalled, false);
});

test("admin middleware accepts a valid admin token", () => {
  const token = createAdminToken("admin@example.test");
  const response = mockResponse();
  let nextCalled = false;
  const request = { get: () => `Bearer ${token}` };

  requireAdminAuth(request, response, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(request.adminEmail, "admin@example.test");
});
