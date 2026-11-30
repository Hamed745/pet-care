"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { centerProfile, visitRequest, validVisitDate, publicCenter, registerTrainingCenterRoutes } = require("../trainingCenters.cjs");

const centerInput = {
  name: "Learning Paws Center", managerName: "Anna Ivanova", city: "Krasnoyarsk", region: "Krasnoyarsk Krai",
  address: "Example Street 5", phone: "+7 999 123 45 67", description: "Personal assessments at our center",
  mapUrl: "https://2gis.ru/krasnoyarsk",
};
const now = Date.UTC(2026, 10, 30);

test("center applications validate required contact info and secure HTTPS map URLs", () => {
  assert.equal(centerProfile(centerInput).country, "RU");
  assert.throws(() => centerProfile({ ...centerInput, phone: "not valid" }), /telephone/);
  assert.throws(() => centerProfile({ ...centerInput, mapUrl: "javascript:alert(1)" }), /HTTPS map link/);
  assert.throws(() => centerProfile({ ...centerInput, mapUrl: "https://evil.example/map" }), /2GIS/);
  assert.throws(() => centerProfile({ ...centerInput, managerUid: "fake" }), /fields/);
});

test("assessment visits accept only valid local date/time, dog selection and bounded notes", () => {
  assert.equal(validVisitDate("2026-12-01", "12:30", now), true);
  assert.equal(validVisitDate("2026-02-30", "12:30", now), false);
  assert.equal(validVisitDate("2026-12-01", "25:30", now), false);
  assert.equal(validVisitDate("2026-11-01", "10:00", now), false);
  assert.deepEqual(visitRequest({ petId: "dog-1", date: "2026-12-02", time: "10:00", note: "" }, now), {
    petId: "dog-1", date: "2026-12-02", time: "10:00", note: "",
  });
  assert.throws(() => visitRequest({ petId: "../other", date: "2026-12-01", time: "10:00" }, now), /dog/);
  assert.throws(() => visitRequest({ petId: "dog-1", date: "2026-12-01", time: "10:00", mode: "home" }, now), /Invalid assessment request/);
});

test("public center listings never leak ownership data or admin review information", () => {
  const result = publicCenter({ id: "abc", data: () => ({
    name: "Test Center", city: "Moscow", phone: "+7 111 222 33 44",
    address: "Demo Street", country: "RU", managerUid: "private-manager",
    managerEmail: "private@example.com", reviewReason: "internal notes", status: "approved",
  }) });
  assert.equal(result.name, "Test Center");
  assert.equal(result.managerUid, undefined);
  assert.equal(result.managerEmail, undefined);
  assert.equal(result.reviewReason, undefined);
  assert.equal(result.status, undefined);
});

function fixture() {
  const routes = new Map();
  const stored = new Map();
  const app = Object.fromEntries(["get", "post", "put", "delete"].map((method) => [
    method, (path, ...handlers) => routes.set(`${method.toUpperCase()} ${path}`, handlers),
  ]));
  class HttpError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }
  const docRef = (path) => ({
    path,
    id: path.split("/").at(-1),
    get: async () => snapshot(path),
    create: async (value) => {
      if (stored.has(path)) throw Error("already exists");
      stored.set(path, value);
    },
    set: async (value, options) => {
      stored.set(path, options?.merge ? { ...stored.get(path), ...value } : value);
    },
    update: async (value) => stored.set(path, { ...stored.get(path), ...value }),
    collection: (name) => coll(`${path}/${name}`),
  });
  const snapshot = (path) => ({
    id: path.split("/").at(-1),
    exists: stored.has(path),
    data: () => stored.get(path),
    ref: docRef(path),
  });
  const coll = (path, field = null, expected = null, maximum = Infinity) => ({
    doc: (id) => docRef(`${path}/${id || "generated"}`),
    where: (key, op, value) => {
      assert.equal(op, "==");
      return coll(path, key, value, maximum);
    },
    limit: (n) => coll(path, field, expected, n),
    get: async () => {
      const docs = [...stored.keys()]
        .filter((key) => key.startsWith(`${path}/`) && key.split("/").length === path.split("/").length + 1)
        .filter((key) => !field || stored.get(key)?.[field] === expected)
        .slice(0, maximum)
        .map(snapshot);
      return { docs, empty: !docs.length, size: docs.length };
    },
  });
  const db = {
    collection: (name) => coll(name),
    runTransaction: async (fn) => fn({
      get: (ref) => ref.get(),
      set: (ref, value, options) => ref.set(value, options),
      update: (ref, value) => ref.update(value),
    }),
  };
  const FieldValue = { serverTimestamp: () => new Date().toISOString() };
  const documentStorage = {
    enabled: true, mode: "emulator", demoMode: false,
    verify: async () => true,
    store: async (_uid, _kind, file) => ({
      provider: "test-fixture", mimeType: file.mimeType, size: file.size,
      path: "synthetic-only", scanStatus: "synthetic_emulator_fixture",
    }),
    getMetadata: async (uid, kind) => {
      const value = stored.get(`trainingCenters/${uid}/verificationDocuments/${kind}`);
      return value ? { kind, mimeType: value.mimeType, size: value.size,
        updatedAt: value.updatedAt, scanStatus: value.scanStatus } : null;
    },
    read: async () => ({ bytes: Buffer.from("%PDF-1.7\\n%%EOF"), mimeType: "application/pdf" }),
    remove: async () => {},
  };
  registerTrainingCenterRoutes({
    app, db, signedInRoute: (handler) => [handler], adminRoute: (handler) => [handler],
    HttpError, FieldValue, documentStorage, audit: async () => {},
  });
  async function call(method, path, { uid, email = "", body = {}, params = {}, file = null } = {}) {
    const handlers = routes.get(`${method} ${path}`);
    assert.ok(handlers, `${method} ${path} route missing`);
    const req = { authUser: { uid, email }, body, params, file };
    const result = { code: 200, value: null };
    const res = { set: () => res, status: (code) => { result.code = code; return res; }, json: (value) => { result.value = value; return res; }, send: (value) => { result.value = value; return res; } };
    const next = (error) => { if (error) throw error; };
    await handlers.at(-1)(req, res, next);
    return result;
  }
  return { call, db, stored };
}

async function enrollCenter(call, uid = "manager") {
  await call("PUT", "/api/training-centers/mine/draft", { uid, body: { center: centerInput } });
  await call("POST", "/api/training-centers/mine/document-consent", {
    uid, body: { accepted: true, version: "training-verification-demo-v1" },
  });
  const file = { buffer: Buffer.from("%PDF-1.7\\n%%EOF"), mimetype: "application/pdf" };
  for (const kind of ["business_registration", "trainer_qualification"]) {
    await call("POST", "/api/training-centers/mine/documents/:kind", { uid, params: { kind }, file });
  }
  return call("POST", "/api/training-centers/mine", { uid, body: { center: centerInput } });
}

test("unapproved centers are invisible, and admin approval unlocks the public directory", async () => {
  const { call } = fixture();
  await enrollCenter(call, "manager");
  assert.equal((await call("GET", "/api/training-centers")).value.centers.length, 0);
  assert.equal((await call("GET", "/api/training-centers/mine", { uid: "manager" })).value.center.status, "pending");
  await call("POST", "/api/admin/training-centers/:id/decision", { uid: "admin", params: { id: "manager" }, body: { status: "approved" } });
  const publicListing = (await call("GET", "/api/training-centers")).value.centers;
  assert.equal(publicListing.length, 1);
  assert.equal(publicListing[0].managerUid, undefined);
  await call("PUT", "/api/training-centers/mine", { uid: "manager", body: { center: { ...centerInput, name: "Changed Center" } } });
  assert.equal((await call("GET", "/api/training-centers")).value.centers.length, 0);
});

test("visit request is for the owner's own dog, pending until center confirms, cancellable only by owner", async () => {
  const { call, stored } = fixture();
  await enrollCenter(call, "manager");
  await call("POST", "/api/admin/training-centers/:id/decision", { uid: "admin", params: { id: "manager" }, body: { status: "approved" } });
  stored.set("adminUserProfiles/owner", { name: "Mohamed Ahmed", email: "private@example.com" });
  stored.set("users/owner/pets/dog1", { name: "Rocky", type: "Dog", ownerUid: "owner" });
  stored.set("users/owner/pets/cat1", { name: "Mia", type: "Cat", ownerUid: "owner" });
  const req = { date: "2027-05-15", time: "12:30", petId: "dog1", note: "Pulling on walks" };
  await assert.rejects(call("POST", "/api/training-centers/:id/visits", { uid: "other", params: { id: "manager" }, body: req }), /Choose a dog/);
  await assert.rejects(call("POST", "/api/training-centers/:id/visits", { uid: "owner", params: { id: "manager" }, body: { ...req, petId: "cat1" } }), /Choose a dog/);
  const created = (await call("POST", "/api/training-centers/:id/visits", { uid: "owner", params: { id: "manager" }, body: { ...req, petAge: 2, petBreed: "German Shepherd", vaccinationStatus: "fully_vaccinated" } })).value.visit;
  assert.equal(created.ownerName, "Mohamed Ahmed");
  assert.equal(created.petAge, 2);
  assert.equal(created.petBreed, "German Shepherd");
  assert.equal(created.petSpecies, "Dog");
  assert.equal(created.vaccinationStatus, "fully_vaccinated");
  assert.equal(created.status, "requested");
  await assert.rejects(call("POST", "/api/training-centers/:id/visits", { uid: "owner", params: { id: "manager" }, body: req }), /already have an active/);
  assert.equal((await call("GET", "/api/training/visits/mine", { uid: "other" })).value.visits.length, 0);
  await assert.rejects(call("GET", "/api/training-centers/mine/visits", { uid: "other" }), /manager account/);
  await assert.rejects(call("POST", "/api/training-centers/mine/visits/:id/decision", { uid: "other", params: { id: created.id }, body: { status: "confirmed" } }), /manager account/);
  const confirmed = (await call("POST", "/api/training-centers/mine/visits/:id/decision", { uid: "manager", params: { id: created.id }, body: { status: "confirmed" } })).value.visit;
  assert.equal(confirmed.status, "confirmed");
  const cancelled = (await call("POST", "/api/training/visits/:id/cancel", { uid: "owner", params: { id: created.id } })).value.visit;
  assert.equal(cancelled.status, "cancelled");
  await assert.rejects(call("POST", "/api/training-centers/mine/visits/:id/decision", { uid: "manager", params: { id: created.id }, body: { status: "completed" } }), /transition/);
});

test("centers cannot submit or be approved without both verification documents", async () => {
  const { call, stored } = fixture();
  await assert.rejects(call("POST", "/api/training-centers/mine", { uid: "manager", body: { center: centerInput } }), /documents/);
  await call("PUT", "/api/training-centers/mine/draft", { uid: "manager", body: { center: centerInput } });
  await call("POST", "/api/training-centers/mine/document-consent", {
    uid: "manager", body: { accepted: true, version: "training-verification-demo-v1" },
  });
  const file = { buffer: Buffer.from("%PDF-1.7\\n%%EOF"), mimetype: "application/pdf" };
  await call("POST", "/api/training-centers/mine/documents/:kind", { uid: "manager", params: { kind: "business_registration" }, file });
  await assert.rejects(call("POST", "/api/training-centers/mine", { uid: "manager", body: { center: centerInput } }), /Both private verification documents/);
  stored.set("trainingCenters/manager", { ...stored.get("trainingCenters/manager"), status: "pending" });
  await assert.rejects(call("POST", "/api/admin/training-centers/:id/decision", {
    uid: "admin", params: { id: "manager" }, body: { status: "approved" },
  }), /documents/);
  assert.equal((await call("GET", "/api/training-centers")).value.centers.length, 0);
});

test("provider role lookup returns only the caller's clinic and center without admin secrets", async () => {
  const { call, stored } = fixture();
  stored.set("clinicBranches/user-1", { ownerUid: "user-1", name: "Clinic One", status: "approved", managerEmail: "secret@example.com" });
  stored.set("trainingCenters/user-1", { managerUid: "user-1", name: "Center One", status: "pending", reviewReason: "private" });
  stored.set("trainingCenters/other", { managerUid: "other", name: "Other", status: "approved" });
  const a = (await call("GET", "/api/me/provider-roles", { uid: "user-1" })).value;
  assert.equal(a.clinic.name, "Clinic One");
  assert.equal(a.center.status, "pending");
  assert.equal(a.clinic.managerEmail, undefined);
  assert.equal(a.center.reviewReason, undefined);
  const b = (await call("GET", "/api/me/provider-roles", { uid: "stranger" })).value;
  assert.equal(b.clinic, null);
  assert.equal(b.center, null);
});

test("center verification documents require a saved draft and explicit consent", async () => {
  const { call } = fixture();
  const file = { buffer: Buffer.from("%PDF-1.7\\n%%EOF"), mimetype: "application/pdf" };
  await assert.rejects(call("POST", "/api/training-centers/mine/documents/:kind", {
    uid: "manager", params: { kind: "business_registration" }, file,
  }), /Save a center draft/);
  await call("PUT", "/api/training-centers/mine/draft", { uid: "manager", body: { center: centerInput } });
  await assert.rejects(call("POST", "/api/training-centers/mine/documents/:kind", {
    uid: "manager", params: { kind: "business_registration" }, file,
  }), /notice/);
});


test("booking details validate owner-reported fields and never infer vaccinations", async () => {
  const { validateBookingDetails, petBookingSnapshot, bookingOwnerName, withLegacyOwnerNames } = require("../bookingDetails.cjs");
  assert.deepEqual(validateBookingDetails({ petAge: "0", petBreed: "Mixed", vaccinationStatus: "unknown" }), { petAge: 0, petBreed: "Mixed", vaccinationStatus: "unknown" });
  for (const petAge of ["", -1, 121, Infinity, true, null]) assert.throws(() => validateBookingDetails({ petAge }), /age/);
  assert.throws(() => validateBookingDetails({ vaccinationStatus: "certified" }), /vaccination/);
  assert.throws(() => validateBookingDetails({ petBreed: " " }), /breed/);
  assert.deepEqual(petBookingSnapshot({ type: "Dog", breed: "Mixed", age: 2, vaccines: [{ name: "Rabies" }], notes: "private" }, {}), { petSpecies: "Dog", petBreed: "Mixed", petAge: 2, vaccinationStatus: "unknown" });
  const db = { collection: name => { assert.equal(name, "adminUserProfiles"); return { doc: uid => ({ get: async () => ({ data: () => uid === "owner" ? { name: "Mohamed Ahmed", email: "private@example.com" } : undefined }) }) }; } };
  assert.equal(await bookingOwnerName(db, "owner", "Fallback"), "Mohamed Ahmed");
  assert.deepEqual(await withLegacyOwnerNames(db, [{ ownerUid: "owner", petName: "POB" }, { ownerUid: "owner", ownerName: "Original" }]), [{ ownerUid: "owner", petName: "POB", ownerName: "Mohamed Ahmed" }, { ownerUid: "owner", ownerName: "Original" }]);
});
