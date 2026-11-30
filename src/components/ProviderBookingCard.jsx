import { isNegotiatingBooking } from "./BookingHistoryTabs.jsx";
import { createContext, useState } from "react";
import { CalendarDays, ChevronRight, UserRound } from "lucide-react";
import { Modal } from "./ui.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { vaccinationLabels } from "./PetBookingFields.jsx";

export const ProviderBookingReadContext = createContext(null);

export default function ProviderBookingCard({ booking, kind, statusLabel, children }) {
  const [open, setOpen] = useState(false);
  const [locallyRead, setLocallyRead] = useState(0);
  const lastOwnerSequence = Number(booking.lastOwnerMessageSequence || (booking.lastConversationRole === "owner" ? booking.conversationMessageCount : 0) || 0);
  const unread = isNegotiatingBooking(kind, booking.status) && lastOwnerSequence > Math.max(locallyRead, Number(booking.providerReadSequence || 0));
  const { language } = useLanguage();
  const tr = (en, ru) => language === "ru" ? ru : en;
  const missing = tr("Not recorded", "Не указано");
  const ownerName = booking.ownerName || tr("Pet owner (name unavailable)", "Владелец (имя не указано)");
  const vaccination = Object.hasOwn(vaccinationLabels, booking.vaccinationStatus) ? vaccinationLabels[booking.vaccinationStatus] : vaccinationLabels.unknown;
  const age = booking.petAge == null || booking.petAge === "" ? missing :
    `${booking.petAge} ${tr("years", "лет")}`;
  const date = [booking.date, booking.time].filter(Boolean).join(" · ");
  const fields = [
    [tr("Pet name", "Кличка"), booking.petName],
    [tr("Species", "Вид"), booking.petSpecies || (kind === "training" ? tr("Dog", "Собака") : "")],
    [tr("Breed", "Порода"), booking.petBreed],
    [tr("Age", "Возраст"), age],
    [tr("Vaccination (owner-reported)", "Вакцинация (со слов владельца)"), tr(...vaccination)],
    ...(kind === "clinic" ? [[tr("Service", "Услуга"), booking.serviceName],
      [tr("Veterinarian", "Ветеринар"), booking.doctorName],
      [tr("Contact phone", "Телефон"), booking.contactPhone],
      [tr("Price", "Стоимость"), booking.price == null ? "" : String(booking.price)]] : []),
  ];
  const note = booking.note || booking.notes;
  const status = statusLabel || booking.status;
  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}
      className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-stone-200 bg-white p-4 text-left hover:border-primary-500 focus-visible:ring-2 focus-visible:ring-primary-500">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-50 text-primary-700"><UserRound size={21}/></span>
      <span className="min-w-0 flex-1">
        <strong className="block break-words text-base">{ownerName}</strong>
        {kind === "clinic" && booking.petName && <span className="block text-xs text-ink-500">{booking.petName}</span>}
        <span className="mt-1 flex items-center gap-1 text-xs text-ink-500"><CalendarDays size={13}/>{date}</span>
        {unread && <span className="mt-1 inline-block text-xs font-bold text-primary-700">{tr("New Reply", "Новый ответ")}</span>}
      </span>
      <span className="rounded-full bg-primary-50 px-2 py-1 text-xs font-bold text-primary-800">{status}</span>
      <ChevronRight size={18} className="shrink-0 text-ink-500"/>
    </button>
    <Modal open={open} onClose={() => setOpen(false)} title={tr("Booking Details", "Детали записи")} className="max-w-2xl max-h-[90dvh] overflow-y-auto">
      <p className="text-xs text-ink-500">{date} · {status}</p>
      <div className="my-4 flex items-center gap-3 border-y border-stone-200 py-4">
        <UserRound className="text-primary-700" size={24}/>
        <div><strong className="block break-words">{ownerName}</strong><p className="text-xs text-ink-500">{tr("Pet Owner", "Владелец питомца")}</p></div>
      </div>
      <h3 className="mb-3 text-base font-extrabold">{tr("Pet Information", "Информация о питомце")}</h3>
      <dl className="grid grid-cols-2 gap-4">
        {fields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-ink-500">{label}</dt><dd className="mt-1 break-words text-sm font-semibold">{value || missing}</dd></div>)}
      </dl>
      <div className="mt-4 border-t border-stone-200 pt-4">
        <h3 className="text-sm font-extrabold">{tr("Reason for visit / notes", "Причина визита / комментарии")}</h3>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{note || missing}</p>
      </div>
      <ProviderBookingReadContext.Provider value={setLocallyRead}>{children}</ProviderBookingReadContext.Provider>
    </Modal>
  </>;
}
