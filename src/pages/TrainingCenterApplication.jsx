import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { trainingCenterApi } from "../services/trainingCenterApi.js";
import { btn, btn2, card, input } from "../ui.js";

const DOCS = [["business_registration", "businessDoc"], ["trainer_qualification", "qualificationDoc"]];
const CONSENT_VERSION = "training-verification-demo-v1";
const FIELDS = [
  ["name", "name", 120, true],
  ["managerName", "managerName", 120, true],
  ["city", "cityField", 100, true],
  ["region", "region", 100, false],
  ["address", "addressField", 250, true],
  ["phone", "phoneField", 32, true],
  ["description", "description", 650, false],
  ["experienceSummary", "experienceSummary", 600, false],
  ["mapUrl", "mapLink", 500, false],
];

export default function TrainingCenterApplication({ center, copy, onSaved, onCancel }) {
  const [form, setForm] = useState(() => Object.fromEntries(FIELDS.map(([key]) => [key, center?.[key] || ""])));
  const [files, setFiles] = useState({});
  const [config, setConfig] = useState(null);
  const [existingDocs, setExistingDocs] = useState([]);
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const approvedEdit = center?.status === "approved";
  const isEdit = Boolean(center);

  useEffect(() => {
    if (approvedEdit) return;
    let active = true;
    trainingCenterApi.verificationConfig().then((result) => {
      if (active) setConfig(result);
    }).catch((err) => {
      if (active) { setError(err.message); setConfig({ uploadEnabled: false }); }
    });
    if (center?.id) trainingCenterApi.ownDocuments().then((result) => {
      if (active) setExistingDocs(result.documents || []);
    }).catch(() => {});
    return () => { active = false; };
  }, [approvedEdit, center?.id]);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!approvedEdit && !config?.uploadEnabled) { setError(copy.storageUnavailable); return; }
    if (!approvedEdit && !consent) { setError(copy.verificationConsent); return; }
    if (!approvedEdit && !DOCS.every(([kind]) =>
      files[kind] || existingDocs.some((item) => item.kind === kind && item.metadata))) {
      setError(copy.docRequired);
      return;
    }
    setSaving(true);
    try {
      if (approvedEdit) {
        const { center: updated } = await trainingCenterApi.updateCenter(form);
        onSaved(updated);
        return;
      }
      for (const [kind] of DOCS) {
        const file = files[kind];
        if (!file) continue;
        if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type) ||
            file.size < 1 || file.size > 5 * 1024 * 1024) {
          throw new Error(copy.uploadError);
        }
      }
      await trainingCenterApi.saveDraft(form);
      await trainingCenterApi.acceptDocumentConsent(CONSENT_VERSION);
      for (const [kind] of DOCS) {
        if (files[kind]) await trainingCenterApi.uploadDocument(kind, files[kind]);
      }
      const result = await trainingCenterApi.apply(form);
      onSaved(result.center);
    } catch (err) { setError(err.message || copy.uploadError); }
    finally { setSaving(false); }
  };

  return <form className={`${card} space-y-5 p-5 sm:p-7`} onSubmit={submit}>
    <div>
      <p className="text-xs font-extrabold uppercase tracking-wider text-primary-700">{copy.eyebrow}</p>
      <h2 className="mt-2 text-xl font-extrabold">{isEdit ? copy.editProfile : copy.register}</h2>
      <p className="mt-2 text-sm leading-6 text-ink-500">{copy.adminReview}</p>
    </div>
    {approvedEdit && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">{copy.editWarning}</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      {FIELDS.map(([key, label, maxLength, required]) => <label key={key} className={`block text-sm font-bold ${["description", "experienceSummary", "mapUrl"].includes(key) ? "sm:col-span-2" : ""}`}>
        {copy[label]}
        {["description", "experienceSummary"].includes(key)
          ? <textarea rows={3} maxLength={maxLength} className={`${input} mt-2`}
              value={form[key]} onChange={(e) => setForm((current) => ({ ...current, [key]: e.target.value }))}/>
          : <input required={required} type={key === "phone" ? "tel" : key === "mapUrl" ? "url" : "text"}
              maxLength={maxLength} className={`${input} mt-2`} value={form[key]}
              onChange={(e) => setForm((current) => ({ ...current, [key]: e.target.value }))}/>}
      </label>)}
    </div>
    {!approvedEdit && <section className="space-y-4 rounded-2xl border border-primary-100 bg-primary-50/50 p-4 sm:p-5">
      <div>
        <h3 className="font-extrabold">{copy.verificationHeading}</h3>
        <p className="mt-2 text-xs leading-6 text-ink-600">{copy.verificationSub}</p>
      </div>
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-semibold leading-6 text-amber-900">{copy.demoDocumentsWarning}</p>
      {config && !config.uploadEnabled && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{copy.storageUnavailable}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {DOCS.map(([kind, key]) => {
          const uploaded = existingDocs.some((doc) => doc.kind === kind && doc.metadata);
          return <label key={kind} className="block rounded-xl border border-stone-200 bg-white p-3 text-xs font-bold">
            {copy[key]}
            {uploaded && <span className="mt-1 block text-xs font-normal text-green-700">✓ {copy.save}</span>}
            <input className="mt-3 block w-full text-xs" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(event) => setFiles((value) => ({ ...value, [kind]: event.target.files?.[0] || null }))}/>
          </label>;
        })}
      </div>
      <label className="flex items-start gap-3 text-xs leading-6 text-ink-700">
        <input required type="checkbox" className="mt-1.5 accent-primary-700"
          checked={consent} onChange={(event) => setConsent(event.target.checked)}/>
        {copy.verificationConsent}
      </label>
    </section>}
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <div className="flex flex-wrap gap-3">
      <button className={btn} type="submit" disabled={saving || (!approvedEdit && !config?.uploadEnabled)}>
        <ShieldCheck size={16}/>
        {saving ? approvedEdit ? copy.saving : copy.uploadingDocs : approvedEdit ? copy.saveProfile : copy.submitCenter}
      </button>
      {onCancel && <button type="button" className={btn2} onClick={onCancel}>{copy.back}</button>}
    </div>
  </form>;
}
