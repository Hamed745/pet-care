"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  registerBookingConversationRoutes, validateMessageBody, publicMessage,
} = require("../bookingConversations.cjs");

function fixture() {
  const store = new Map();
  const routes = new Map();
  const snapshot = (path) => ({
    id: path.split("/").at(-1),
    exists: store.has(path),
    data: () => store.get(path),
  });
  const docRef = (path) => ({
    id: path.split("/").at(-1), path,
    get: async () => snapshot(path),
    collection: (name) => collection(`${path}/${name}`),
  });
  const collection = (prefix) => ({
    doc: (id) => docRef(`${prefix}/${id}`),
    limit: (count) => ({
      get: async () => {
        const docs = [...store.keys()].filter((path) =>
          path.startsWith(prefix + "/") &&
          path.split("/").length === prefix.split("/").length + 1
        ).slice(0, count).map(snapshot);
        return { docs, size: docs.length };
      },
    }),
  });
  class HttpError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }
  const db = {
    collection,
    runTransaction: async (fn) => fn({
      get: (ref) => ref.get(),
      create: (ref, value) => {
        if (store.has(ref.path)) throw new Error("Already exists.");
        store.set(ref.path, value);
      },
      update: (ref, value) => {
        if (!store.has(ref.path)) throw new Error("Missing document.");
        store.set(ref.path, { ...store.get(ref.path), ...value });
      },
    }),
  };
  const app = {
    get: (path, ...handlers) => routes.set(`GET ${path}`, handlers.at(-1)),
    post: (path, ...handlers) => routes.set(`POST ${path}`, handlers.at(-1)),
  };
  registerBookingConversationRoutes({
    app, db, signedInRoute: (handler) => [handler], HttpError,
    FieldValue: { serverTimestamp: () => "2026-12-01T10:00:00.000Z" },
  });
  async function call(method, kind, id, uid, body = {}, suffix = "") {
    const handler = routes.get(`${method} /api/booking-conversations/:kind/:id${suffix}`);
    assert.ok(handler, "Required message route must be registered.");
    let payload, status = 200, cache = "";
    const res = {
      set: (key, value) => { if (key === "Cache-Control") cache = value; return res; },
      status: (value) => { status = value; return res; },
      json: (data) => { payload = data; return res; },
    };
    await handler({ params: { kind, id }, authUser: { uid }, body }, res);
    return { status, payload, cache };
  }
  return { store, call };
}

function setup(store, kind, status) {
  const training = kind === "training";
  const id = training ? "visit-42" : "appointment-42";
  const parent = training ? "trainingAssessmentVisits" : "clinicAppointments";
  const provider = training ? "trainingCenters" : "clinicBranches";
  const field = training ? "centerId" : "clinicId";
  const manager = training ? "managerUid" : "ownerUid";
  store.set(`${parent}/${id}`, { ownerUid: "owner-1", [field]: "manager-1", status });
  store.set(`${provider}/manager-1`, { [manager]: "manager-1", status: "approved" });
  return id;
}

test("message text is plain, bounded and rejects malformed input", () => {
  assert.equal(validateMessageBody("  How old is the dog?  "), "How old is the dog?");
  assert.equal(validateMessageBody("line1\r\nline2"), "line1\nline2");
  assert.throws(() => validateMessageBody(""), /Write a message/);
  assert.throws(() => validateMessageBody(" ".repeat(12)), /Write a message/);
  assert.throws(() => validateMessageBody("x".repeat(1001)), /1000 characters/);
  assert.throws(() => validateMessageBody("abc\u0000def"), /1000 characters/);
  assert.throws(() => validateMessageBody({ text: "spoofed" }), /Write a message/);
});

for (const kind of ["clinic", "training"]) {
  const starting = kind === "clinic" ? "pending" : "requested";
  test(`${kind}: private owner-provider conversation supports questions and answers before approval`, async () => {
    const { store, call } = fixture();
    const id = setup(store, kind, starting);
    assert.equal((await call("GET", kind, id, "owner-1")).payload.open, true);
    assert.equal((await call("GET", kind, id, "manager-1")).payload.role, "provider");
    const question = await call("POST", kind, id, "manager-1", { text: "How old is the pet?" });
    assert.equal(question.status, 201);
    assert.deepEqual(Object.keys(question.payload.message).sort(), ["createdAt", "id", "role", "sequence", "text"]);
    assert.equal(question.payload.message.role, "provider");
    const answer = await call("POST", kind, id, "owner-1", { text: "Two years old." });
    assert.equal(answer.status, 201);
    assert.equal(answer.payload.message.role, "owner");
    const thread = await call("GET", kind, id, "owner-1");
    assert.equal(thread.payload.messages.length, 2);
    assert.deepEqual(thread.payload.messages.map((m) => m.text), ["How old is the pet?", "Two years old."]);
    assert.equal(thread.cache, "private, no-store");
    const list = await call("GET", kind, id, "manager-1");
    assert.equal(list.payload.messages.length, 2);
    assert.equal(store.get(`${kind === "clinic" ? "clinicAppointments" : "trainingAssessmentVisits"}/${id}`).lastConversationRole, "owner");
  });

  test(`${kind}: unrelated users cannot read or write messages`, async () => {
    const { store, call } = fixture();
    const id = setup(store, kind, starting);
    await assert.rejects(call("GET", kind, id, "outsider"), { status: 404 });
    await assert.rejects(call("POST", kind, id, "outsider", { text: "Hello" }), { status: 404 });
    await assert.rejects(call("POST", kind, "../escape", "owner-1", { text: "Hello" }), { status: 400 });
    await assert.rejects(call("POST", kind, id, "owner-1", { text: "Hello", role: "provider" }), { status: 400 });
    assert.equal((await call("GET", kind, id, "owner-1")).payload.messages.length, 0);
    const schema = kind === "clinic" ? "clinicBranches" : "trainingCenters";
    store.set(`${schema}/manager-1`, {
      ...(store.get(`${schema}/manager-1`)), status: "suspended",
    });
    await assert.rejects(call("GET", kind, id, "manager-1"), { status: 403 });
    assert.equal((await call("GET", kind, id, "owner-1")).payload.role, "owner");
  });

  test(`${kind}: conversation stops at confirmation and remains closed after completion`, async () => {
    const { store, call } = fixture();
    const id = setup(store, kind, starting);
    const parent = kind === "clinic" ? "clinicAppointments" : "trainingAssessmentVisits";
    await call("POST", kind, id, "owner-1", { text: "Can I bring a vaccination record?" });
    store.set(`${parent}/${id}`, { ...store.get(`${parent}/${id}`), status: "confirmed" });
    assert.equal((await call("GET", kind, id, "owner-1")).payload.open, false);
    await assert.rejects(call("POST", kind, id, "owner-1", { text: "More" }), { status: 409 });
    await assert.rejects(call("POST", kind, id, "manager-1", { text: "More" }), { status: 409 });
    store.set(`${parent}/${id}`, { ...store.get(`${parent}/${id}`), status: "completed" });
    const list = await call("GET", kind, id, "owner-1");
    assert.equal(list.payload.open, false);
    assert.equal(list.payload.messages.length, 1);
    await assert.rejects(call("POST", kind, id, "manager-1", { text: "Done" }), { status: 409 });
    await assert.rejects(call("POST", kind, id, "owner-1", { text: "More" }), { status: 409 });
  });
}

test("unknown booking kinds and IDs fail safely", async () => {
  const { call } = fixture();
  await assert.rejects(call("GET", "shops", "id1", "owner"), { status: 404 });
  await assert.rejects(call("GET", "training", "!!!", "owner"), { status: 400 });
  await assert.rejects(call("GET", "training", "nonexistent", "owner"), { status: 404 });
});

test("publicMessage never includes private Firebase sender UID", () => {
  const data = {
    senderUid: "sensitive-user-id",
    text: "Hello", role: "owner",
    createdAt: "2026-12-01T10:00:00.000Z",
  };
  assert.deepEqual(publicMessage({ id: "m1", data: () => data }), {
    id: "m1", text: "Hello", role: "owner", sequence: 0, createdAt: "2026-12-01T10:00:00.000Z",
  });
});

for (const kind of ["clinic", "training"]) {
  test(`${kind}: only an approved provider can mark received messages read`, async () => {
    const { store, call } = fixture();
    const id = setup(store, kind, kind === "clinic" ? "pending" : "requested");
    const path = (kind === "clinic" ? "clinicAppointments" : "trainingAssessmentVisits") + "/" + id;
    await call("POST", kind, id, "owner-1", { text: "New question" });
    assert.equal(store.get(path).lastOwnerMessageSequence, 1);
    await assert.rejects(call("POST", kind, id, "owner-1", { sequence: 1 }, "/read"), { status: 403 });
    await assert.rejects(call("POST", kind, id, "outsider", { sequence: 1 }, "/read"), { status: 404 });
    await assert.rejects(call("POST", kind, id, "manager-1", { sequence: 2 }, "/read"), { status: 400 });
    assert.equal((await call("POST", kind, id, "manager-1", { sequence: 1 }, "/read")).payload.providerReadSequence, 1);
    assert.equal((await call("POST", kind, id, "manager-1", { sequence: 0 }, "/read")).payload.providerReadSequence, 1);
    await call("POST", kind, id, "owner-1", { text: "Another question" });
    assert.equal(store.get(path).lastOwnerMessageSequence, 2);
    assert.equal(store.get(path).providerReadSequence, 1);
  });
}
