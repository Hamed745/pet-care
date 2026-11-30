import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("clinic and training bookings expose shared authenticated reply API", () => {
  const backend = source("admin-backend/render-api/bookingConversations.cjs");
  const server = source("admin-backend/render-api/server.cjs");
  const frontend = source("src/services/bookingConversationApi.js");
  assert.match(backend, /"clinicAppointments"/);
  assert.match(backend, /"trainingAssessmentVisits"/);
  assert.match(backend, /"conversationMessages"/);
  assert.match(backend, /participantRole\(req\.authUser\.uid/);
  assert.match(backend, /activeStatuses\.includes/);
  assert.match(backend, /MAX_MESSAGE_LENGTH = 1000/);
  assert.match(server, /registerBookingConversationRoutes\(/);
  assert.match(frontend, /auth\.currentUser\.getIdToken\(\)/);
  assert.match(frontend, /cache: "no-store"/);
  assert.doesNotMatch(frontend, /role: ["'](owner|provider)/);
});

test("booking conversation is accessible for owners and approved providers in each booking UI", () => {
  const paths = [
    "src/pages/Training.jsx",
    "src/pages/TrainingCenterPortal.jsx",
    "src/features/nearby/MyClinicAppointments.jsx",
    "src/pages/ClinicWorkspace.jsx",
    "src/pages/ClinicPortal.jsx",
  ];
  for (const path of paths) {
    const code = source(path);
    assert.match(code, /BookingConversation/);
    assert.match(code, /bookingId=\{/);
  }
  const trainingOwner = source("src/pages/Training.jsx");
  assert.match(trainingOwner, /legacyNote=\{visit\.decisionNote \|\| ""\}/);
  assert.match(trainingOwner, /preview=\{Boolean\(visit\.preview\)\}/);
  assert.match(source("src/pages/TrainingCenterPortal.jsx"), /kind="training"/);
  assert.match(source("src/pages/ClinicWorkspace.jsx"), /kind="clinic"/);
});

test("reply UI handles statuses and prevents sending for closed appointments", () => {
  const ui = source("src/components/BookingConversation.jsx");
  assert.match(ui, /clinic: \["pending"\]/);
  assert.match(ui, /training: \["requested"\]/);
  assert.match(ui, /bookingConversationApi\.send/);
  assert.match(ui, /legacyNote/);
  assert.match(ui, /!serverOpen/);
  assert.match(ui, /maxLength=\{1000\}/);
  assert.match(ui, /language === "ru"/);
  assert.doesNotMatch(ui, /dangerouslySetInnerHTML/);
});

test("clinic booking list keeps unread reply hint as server-owned metadata", () => {
  const clinics = source("admin-backend/render-api/clinics.cjs");
  assert.match(clinics, /lastConversationRole: data\.lastConversationRole/);
  const training = source("admin-backend/render-api/trainingCenters.cjs");
  assert.match(training, /\.\.\.value/);
  const backend = source("admin-backend/render-api/bookingConversations.cjs");
  assert.match(backend, /lastConversationRole: role/);
});


test("provider booking cards hide full booking details inside an accessible modal", () => {
  const card = source("src/components/ProviderBookingCard.jsx");
  assert.match(card, /booking\.ownerName/);
  assert.match(card, /aria-haspopup="dialog"/);
  assert.match(card, /<Modal open=\{open\}/);
  assert.match(card, /booking\.petAge/);
  assert.match(card, /booking\.vaccinationStatus/);
  for (const file of ["src/pages/TrainingCenterPortal.jsx", "src/pages/ClinicWorkspace.jsx", "src/pages/ClinicPortal.jsx"]) {
    const code = source(file);
    assert.match(code, /<ProviderBookingCard/);
    assert.match(code, /initialExpanded/);
  }
  for (const file of ["src/pages/Training.jsx", "src/pages/ClinicDirectory.jsx", "src/features/nearby/OurClinicBookingModal.jsx"]) assert.match(source(file), /<PetBookingFields/);
});


test("current and historical booking lists are separate; confirmation hides messages entirely", () => {
  const history = source("src/components/BookingHistoryTabs.jsx");
  assert.match(history, /"pending", "requested", "confirmed"/);
  assert.match(history, /isCurrentBooking\(item.status\) !== history/);
  assert.match(history, /aria-pressed=\{history\}/);
  const ui = source("src/components/BookingConversation.jsx");
  assert.match(ui, /if \(!isNegotiatingBooking\(props.kind, props.status\)\) return null/);
  assert.match(ui, /const \[open, setOpen\] = useState\(false\)/);
  for (const file of ["src/pages/Training.jsx", "src/pages/TrainingCenterPortal.jsx", "src/features/nearby/MyClinicAppointments.jsx", "src/pages/ClinicWorkspace.jsx", "src/pages/ClinicPortal.jsx", "src/pages/ClinicDirectory.jsx"]) {
    const code = source(file);
    assert.match(code, /<BookingHistoryTabs/);
    assert.match(code, /filterBookingHistory\(/);
  }
});
