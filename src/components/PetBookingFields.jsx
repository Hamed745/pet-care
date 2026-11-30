import { useLanguage } from "../i18n/LanguageContext.jsx";

export const petBookingDefaults = pet => ({
  petBreed: pet?.breed || "",
  petAge: pet?.age == null ? "" : String(pet.age),
  vaccinationStatus: "",
});

export const vaccinationLabels = {
  fully_vaccinated: ["Fully vaccinated", "Полностью вакцинирован"],
  partially_vaccinated: ["Partially vaccinated", "Частично вакцинирован"],
  not_vaccinated: ["Not vaccinated", "Не вакцинирован"],
  unknown: ["Not sure / not recorded", "Неизвестно"],
};

export default function PetBookingFields({ pet, value, onChange, disabled = false }) {
  const { language } = useLanguage();
  const tr = (en, ru) => language === "ru" ? ru : en;
  if (!pet) return null;
  const input = "mt-1.5 min-h-11 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-ink-900";
  const update = key => event => onChange({ [key]: event.target.value });
  return <fieldset disabled={disabled} className="col-span-full space-y-3 rounded-xl border border-stone-200 p-3">
    <legend className="px-1 text-sm font-extrabold">{tr("Pet information", "Информация о питомце")}</legend>
    <p className="text-xs text-ink-600">{pet.name} · {pet.type || pet.species || ""}</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-xs font-bold">{tr("Breed", "Порода")}
        <input required maxLength={100} className={input} value={value.petBreed || ""} onChange={update("petBreed")} placeholder={tr("Breed, mixed or unknown", "Порода, метис или неизвестно")}/>
      </label>
      <label className="text-xs font-bold">{tr("Age (years)", "Возраст (лет)")}
        <input required type="number" min={0} max={120} step="any" className={input} value={value.petAge ?? ""} onChange={update("petAge")}/>
      </label>
      <label className="text-xs font-bold sm:col-span-2">{tr("Vaccination status", "Статус вакцинации")}
        <select required className={input} value={value.vaccinationStatus || ""} onChange={update("vaccinationStatus")}>
          <option value="">{tr("Choose a status", "Выберите статус")}</option>
          {Object.entries(vaccinationLabels).map(([key, labels]) => <option key={key} value={key}>{tr(...labels)}</option>)}
        </select>
      </label>
    </div>
    <p className="text-xs text-ink-500">{tr("Confirm the age and breed from your pet profile. Vaccination status is owner-reported, not a veterinary certificate.", "Проверьте возраст и породу. Статус вакцинации указывается владельцем и не является ветеринарной справкой.")}</p>
  </fieldset>;
}
