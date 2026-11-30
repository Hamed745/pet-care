import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const register = source("src/pages/Auth.jsx").split("export function Register()")[1].split("export function Forgot()")[0];

test("registration supports pet owner, clinic manager, and training center manager", () => {
  assert.match(register, /name="accountType"/);
  assert.match(register, /value="pet-owner"/);
  assert.match(register, /value="clinic"/);
  assert.match(register, /value="training"/);
  assert.match(register, />Pet Owner</);
  assert.match(register, />Clinic Branch Manager</);
  assert.match(register, />Training Center Manager</);
});

test("training and clinic signup choose a workspace, never a privileged backend role", () => {
  assert.match(register, /rememberClinicIntent\(credential\.user\.uid\)/);
  assert.match(register, /rememberTrainingIntent\(credential\.user\.uid\)/);
  assert.match(register, /next"\) === "\/training\/center"/);
  assert.match(register, /nav\(accountType === "clinic" \? "\/clinic"/);
  assert.doesNotMatch(register, /petcareAdmin\s*:\s*true/);
  const context = source("src/clinic/ClinicAudienceContext.jsx");
  assert.match(context, /trainingCenterApi\.roles\(\)/);
  assert.match(context, /not.*grant backend|never grant backend/i);
  assert.match(context, /isTrainingCenter:/);
});

test("service provider entry lets managers select exactly one of the two categories", () => {
  const page = source("src/pages/ServiceProviders.jsx");
  const app = source("src/App.jsx");
  assert.match(page, /Veterinary Clinic/);
  assert.match(page, /Dog Training Center/);
  assert.match(page, /switchWorkspace\(option\.role\)/);
  assert.match(app, /path="\/providers" element=\{<ServiceProviders/);
});
