import { useState } from "react";
import { ShieldCheck } from "lucide-react";

const statuses = ["draft", "pending", "changes_requested", "approved", "rejected", "suspended"];
const russian = {
  draft: "Черновик", pending: "На проверке", changes_requested: "Нужны исправления",
  approved: "Одобрено", rejected: "Отклонено", suspended: "Приостановлено",
  closed: "Закрыто", terminated: "Прекращено",
};

export default function ProviderApprovalTable({ items, language, training = false, onReview }) {
  const [filter, setFilter] = useState("all");
  const tr = (en, ru) => language === "ru" ? ru : en;
  const label = status => (language === "ru" && russian[status]) || status.replaceAll("_", " ");
  const choices = training ? statuses : [...statuses, "closed", "terminated"];
  const visible = items.filter(item => filter === "all" || item.status === filter);
  const title = training ? tr("Training center verification", "Проверка кинологических центров")
    : tr("Clinic verification", "Проверка ветеринарных клиник");
  const empty = training ? tr("No center applications yet.", "Заявок от центров пока нет.")
    : tr("No clinic applications yet.", "Заявок от клиник пока нет.");
  return <>
    <div className="pa-card-heading">
      <h2><ShieldCheck size={20}/>{title}</h2>
      <small>{items.filter(item => item.status === "pending").length} {tr("awaiting review", "ожидают проверки")}</small>
    </div>
    <label className="mb-4 block max-w-xs text-xs font-semibold">
      {tr("Filter applications", "Фильтр заявок")}
      <select className="mt-2 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm"
        value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="all">{tr("All statuses", "Все статусы")}</option>
        {choices.map(status => <option key={status} value={status}>{label(status)}</option>)}
      </select>
    </label>
    {!visible.length ? <p className="pa-muted">{items.length
      ? tr("No applications match this status.", "Нет заявок с таким статусом.") : empty}</p>
      : <div className="pa-table-scroll">
        <table className="pa-table" aria-label={title}>
          <thead><tr>
            <th className="pa-th">{training ? tr("Training center", "Кинологический центр") : tr("Clinic", "Клиника")}</th>
            <th className="pa-th">{tr("Location", "Адрес")}</th>
            <th className="pa-th">{tr("Status", "Статус")}</th>
            <th className="pa-th">{tr("Action", "Действие")}</th>
          </tr></thead>
          <tbody>{visible.map(item => <tr key={item.id}>
            <td><strong>{item.name || "—"}</strong>
              <small>{[item.managerName, training ? item.managerEmail : item.email].filter(Boolean).join(" · ")}</small>
            </td>
            <td>{[item.city, item.region || item.governorate].filter(Boolean).join(", ") || "—"}</td>
            <td><span className={`pa-pill pa-${item.status}`}>{label(item.status)}</span></td>
            <td><button type="button" className="pa-outline-button" onClick={() => onReview(item)}>
              {tr("Review", "Проверить")}
            </button></td>
          </tr>)}</tbody>
        </table>
      </div>}
  </>;
}
