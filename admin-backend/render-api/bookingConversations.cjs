"use strict";

const { randomUUID } = require("node:crypto");

const BOOKING_KINDS = Object.freeze({
  clinic: {
    collection: "clinicAppointments",
    providerCollection: "clinicBranches",
    providerField: "clinicId",
    managerField: "ownerUid",
    activeStatuses: ["pending"],
    providerRole: "clinic",
  },
  training: {
    collection: "trainingAssessmentVisits",
    providerCollection: "trainingCenters",
    providerField: "centerId",
    managerField: "managerUid",
    activeStatuses: ["requested"],
    providerRole: "center",
  },
});
const BOOKING_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const MAX_MESSAGE_LENGTH = 1000;
const MAX_MESSAGES = 200;

function validateMessageBody(input) {
  if (typeof input !== "string") throw new Error("Write a message before sending.");
  const body = input.replace(/\r\n?/g, "\n").trim();
  if (!body) throw new Error("Write a message before sending.");
  if (body.length > MAX_MESSAGE_LENGTH || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(body)) {
    throw new Error("Message must be between 1 and 1000 characters.");
  }
  return body;
}

function publicMessage(doc) {
  const data = doc.data() || {};
  const stamp = data.createdAt?.toDate?.();
  return {
    id: doc.id,
    text: typeof data.text === "string" ? data.text : "",
    role: data.role === "owner" ? "owner" : "provider",
    sequence: Number(data.sequence || 0),
    createdAt: stamp ? stamp.toISOString() : typeof data.createdAt === "string" ? data.createdAt : null,
  };
}

function registerBookingConversationRoutes({ app, db, signedInRoute, HttpError, FieldValue }) {
  function routeDetails(req) {
    const kind = req.params.kind;
    const schema = BOOKING_KINDS[kind];
    if (!schema) throw new HttpError(404, "Conversation not found.");
    const id = req.params.id;
    if (typeof id !== "string" || !BOOKING_ID_PATTERN.test(id)) {
      throw new HttpError(400, "Invalid booking ID.");
    }
    return { schema, ref: db.collection(schema.collection).doc(id) };
  }

  async function participantRole(uid, schema, snapshot) {
    if (!snapshot.exists) throw new HttpError(404, "Conversation not found.");
    const data = snapshot.data() || {};
    if (data.ownerUid === uid) return "owner";
    if (data[schema.providerField] !== uid) throw new HttpError(404, "Conversation not found.");
    const provider = await db.collection(schema.providerCollection).doc(uid).get();
    if (!provider.exists || provider.data()?.[schema.managerField] !== uid ||
        provider.data()?.status !== "approved") {
      throw new HttpError(403, "Approved provider access required.");
    }
    return "provider";
  }

  app.get("/api/booking-conversations/:kind/:id", ...signedInRoute(async (req, res) => {
    const { schema, ref } = routeDetails(req);
    const booking = await ref.get();
    const role = await participantRole(req.authUser.uid, schema, booking);
    const messages = await ref.collection("conversationMessages").limit(MAX_MESSAGES).get();
    const records = messages.docs.map(publicMessage).sort((a, b) =>
      a.sequence - b.sequence ||
      String(a.createdAt || "").localeCompare(String(b.createdAt || "")) ||
      a.id.localeCompare(b.id));
    const open = schema.activeStatuses.includes(booking.data()?.status);
    res.set("Cache-Control", "private, no-store");
    res.json({ messages: records, open, role, limited: messages.size >= MAX_MESSAGES });
  }));

  // A separate authenticated mutation marks only messages actually returned to the provider.
  // It never changes booking status or message history.
  app.post("/api/booking-conversations/:kind/:id/read", ...signedInRoute(async (req, res) => {
    const { schema, ref } = routeDetails(req);
    const sequence = req.body?.sequence;
    if (!Number.isSafeInteger(sequence) || sequence < 0 || sequence > MAX_MESSAGES ||
        Object.keys(req.body || {}).some(key => key !== "sequence")) throw new HttpError(400, "Invalid read sequence.");
    const booking = await ref.get();
    if (await participantRole(req.authUser.uid, schema, booking) !== "provider") throw new HttpError(403, "Provider access required.");
    const providerRef = db.collection(schema.providerCollection).doc(req.authUser.uid);
    const readSequence = await db.runTransaction(async tx => {
      const current = await tx.get(ref);
      const provider = await tx.get(providerRef);
      const value = current.data() || {};
      if (!current.exists || value[schema.providerField] !== req.authUser.uid ||
          !provider.exists || provider.data()?.[schema.managerField] !== req.authUser.uid ||
          provider.data()?.status !== "approved") throw new HttpError(403, "Approved provider access required.");
      if (!schema.activeStatuses.includes(value.status)) throw new HttpError(409, "This booking is no longer awaiting confirmation.");
      if (sequence > Number(value.conversationMessageCount || 0)) throw new HttpError(400, "Invalid read sequence.");
      const next = Math.max(sequence, Number(value.providerReadSequence || 0));
      if (next > Number(value.providerReadSequence || 0)) tx.update(ref, { providerReadSequence: next });
      return next;
    });
    res.set("Cache-Control", "private, no-store");
    res.json({ providerReadSequence: readSequence });
  }));

  app.post("/api/booking-conversations/:kind/:id", ...signedInRoute(async (req, res) => {
    const { schema, ref } = routeDetails(req);
    let text;
    try { text = validateMessageBody(req.body?.text); }
    catch (error) { throw new HttpError(400, error.message); }

    // Refuse client-supplied authorship, status, timestamps or attachments.
    if (!req.body || Object.keys(req.body).some((key) => key !== "text")) {
      throw new HttpError(400, "Unexpected message fields.");
    }
    const booking = await ref.get();
    const role = await participantRole(req.authUser.uid, schema, booking);
    const messageRef = ref.collection("conversationMessages").doc(randomUUID());
    await db.runTransaction(async (tx) => {
      const current = await tx.get(ref);
      if (!current.exists) throw new HttpError(404, "Conversation not found.");
      if (role === "owner" && current.data()?.ownerUid !== req.authUser.uid ||
          role === "provider" && current.data()?.[schema.providerField] !== req.authUser.uid) {
        throw new HttpError(403, "You are not a participant in this booking.");
      }
      if (!schema.activeStatuses.includes(current.data()?.status)) {
        throw new HttpError(409, "Messages are available only before booking confirmation.");
      }
      const count = Number(current.data()?.conversationMessageCount || 0);
      if (!Number.isSafeInteger(count) || count >= MAX_MESSAGES) {
        throw new HttpError(409, "This conversation reached its message limit.");
      }
      tx.create(messageRef, {
        text, role, senderUid: req.authUser.uid, sequence: count + 1, createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(ref, {
        conversationMessageCount: count + 1,
        ...(role === "owner" ? { lastOwnerMessageSequence: count + 1 } : {}),
        lastConversationRole: role,
        lastConversationAt: FieldValue.serverTimestamp(),
      });
    });
    const written = await messageRef.get();
    res.set("Cache-Control", "private, no-store");
    res.status(201).json({ message: publicMessage(written) });
  }));
}

module.exports = { registerBookingConversationRoutes, validateMessageBody, publicMessage, BOOKING_KINDS };
