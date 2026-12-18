import React, { useState } from "react";
import { Dialog, Select, Checkbox } from "./controls";
export const days = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const friday = 4;
const fridayEnd = "14:00";

function fitsDay(bell, day) {
  if (day !== friday) return true;
  const end = bell.Name.match(/^\d{2}:\d{2}[-–](\d{2}:\d{2})$/)?.[1];
  return !!end && end <= fridayEnd;
}
export const formats = ["Одиночное", "Поток", "Практика"];
export const sections = {
  Планирование: {
    schedule: "Расписание",
    journal: "Журнал занятий",
    plans: "Учебные планы",
    pairs: "Постоянные потоки",
    loads: "Нагрузка недели",
    availability: "Доступность",
  },
  Справочники: {
    teachers: "Преподаватели",
    subjects: "Дисциплины",
    requirements: "Требования к кабинетам",
    groups: "Группы",
    rooms: "Аудитории",
  },
  Колледж: {
    specialties: "Специальности",
    years: "Учебные годы",
    terms: "Семестры",
    calendar: "Неучебные периоды",
    bells: "Звонки",
    user: "Пользователи",
  },
  Помощь: { training: "Обучение" },
};
export const titles = Object.assign({}, ...Object.values(sections));
export const fields = {
  specialties: "Code Name",
  groups: "Name Number Letter? Specialty Size",
  years: "Name Start End",
  terms: "Name Year Start End",
  calendar: "Name Start End Group?",
  bells: "Name Number",
  rooms: "Name Type Size",
  teachers: "Name Category",
  subjects: "Name Mode PE Teacher? Hours? Weekly?",
  plans: "Group Term Subject Teacher Hours Flow Practice",
  pairs: "Plan Peer",
  availability: "Teacher Week Slots",
  loads: "Plan Format Week Weekly",
  requirements: "Subject Format Type? Room?",
  user: "Login Role Active Password?",
  copy: "Source? From? Group Term",
  lesson: "Plan Format Peer? Day Slot Room",
};
const refs = {
  Specialty: "specialties",
  Year: "years",
  Group: "groups",
  Term: "terms",
  Teacher: "teachers",
  Subject: "subjects",
  Room: "rooms",
  Plan: "plans",
  Peer: "plans",
  Source: "groups",
  From: "terms",
};
export const labels = {
  Code: "Код",
  Letter: "Буква",
  Name: "Название",
  Specialty: "Специальность",
  Number: "Номер",
  Size: "Вместимость",
  Type: "Тип аудитории",
  Start: "Начало",
  End: "Окончание",
  Year: "Учебный год",
  Group: "Группа",
  Term: "Семестр",
  Teacher: "Преподаватель",
  Subject: "Предмет",
  Room: "Кабинет",
  Plan: "Строка плана",
  Peer: "Вторая группа (план)",
  Mode: "Режим потока",
  PE: "Физкультура",
  Category: "Категория",
  Hours: "Часы за семестр",
  Flow: "Поточные часы",
  Practice: "Практические часы",
  Week: "Понедельник",
  Weekly: "Пар в неделю",
  Format: "Формат",
  Slots: "Доступные пары",
  Login: "Логин",
  Role: "Роль",
  Active: "Доступ",
  Password: "Новый пароль",
  Source: "Исходная группа",
  From: "Исходный семестр",
  Day: "День",
  Slot: "Пара",
};
const hints = {
  groups:
    "Название составляется автоматически. Если у группы нет буквы, оставьте поле пустым.",
  specialties:
    "Код можно ввести как 090207 или 09.02.07. Наименование появится в расписании, CSV и на печати.",
  bells: "Введите интервал в формате 08:30–10:10.",
  calendar: "Оставьте группу пустой, чтобы закрыть даты для всего колледжа.",
  subjects:
    "Преподаватель и часы используются в шаблоне. Постоянные пары групп задаются в разделе «Постоянные потоки» после создания планов.",
  plans:
    "Для одиночной дисциплины оставьте оба поля форматов нулевыми. Для потоков их сумма должна совпасть с часами за семестр.",
  copy: "Оставьте исходную группу и семестр пустыми для стандартного шаблона. Проверьте форматы после копирования.",
  availability:
    "Для преподавателей университета отметьте доступное время на эту неделю.",
  requirements:
    "Заполните тип или конкретный кабинет. Несколько строк задают альтернативы.",
  loads:
    "Ручная нагрузка заменяет расчёт на одну неделю. Для возврата к расчёту удалите запись.",
  pairs:
    "Выберите две строки одного семестра по одной дисциплине с одинаковым количеством поточных часов.",
};
export function display(k, v, rows) {
  if (k === "Specialty" && rows[v])
    return [rows[v].Code, rows[v].Name].filter(Boolean).join(" · ");
  if (refs[k] === "plans" && rows[v]) {
    const p = rows[v];
    return [p.Group, p.Term, p.Subject, p.Teacher]
      .map((id) => rows[id]?.Name)
      .filter(Boolean)
      .join(" · ");
  }
  if (refs[k]) return rows[v]?.Name || "—";
  if (k === "Role") return v === "admin" ? "Администратор" : "Учебная часть";
  if (k === "Slots") {
    const slots = (v || "").split(",");
    return (
      days
        .map((d, i) => {
          const numbers = slots
            .filter((x) => x.startsWith(i + "-"))
            .map((x) => Number(x.split("-")[1]) + 1)
            .sort();
          return numbers.length ? d + " " + numbers.join(", ") : null;
        })
        .filter(Boolean)
        .join(" · ") || "Нет"
    );
  }
  if (["Start", "End", "Week"].includes(k) && v)
    return v.split("-").reverse().join(".");
  if (typeof v === "boolean") return v ? "Да" : "Нет";
  return v ?? "—";
}
export function Editor({ data, model, close, submit, week, busy, error }) {
  const { kind, row } = model,
    rows = data.Rows;
  const initial = {
    Flow: 0,
    Practice: 0,
    Active: true,
    Week: week,
    Role: "office",
    Mode: "Одиночное",
    Category: "Штатный",
    ...row,
    Slots: row.Slots?.split(",").filter(Boolean) || [],
  };
  const [values, set] = useState(initial);
  const [queries, update] = useState({});
  const course = values.Number,
    letter = (values.Letter || "").trim().toLowerCase(),
    code = rows[values.Specialty]?.Code;
  const mode = values.Format,
    plan = values.Plan;
  const bellList = Object.values(rows).filter(
    (x) => x.Kind === "bells" && !x.Archived,
  );
  const hasSlot = (day, slot) =>
    bellList.some((bell) => bell.Number === slot && fitsDay(bell, day));
  const change = (k, value) =>
    set((prev) => ({
      ...prev,
      [k]: value,
      ...(k === "Plan" ? { Peer: "" } : {}),
      ...(kind === "lesson" && k === "Day" && !hasSlot(value, prev.Slot)
        ? { Slot: "" }
        : {}),
    }));
  const p = rows[plan];
  const list = (k) =>
    Object.entries(rows).filter(([, x]) => !x.Archived && x.Kind === k);
  const options = {
    Category: ["Штатный", "Университет"],
    Mode: ["Одиночное", "Постоянный", "Динамический"],
    Format: formats,
    Role: ["office", "admin"],
  };
  function control(k, required) {
    const value =
      k === "Slot" && !hasSlot(values.Day, values.Slot) ? "" : values[k];
    const props = {
      id: k,
      value: value ?? "",
      required,
      onChange: (e) => change(k, e.target.value),
    };
    const choose = (options) => (
      <Select
        id={k}
        required={required}
        value={value}
        onChange={(v) => change(k, v ?? "")}
        options={options}
        placeholder={required ? "Выберите из списка" : "Не выбрано"}
      />
    );
    if (k === "Letter")
      return (
        <input
          {...props}
          pattern="[а-яА-ЯёЁa-zA-Z]"
          maxLength={1}
          placeholder="а"
        />
      );
    if (refs[k]) {
      let items = list(refs[k]);
      if (k === "Plan" && kind === "pairs")
        items = items.filter(
          ([, x]) => x.Flow > 0 && rows[x.Subject]?.Mode === "Постоянный",
        );
      if (k === "Peer" && p)
        items = items.filter(
          ([i, x]) =>
            x.Subject === p.Subject &&
            x.Group !== p.Group &&
            x.Flow > 0 &&
            (x.Teacher === p.Teacher || rows[p.Subject]?.PE) &&
            (kind !== "pairs" || x.Term === p.Term) &&
            (kind !== "lesson" ||
              rows[p.Subject]?.Mode !== "Постоянный" ||
              list("pairs").some(
                ([, pair]) =>
                  [pair.Plan, pair.Peer].includes(plan) &&
                  [pair.Plan, pair.Peer].includes(i),
              )),
        );
      const all = items
        .map(([value]) => ({ value, label: display(k, value, rows) }))
        .sort((a, b) => a.label.localeCompare(b.label, "ru"));
      const q = all.length > 12 ? queries[k] || "" : "";
      const filtered = all.filter((x) =>
        x.label.toLowerCase().includes(q.trim().toLowerCase()),
      );
      return (
        <>
          <div className="reference-field">
            {all.length > 12 && (
              <input
                type="search"
                aria-label={"Поиск: " + labels[k]}
                placeholder="Поиск"
                value={q}
                onChange={(e) => update({ ...queries, [k]: e.target.value })}
              />
            )}
            {choose(
              value && !filtered.some((x) => x.value === value)
                ? [...all.filter((x) => x.value === value), ...filtered]
                : filtered,
            )}
          </div>
          {q && all.length > 12 && <small>Найдено: {filtered.length}</small>}
          {value && refs[k] === "plans" && (
            <small>{display(k, value, rows)}</small>
          )}
        </>
      );
    }
    if (options[k])
      return choose(
        options[k].map((value) => ({ value, label: display(k, value, rows) })),
      );
    if (k === "Day")
      return choose(days.map((label, value) => ({ label, value })));
    if (k === "Slot")
      return choose(
        bellList
          .filter((bell) => fitsDay(bell, values.Day))
          .map((x) => ({
            label: x.Number + " · " + x.Name,
            value: x.Number,
          }))
          .sort((a, b) => a.value - b.value),
      );
    if (["Number", "Size", "Hours", "Weekly", "Flow", "Practice"].includes(k))
      return (
        <input
          {...props}
          type="number"
          min={kind === "groups" ? 1 : 0}
          onChange={(e) =>
            change(
              k,
              e.target.value === "" ? undefined : Number(e.target.value),
            )
          }
        />
      );
    if (["Active", "PE"].includes(k))
      return (
        <Checkbox
          id={k}
          checked={!!value}
          onChange={(e) => change(k, e.target.checked)}
        >
          {labels[k]}
        </Checkbox>
      );
    if (k === "Slots")
      return days.map((d, i) => (
        <div className="slots" key={d}>
          <b>{d}</b>
          {[1, 2, 3, 4, 5].map((n) => {
            const key = i + "-" + (n - 1);
            return (
              <Checkbox
                key={n}
                checked={value.includes(key)}
                onChange={(e) =>
                  change(
                    k,
                    e.target.checked
                      ? [...value, key]
                      : value.filter((x) => x !== key),
                  )
                }
              >
                {n}
              </Checkbox>
            );
          })}
        </div>
      ));
    if (k === "Password")
      return (
        <input
          {...props}
          type="password"
          autoComplete="new-password"
          minLength={10}
          placeholder={
            row.Login
              ? "Оставьте пустым, чтобы сохранить пароль"
              : "Минимум 10 символов"
          }
          required={!row.Login}
        />
      );
    return (
      <input
        {...props}
        disabled={k === "Login" && !!row.Login}
        type={["Week", "Start", "End"].includes(k) ? "date" : "text"}
      />
    );
  }
  function finish(v) {
    if (v.Slots) v.Slots = v.Slots.join(",");
    if (kind === "lesson" && v.Format !== "Поток") v.Peer = "";
    if (kind === "user") return submit({ Action: "user", ...v });
    if (kind === "copy")
      return submit({ Action: "copy", ID: v.Source, Kind: v.From, Row: v });
    if (kind === "lesson")
      return submit({ Action: "lesson", Lesson: { ...v, ID: row.ID } });
    v.Name =
      v.Name?.trim() ||
      Object.keys(v)
        .filter((k) => refs[k] || ["Format", "Week"].includes(k))
        .map((k) => display(k, v[k], rows))
        .join(" · ");
    submit({ Action: "save", ID: row.ID, Row: { ...row, ...v, Kind: kind } });
  }
  const tokens = fields[kind].split(" ");
  const editing = !!(row.ID || row.Login);
  return (
    <Dialog
      title={
        kind === "copy"
          ? "Копирование плана"
          : kind === "lesson"
            ? editing
              ? "Изменить пару"
              : "Добавить пару"
            : titles[kind] + (editing ? " · Изменение" : " · Новая запись")
      }
      close={close}
    >
      {hints[kind] && <p>{hints[kind]}</p>}
      {kind === "lesson" && values.Day === friday && (
        <p>В пятницу занятия заканчиваются не позднее {fridayEnd}.</p>
      )}
      <form
        className="editor"
        onSubmit={(e) => {
          e.preventDefault();
          const record = {};
          for (const token of tokens) {
            const k = token.replace("?", "");
            record[k] = values[k];
          }
          finish(record);
        }}
      >
        {tokens.map((token) => {
          const k = token.replace("?", "");
          if (k === "Peer" && kind === "lesson" && mode !== "Поток")
            return null;
          const title =
            kind === "groups"
              ? {
                  Number: "Курс",
                  Size: "Численность",
                  Name: "Название группы",
                }[k] || labels[k]
              : kind === "specialties" && k === "Name"
                ? "Наименование"
                : labels[k];
          const required = !token.endsWith("?") || k === "Peer";
          return (
            <div
              key={k}
              className={
                [
                  "Number",
                  "Size",
                  "Hours",
                  "Weekly",
                  "Flow",
                  "Practice",
                  "Letter",
                  "Day",
                  "Slot",
                  "Start",
                  "End",
                ].includes(k)
                  ? "field short"
                  : "field"
              }
            >
              {!["PE", "Active"].includes(k) && (
                <label htmlFor={k}>
                  {title}
                  {!required && !(k === "Password" && !row.Login) && (
                    <small> (необязательно)</small>
                  )}
                </label>
              )}
              {kind === "groups" && k === "Name" ? (
                <input
                  id={k}
                  readOnly
                  placeholder="Выберите курс и специальность"
                  value={course && code ? course + letter + "-" + code : ""}
                />
              ) : (
                control(k, required)
              )}
            </div>
          );
        })}
        {kind === "availability" && (
          <button
            type="button"
            onClick={() =>
              change(
                "Slots",
                rows[values.Teacher]?.Slots?.split(",").filter(Boolean) || [],
              )
            }
          >
            Заполнить по образцу
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" onClick={close}>
            Отмена
          </button>
          <button type="submit" className="primary" disabled={busy}>
            Сохранить
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
