import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Dog Training routes cover only centers and assessment visits", () => {
  const app = source("src/App.jsx");
  assert.match(app, /path="\/training" element=\{<TrainingDirectory/);
  assert.match(app, /path="\/training\/visits" element=\{<MyTrainingVisits/);
  assert.match(app, /path="\/training\/center" element=\{<TrainingCenterPortal/);
  assert.match(app, /path="\/admin\/training-centers" element=\{<AdminGate><AdminApp startTraining/);
  assert.match(app, /path="\/services\/training" element=\{<Navigate to="\/training"/);
});

test("Training UI displays only approved centers and never books online lessons or payments", () => {
  const page = source("src/pages/Training.jsx");
  const api = source("src/services/trainingCenterApi.js");
  const server = source("admin-backend/render-api/trainingCenters.cjs");
  assert.match(page, /trainingCenterApi\.list\(\)/);
  assert.match(page, /trainingCenterApi\.requestVisit\(center\.id/);
  assert.match(page, /dogs = pets\.filter\(isDog\)/);
  assert.match(page, /copy\.disclaimer/);
  assert.match(page, /copy\.contact/);
  assert.match(api, /\/api\/training-centers\/\$\{encodeURIComponent\(id\)\}\/visits/);
  assert.match(server, /where\("status", "==", "approved"\)/);
  assert.doesNotMatch(page, /<option value="online"|<option value="home"|<option value="group"|<option value="boarding"/);
  assert.doesNotMatch(page, /trainingCenterApi\.pay|paymentMethod|stripe|checkout/);
});

test("Sample center is clearly labeled and no fake requests go to real API", () => {
  const page = source("src/pages/Training.jsx");
  assert.match(page, /const SAMPLE = \{/);
  assert.match(page, /preview: true/);
  assert.match(page, /if \(preview\) \{/);
  assert.match(page, /sessionStorage\.setItem/);
  assert.match(page, /await trainingCenterApi\.requestVisit/);
  const text = source("src/features/training/trainingCopy.js");
  assert.match(text, /sample: "Sample center/);
  assert.match(text, /sample: "Демо-центр/);
  assert.match(text, /not a training program booking/);
});

test("Users can find training centers from home and the shared navigation", () => {
  const home = source("src/pages/Home.jsx");
  const layout = source("src/components/Layout.jsx");
  assert.match(home, /to: "\/training", title:/);
  assert.match(layout, /\["\/training", t\("training.nav"/);
  assert.match(layout, /to="\/providers"/);
  assert.doesNotMatch(layout, /to="\/admin\/training-centers"/);
});

test("Center manager owns confirmations and admin owns publication approvals", () => {
  const page = source("src/pages/TrainingCenterPortal.jsx");
  const backend = source("admin-backend/render-api/trainingCenters.cjs");
  assert.match(page, /trainingCenterApi\.decideVisit/);
  assert.match(page, /trainingCenterApi\.reviewCenter/);
  assert.match(page, /trainingCenterApi\.adminDownloadDocument/);
  assert.match(backend, /req\.authUser\.uid/);
  assert.match(backend, /requireManaged\(req, true\)/);
  assert.match(backend, /\/api\/admin\/training-centers\/\:id\/decision/);
  assert.match(backend, /Only pending centers can be approved/);
});

test("provider tabs share the review table and keep training decisions in the dialog", () => {
  const admin = source("src/admin/AdminApp.jsx");
  const table = source("src/admin/ProviderApprovalTable.jsx");
  const training = source("src/pages/TrainingCenterPortal.jsx");
  assert.doesNotMatch(admin, /<Link to="\/admin\/training-centers"/);
  assert.match(source("src/admin/AdminClinicApprovals.jsx"), /<ProviderApprovalTable items=\{clinics\}/);
  assert.match(training, /<ProviderApprovalTable training/);
  assert.match(table, /filter === "all" \|\| item.status === filter/);
  assert.match(table, /training \? item.managerEmail : item.email/);
  assert.match(table, /onReview\(item\)/);
  assert.match(training, /!documentsReviewed\(center.id\)[\s\S]*role="dialog"/);
});
