"use strict";

const { validateBookingDetails, petBookingSnapshot, bookingOwnerName, withLegacyOwnerNames } = require("./bookingDetails.cjs");

const { randomUUID } = require("node:crypto");
const { MAX_DOCUMENT_BYTES, validateDocumentBytes } = require("./clinicDocumentStorage.cjs");

const CENTERS = "trainingCenters";
const VISITS = "trainingAssessmentVisits";
const ACTIVE_VISITS = new Set(["requested", "confirmed"]);
const DECISIONS = new Set(["approved", "rejected", "changes_requested", "suspended"]);
const TRAINING_DOCUMENTS = Object.freeze(["business_registration", "trainer_qualification"]);
const DOCUMENT_CONSENT_VERSION = "training-verification-demo-v1";
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function inputText(value, label, max = 200, required = true) {
  if (typeof value !== "string") throw new Error(`Invalid ${label}.`);
  const result = value.trim();
  if ((required && !result) || result.length > max) throw new Error(`Invalid ${label}.`);
  return result;
}

function centerProfile(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid training center.");
  const keys = ["name", "managerName", "city", "region", "address", "phone", "description", "mapUrl", "experienceSummary"];
  if (Object.keys(value).some((key) => !keys.includes(key))) throw new Error("Invalid training center fields.");
  const phone = inputText(value.phone, "telephone", 32);
  if (!/^[+\d\s()-]{7,32}$/.test(phone)) throw new Error("Invalid telephone number.");
  const mapUrl = inputText(value.mapUrl || "", "map URL", 500, false);
  if (mapUrl) {
    let url;
    try { url = new URL(mapUrl); } catch { throw new Error("Invalid map URL."); }
    if (url.protocol !== "https:" || url.username || url.password ||
        !["2gis.ru", "yandex.ru", "maps.yandex.ru", "google.com", "www.google.com", "maps.google.com"].includes(url.hostname)) {
      throw new Error("Use an HTTPS map link from 2GIS, Yandex Maps or Google Maps.");
    }
  }
  return {
    name: inputText(value.name, "center name", 120),
    managerName: inputText(value.managerName, "center manager", 120),
    experienceSummary: inputText(value.experienceSummary || "", "training experience", 600, false),
    city: inputText(value.city, "city", 100),
    region: inputText(value.region || "", "region", 100, false),
    address: inputText(value.address, "address", 250),
    phone,
    description: inputText(value.description || "", "description", 650, false),
    mapUrl,
    country: "RU",
  };
}

function validVisitDate(date, time, now = Date.now()) {
  if (typeof date !== "string" || typeof time !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return false;
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  if (year < 2025 || year > 2100 || hour > 23 || minute > 59) return false;
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) return false;
  // The appointment is a local wall-clock preference in the center's city; without a
  // location-specific timezone, don't invent a precise UTC instant.
  // Bound to today or the future, letting the center confirm the actual time.
  const today = new Date(now).toISOString().slice(0, 10);
  return date >= today;
}

function visitRequest(value, now = Date.now()) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some((key) => !["petId", "date", "time", "note", "petAge", "petBreed", "vaccinationStatus"].includes(key))) {
    throw new Error("Invalid assessment request.");
  }
  const petId = inputText(String(value.petId ?? ""), "dog", 80);
  if (!ID_PATTERN.test(petId)) throw new Error("Invalid dog selection.");
  const date = inputText(value.date, "date", 10);
  const time = inputText(value.time, "time", 5);
  if (!validVisitDate(date, time, now)) throw new Error("Select a valid visit date and time.");
  const note = inputText(value.note || "", "notes", 500, false);
  return { petId, date, time, note, ...validateBookingDetails(value) };
}

function serialize(snapshot) {
  const value = snapshot.data() || {};
  const stamp = (item) => item?.toDate?.().toISOString() || item || null;
  return { id: snapshot.id, ...value, createdAt: stamp(value.createdAt), updatedAt: stamp(value.updatedAt) };
}

function publicCenter(snapshot) {
  const center = serialize(snapshot);
  return {
    id: center.id, name: center.name, city: center.city, region: center.region,
    address: center.address, phone: center.phone, description: center.description,
    mapUrl: center.mapUrl, country: center.country,
  };
}

function registerTrainingCenterRoutes({
  app, db, signedInRoute, signedInDocumentRoute = signedInRoute,
  adminRoute, HttpError, FieldValue, audit, documentStorage = null,
}) {
  const centers = db.collection(CENTERS);
  const visits = db.collection(VISITS);
  const validId = (id) => {
    if (typeof id !== "string" || !ID_PATTERN.test(id)) throw new HttpError(400, "Invalid resource ID.");
    return id;
  };
  const checked = (parser, value) => {
    try { return parser(value); }
    catch (error) { throw new HttpError(400, error.message); }
  };
  const own = (req) => centers.doc(req.authUser.uid);
  const checkDocument = (kind) => {
    if (!TRAINING_DOCUMENTS.includes(kind)) throw new HttpError(400, "Unknown verification document.");
    return kind;
  };
  const readyStorage = async () => {
    if (!documentStorage?.enabled || !(await documentStorage.verify())) {
      throw new HttpError(503, "Private training document uploads are unavailable. Do not upload personal documents.");
    }
  };
  const allowApplicationEdit = (snap, uid) =>
    !snap.exists || (snap.data()?.managerUid === uid &&
      ["draft", "rejected", "changes_requested"].includes(snap.data().status));
  const requireVerifiedDocuments = async (uid, ref) => {
    await readyStorage();
    for (const kind of TRAINING_DOCUMENTS) {
      const doc = await ref.collection("verificationDocuments").doc(kind).get();
      if (!doc.exists || !(await documentStorage.getMetadata(uid, kind))) {
        throw new HttpError(400, "Both private verification documents must be uploaded before approval.");
      }
    }
  };
  const requireManaged = async (req, approved = false) => {
    const snapshot = await own(req).get();
    if (!snapshot.exists || snapshot.data()?.managerUid !== req.authUser.uid) {
      throw new HttpError(403, "Training center manager account required.");
    }
    if (approved && snapshot.data().status !== "approved") {
      throw new HttpError(403, "Training center approval required.");
    }
    return snapshot;
  };

  // Resolve authenticated workspace types with one server-backed call.
  // Account-registration choices in the browser never grant permissions.
  app.get("/api/me/provider-roles", ...signedInRoute(async (req, res) => {
    const uid = req.authUser.uid;
    const [clinic, center] = await Promise.all([
      db.collection("clinicBranches").doc(uid).get(), centers.doc(uid).get(),
    ]);
    const validClinic = clinic.exists && clinic.data()?.ownerUid === uid;
    const validCenter = center.exists && center.data()?.managerUid === uid;
    const project = (snapshot) => ({ id: snapshot.id, name: snapshot.data().name || "", status: snapshot.data().status || "draft" });
    res.set("Cache-Control", "private, no-store");
    res.json({ clinic: validClinic ? project(clinic) : null, center: validCenter ? project(center) : null });
  }));

  app.get("/api/training-centers/verification-config", async (_req, res, next) => {
    try {
      const uploadEnabled = Boolean(documentStorage?.enabled && await documentStorage.verify());
      res.set("Cache-Control", "no-store");
      res.json({
        uploadEnabled, demoUploads: documentStorage?.demoMode === true,
        emulatorDocuments: documentStorage?.mode === "emulator",
        acceptedMimeTypes: ["application/pdf","image/jpeg","image/png"],
        maxDocumentBytes: MAX_DOCUMENT_BYTES,
      });
    } catch { next(new HttpError(503, "Private training document storage is unavailable.")); }
  });

  // Public projection: no manager IDs, emails, review reasons, documents, or unpublished centers.
  app.get("/api/training-centers", async (req, res, next) => {
    try {
      const result = await centers.where("status", "==", "approved").limit(100).get();
      res.set("Cache-Control", "public, max-age=60");
      res.json({ centers: result.docs.map(publicCenter) });
    } catch (error) { next(error); }
  });

  app.get("/api/training-centers/mine", ...signedInRoute(async (req, res) => {
    const snapshot = await own(req).get();
    res.set("Cache-Control", "private, no-store");
    res.json({ center: snapshot.exists && snapshot.data().managerUid === req.authUser.uid ? serialize(snapshot) : null });
  }));

  // A profile can be saved as a draft, but a submitted center requires verification.
  app.put("/api/training-centers/mine/draft", ...signedInRoute(async (req, res) => {
    const profile = checked(centerProfile, req.body?.center);
    const uid = req.authUser.uid;
    const ref = own(req);
    await db.runTransaction(async (tx) => {
      const previous = await tx.get(ref);
      if (!allowApplicationEdit(previous, uid)) throw new HttpError(409, "This center application cannot be edited.");
      tx.set(ref, {
        ...profile, managerUid: uid, managerEmail: req.authUser.email || "",
        status: "draft", updatedAt: FieldValue.serverTimestamp(),
        ...(!previous.exists ? { createdAt: FieldValue.serverTimestamp() } : {}),
      }, { merge: true });
    });
    res.set("Cache-Control", "private, no-store");
    res.json({ center: serialize(await ref.get()) });
  }));

  app.post("/api/training-centers/mine/document-consent", ...signedInRoute(async (req, res) => {
    if (req.body?.accepted !== true || req.body?.version !== DOCUMENT_CONSENT_VERSION) {
      throw new HttpError(400, "Accept the training verification privacy notice.");
    }
    const ref = own(req), uid = req.authUser.uid;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists || !allowApplicationEdit(snap, uid)) throw new HttpError(409, "Save a center draft first.");
      tx.update(ref, { documentConsent: {
        acceptedBy: uid, version: DOCUMENT_CONSENT_VERSION,
        acceptedAt: FieldValue.serverTimestamp(), legalReviewStatus: "pending",
      }, updatedAt: FieldValue.serverTimestamp() });
    });
    await audit(uid, "training.document_consent", uid);
    res.json({ accepted: true, version: DOCUMENT_CONSENT_VERSION });
  }));

  app.get("/api/training-centers/mine/documents", ...signedInRoute(async (req, res) => {
    const uid = req.authUser.uid;
    const ref = own(req), snap = await ref.get();
    if (!snap.exists || snap.data()?.managerUid !== uid) throw new HttpError(404, "Training center not found.");
    const documents = await Promise.all(TRAINING_DOCUMENTS.map(async (kind) =>
      ({ kind, metadata: await documentStorage?.getMetadata(uid, kind) || null })));
    res.set("Cache-Control", "private, no-store");
    res.json({ documents });
  }));

  app.post("/api/training-centers/mine/documents/:kind", ...signedInDocumentRoute(async (req, res) => {
    const kind = checkDocument(req.params.kind);
    await readyStorage();
    const uid = req.authUser.uid;
    const ref = own(req);
    const snap = await ref.get();
    if (!snap.exists || !allowApplicationEdit(snap, uid)) throw new HttpError(409, "Save a center draft before uploading.");
    if (snap.data()?.documentConsent?.version !== DOCUMENT_CONSENT_VERSION ||
        snap.data()?.documentConsent?.acceptedBy !== uid) {
      throw new HttpError(400, "Accept the private verification document notice before uploading.");
    }
    const bytes = checked((value) => validateDocumentBytes(value, req.file?.mimetype), req.file?.buffer);
    let metadata;
    try { metadata = await documentStorage.store(uid, kind, bytes); }
    catch { throw new HttpError(503, "Private verification document upload failed."); }
    const docRef = ref.collection("verificationDocuments").doc(kind);
    let old = null;
    try {
      await db.runTransaction(async (tx) => {
        const current = await tx.get(ref);
        if (!allowApplicationEdit(current, uid)) throw new HttpError(409, "Application is no longer editable.");
        const previous = await tx.get(docRef);
        old = previous.exists ? previous.data() : null;
        tx.set(docRef, { ...metadata, updatedAt: FieldValue.serverTimestamp() });
      });
    } catch (error) {
      await documentStorage.remove(uid, kind, metadata).catch(() => {});
      throw error;
    }
    if (old) await documentStorage.remove(uid, kind, old).catch(() => {});
    await audit(uid, "training.document_uploaded", uid, kind);
    res.set("Cache-Control", "private, no-store");
    res.status(201).json({ document: await documentStorage.getMetadata(uid, kind) });
  }));

  app.post("/api/training-centers/mine", ...signedInRoute(async (req, res) => {
    const profile = checked(centerProfile, req.body?.center);
    const uid = req.authUser.uid, ref = own(req);
    await requireVerifiedDocuments(uid, ref);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists || !allowApplicationEdit(snap, uid)) {
        throw new HttpError(409, "Save a draft before submitting the training center.");
      }
      if (snap.data()?.documentConsent?.version !== DOCUMENT_CONSENT_VERSION ||
          snap.data()?.documentConsent?.acceptedBy !== uid) {
        throw new HttpError(400, "Accept the verification privacy notice first.");
      }
      const docs = await Promise.all(TRAINING_DOCUMENTS.map((kind) =>
        tx.get(ref.collection("verificationDocuments").doc(kind))));
      if (docs.some((doc) => !doc.exists)) throw new HttpError(400, "Verification documents are missing.");
      tx.set(ref, {
        ...profile, managerUid: uid, managerEmail: req.authUser.email || "",
        status: "pending", reviewReason: "", submittedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    });
    await audit(uid, "training.center_application", uid);
    res.json({ center: serialize(await ref.get()) });
  }));

  app.put("/api/training-centers/mine", ...signedInRoute(async (req, res) => {
    const profile = checked(centerProfile, req.body?.center);
    const uid = req.authUser.uid;
    const ref = own(req);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists || snap.data()?.managerUid !== uid) throw new HttpError(404, "Center not found.");
      if (snap.data().status === "suspended") throw new HttpError(403, "Center is suspended.");
      // Profile edits invalidate approval: the public directory never silently publishes unreviewed changes.
      tx.update(ref, {
        ...profile, status: "pending", reviewReason: "",
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    await audit(uid, "training.center_updated", uid);
    res.json({ center: serialize(await ref.get()) });
  }));

  app.get("/api/training-centers/mine/visits", ...signedInRoute(async (req, res) => {
    await requireManaged(req);
    const found = await visits.where("centerId", "==", req.authUser.uid).limit(200).get();
    res.set("Cache-Control", "private, no-store");
    res.json({ visits: (await withLegacyOwnerNames(db, found.docs.map(serialize))).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))) });
  }));

  app.get("/api/training/visits/mine", ...signedInRoute(async (req, res) => {
    const found = await visits.where("ownerUid", "==", req.authUser.uid).limit(200).get();
    res.set("Cache-Control", "private, no-store");
    res.json({ visits: found.docs.map(serialize).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))) });
  }));

  // Register these generic ID routes after /mine to prevent shadowing.
  app.get("/api/training-centers/:id", async (req, res, next) => {
    try {
      const snap = await centers.doc(validId(req.params.id)).get();
      if (!snap.exists || snap.data().status !== "approved") throw new HttpError(404, "Training center not found.");
      res.set("Cache-Control", "public, max-age=60");
      res.json({ center: publicCenter(snap) });
    } catch (error) { next(error); }
  });

  app.post("/api/training-centers/:id/visits", ...signedInRoute(async (req, res) => {
    const centerId = validId(req.params.id);
    const details = checked(visitRequest, req.body);
    const uid = req.authUser.uid;
    const pet = await db.collection("users").doc(uid).collection("pets").doc(details.petId).get();
    if (!pet.exists || pet.data()?.ownerUid !== uid || String(pet.data()?.type).toLowerCase() !== "dog") {
      throw new HttpError(400, "Choose a dog from your own PetCare account.");
    }
    const centerRef = centers.doc(centerId);
    const center = await centerRef.get();
    if (!center.exists || center.data()?.status !== "approved") throw new HttpError(404, "Training center is unavailable.");
    const existing = await visits.where("ownerUid", "==", uid).limit(100).get();
    if (existing.docs.some((doc) => {
      const entry = doc.data();
      return entry.centerId === centerId && String(entry.petId) === details.petId &&
        entry.date === details.date && ACTIVE_VISITS.has(entry.status);
    })) throw new HttpError(409, "You already have an active assessment request for this dog and day.");

    const ownerName = await bookingOwnerName(db, uid, req.authUser.name);
    const ref = visits.doc(randomUUID());
    const record = {
      centerId, centerName: center.data().name, ownerUid: uid,
      petId: details.petId, petName: pet.data().name, ownerName,
      ...petBookingSnapshot(pet.data(), details),
      date: details.date, time: details.time, note: details.note, status: "requested",
      decisionNote: "", createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    };
    await ref.create(record);
    res.set("Cache-Control", "private, no-store");
    res.status(201).json({ visit: serialize(await ref.get()) });
  }));

  app.post("/api/training/visits/:id/cancel", ...signedInRoute(async (req, res) => {
    const ref = visits.doc(validId(req.params.id));
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists || snap.data()?.ownerUid !== req.authUser.uid) throw new HttpError(404, "Visit not found.");
      if (!ACTIVE_VISITS.has(snap.data().status)) throw new HttpError(409, "This visit cannot be cancelled.");
      tx.update(ref, { status: "cancelled", updatedAt: FieldValue.serverTimestamp() });
    });
    res.json({ visit: serialize(await ref.get()) });
  }));

  app.post("/api/training-centers/mine/visits/:id/decision", ...signedInRoute(async (req, res) => {
    await requireManaged(req, true);
    const status = req.body?.status;
    if (!["confirmed", "declined", "completed", "not_accepted"].includes(status)) {
      throw new HttpError(400, "Invalid visit decision.");
    }
    const decisionNote = checked((value) => inputText(value || "", "decision note", 350, false), req.body?.note);
    const ref = visits.doc(validId(req.params.id));
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists || snap.data()?.centerId !== req.authUser.uid) throw new HttpError(404, "Visit not found.");
      const current = snap.data().status;
      const allowed = current === "requested" ? ["confirmed", "declined"] : current === "confirmed" ? ["completed", "not_accepted"] : [];
      if (!allowed.includes(status)) throw new HttpError(409, "Invalid visit status transition.");
      tx.update(ref, { status, decisionNote, updatedAt: FieldValue.serverTimestamp() });
    });
    res.json({ visit: serialize(await ref.get()) });
  }));

  app.get("/api/admin/training-centers", ...adminRoute(async (_req, res) => {
    const found = await centers.limit(200).get();
    res.set("Cache-Control", "private, no-store");
    res.json({ centers: found.docs.map(serialize) });
  }));

  app.get("/api/admin/training-centers/:id/documents", ...adminRoute(async (req, res) => {
    const id = validId(req.params.id);
    const snap = await centers.doc(id).get();
    if (!snap.exists) throw new HttpError(404, "Training center not found.");
    const documents = await Promise.all(TRAINING_DOCUMENTS.map(async (kind) => ({
      kind, metadata: await documentStorage?.getMetadata(id, kind) || null,
    })));
    res.set("Cache-Control", "private, no-store");
    res.json({ documents });
  }));

  app.get("/api/admin/training-centers/:id/documents/:kind", ...adminRoute(async (req, res) => {
    const id = validId(req.params.id), kind = checkDocument(req.params.kind);
    const snap = await centers.doc(id).get();
    if (!snap.exists) throw new HttpError(404, "Training center not found.");
    const file = await documentStorage?.read(id, kind);
    if (!file) throw new HttpError(404, "Verification document not found.");
    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Content-Type", file.mimeType);
    res.set("Content-Disposition", `attachment; filename="training-${kind}.${file.mimeType === "application/pdf" ? "pdf" : file.mimeType === "image/jpeg" ? "jpg" : "png"}"`);
    res.send(file.bytes);
  }));

  app.post("/api/admin/training-centers/:id/decision", ...adminRoute(async (req, res) => {
    const id = validId(req.params.id);
    const status = req.body?.status;
    if (!DECISIONS.has(status)) throw new HttpError(400, "Invalid review decision.");
    const reason = checked((value) => inputText(value || "", "review reason", 350, false), req.body?.reason);
    if (status !== "approved" && !reason) throw new HttpError(400, "A reason is required.");
    const ref = centers.doc(id);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new HttpError(404, "Training center not found.");
      if (status === "approved" && snap.data()?.status !== "pending") {
        throw new HttpError(409, "Only pending centers can be approved.");
      }
      if (status === "approved") {
        if (snap.data()?.documentConsent?.version !== DOCUMENT_CONSENT_VERSION) {
          throw new HttpError(409, "Verification documents and consent are required.");
        }
        const docs = await Promise.all(TRAINING_DOCUMENTS.map(kind =>
          tx.get(ref.collection("verificationDocuments").doc(kind))));
        if (docs.some(doc => !doc.exists)) throw new HttpError(409, "Verification documents are missing.");
      }
      tx.update(ref, { status, reviewReason: reason, reviewedBy: req.authUser.uid, reviewedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    });
    await audit(req.authUser.uid, `training.center_${status}`, id, reason);
    res.json({ center: serialize(await ref.get()) });
  }));
}

module.exports = {
  centerProfile, validVisitDate, visitRequest, publicCenter, registerTrainingCenterRoutes,
  TRAINING_DOCUMENTS, DOCUMENT_CONSENT_VERSION,
};
