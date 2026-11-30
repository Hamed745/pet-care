import { useLanguage } from "../i18n/LanguageContext.jsx";

// Confirmation ends negotiation, not the scheduled appointment. Only terminal
// outcomes belong to History; don't infer completion from the calendar date.
export const isCurrentBooking = status => ["pending", "requested", "confirmed", "approved", "scheduled", "Upcoming"].includes(status);
export const isNegotiatingBooking = (kind, status) => (kind === "clinic" && status === "pending") || (kind === "training" && status === "requested");
export const filterBookingHistory = (items, history) => items.filter(item => isCurrentBooking(item.status) !== history);

export default function BookingHistoryTabs({ items, history, onChange }) {
  const { language } = useLanguage();
  const tr = (en, ru) => language === "ru" ? ru : en;
  const current = items.filter(item => isCurrentBooking(item.status)).length;
  const classes = selected => "min-h-10 rounded-lg px-3 py-2 text-sm font-bold " + (selected ? "bg-primary-700 text-white" : "border border-stone-200 bg-white text-ink-600 hover:bg-primary-50");
  return <div className="my-3 flex flex-wrap gap-2" role="group" aria-label={tr("Booking view", "Раздел записей")}>
    <button type="button" aria-pressed={!history} className={classes(!history)} onClick={() => onChange(false)}>{tr("Current bookings", "Текущие записи")} ({current})</button>
    <button type="button" aria-pressed={history} className={classes(history)} onClick={() => onChange(true)}>{tr("History", "История")} ({items.length - current})</button>
  </div>;
}
