import { MaintenancePlanWithDueDate } from "../../types";
import { DISCIPLINE_COLORS } from "../../domain/labels";
import { isSameDay, toDateKey } from "../../lib/calendar";
import { EmptyState } from "../../components/EmptyState";

interface CalendarListViewProps {
  days: Date[];
  today: Date;
  eventsByDay: Map<string, MaintenancePlanWithDueDate[]>;
  onEventClick: (plan: MaintenancePlanWithDueDate, anchorRect: DOMRect) => void;
}

// Vista compartilhada por Semana e Dia — para os planos, só a data importa
// (não têm horário), então uma lista por dia é mais legível que reproduzir a
// grade de horas do iCloud.
export function CalendarListView({ days, today, eventsByDay, onEventClick }: CalendarListViewProps) {
  return (
    <div className="space-y-3">
      {days.map((day) => {
        const events = eventsByDay.get(toDateKey(day)) ?? [];
        return (
          <div key={toDateKey(day)} className="overflow-hidden rounded-lg border border-border">
            <div
              className={`border-b border-border px-3 py-2 text-sm font-medium ${
                isSameDay(day, today) ? "bg-primary text-primary-foreground" : "bg-muted/50 text-foreground"
              }`}
            >
              {day.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}
            </div>

            {events.length === 0 ? (
              <p className="px-3 py-3 text-sm text-muted-foreground">Nenhuma preventiva.</p>
            ) : (
              <ul className="divide-y divide-border">
                {events.map((plan) => {
                  const colors = DISCIPLINE_COLORS[plan.discipline];
                  return (
                    <li key={plan.id}>
                      <button
                        type="button"
                        onClick={(e) => onEventClick(plan, e.currentTarget.getBoundingClientRect())}
                        className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent ${
                          plan.isOverdue ? "bg-destructive/10" : ""
                        }`}
                      >
                        <span className={`h-2 w-2 shrink-0 rounded-full ${colors.dot}`} aria-hidden="true" />
                        <span className="flex-1 truncate text-foreground">{plan.title}</span>
                        <span className="shrink-0 truncate text-xs text-muted-foreground">{plan.asset.name}</span>
                        {plan.isOverdue && (
                          <span className="shrink-0 text-xs font-medium text-destructive">⚠ Vencido</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}

      {days.length === 0 && <EmptyState title="Nenhum dia no período selecionado" />}
    </div>
  );
}
