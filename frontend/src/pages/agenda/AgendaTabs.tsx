import { NavLink } from "react-router-dom";

const TABS = [
  { to: "/agenda", label: "Preventivas", end: true },
  { to: "/agenda/programacao", label: "Programação (OS)", end: false },
];

export function AgendaTabs() {
  return (
    <div className="flex gap-1 border-b border-border">
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            `border-b-2 px-3 py-2 text-sm font-medium ${
              isActive ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            }`
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </div>
  );
}
