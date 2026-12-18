import React from "react";
import {
  CalendarDays,
  BookOpenCheck,
  NotebookTabs,
  Layers,
  ClipboardList,
  CalendarClock,
  ContactRound,
  BookMarked,
  ListChecks,
  Users,
  DoorOpen,
  GraduationCap,
  CalendarRange,
  CalendarFold,
  CalendarOff,
  Bell,
  UserCog,
  CircleHelp,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { sections } from "./catalog";
import logo from "./logo.png";

const icons = {
  schedule: CalendarDays,
  journal: BookOpenCheck,
  plans: NotebookTabs,
  pairs: Layers,
  loads: ClipboardList,
  availability: CalendarClock,
  teachers: ContactRound,
  subjects: BookMarked,
  requirements: ListChecks,
  groups: Users,
  rooms: DoorOpen,
  specialties: GraduationCap,
  years: CalendarRange,
  terms: CalendarFold,
  calendar: CalendarOff,
  bells: Bell,
  user: UserCog,
  training: CircleHelp,
};

export function Brand() {
  return (
    <div className="brand">
      <img src={logo} alt="" />
      <div>
        Учебная часть<small>Колледж им. С. И. Мосина</small>
      </div>
    </div>
  );
}

export default function Navigation({
  menu,
  toggleMenu,
  office,
  login,
  page,
  choose,
  logout,
}) {
  return (
    <>
      <div className="mobile-header">
        <Brand />
        <button
          className="menubtn"
          onClick={() => toggleMenu(!menu)}
          aria-expanded={menu}
          aria-controls="navigation"
          aria-label={menu ? "Закрыть меню" : "Меню"}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </div>
      <aside id="navigation" className={menu ? "shown" : ""}>
        <Brand />
        {Object.entries(sections).map(([name, items]) => (
          <nav key={name} aria-label={name}>
            {name !== "Помощь" && <small>{name}</small>}
            {Object.entries(items).map(([k, v]) => {
              if (k === "user" && office) return null;
              const Icon = icons[k];
              return (
                <button
                  key={k}
                  aria-current={page === k ? "page" : undefined}
                  onClick={() => choose(k)}
                >
                  <Icon size={18} />
                  {v}
                </button>
              );
            })}
          </nav>
        ))}
        <div className="account">
          <span className="avatar" aria-hidden="true">
            {login.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <strong>{login}</strong>
            <small>{office ? "Учебная часть" : "Администратор"}</small>
          </div>
          <button title="Выйти" aria-label="Выйти" onClick={logout}>
            <LogOut size={18} />
          </button>
        </div>
      </aside>
    </>
  );
}
