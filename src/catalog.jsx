import React from "react";
import {
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Switch,
  Checkbox,
} from "antd";
export const days = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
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
  copy: "Оставьте исходную группу и семестр пустыми для шаблона MVP. Проверьте форматы после копирования.",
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
  if (k === "Slots") return v ? v.split(",").length + " слотов" : "Нет";
  if (typeof v === "boolean") return v ? "Да" : "Нет";
  return v ?? "—";
}
export function Editor({ data, model, close, submit, week, busy }) {
  const { kind, row } = model,
    rows = data.Rows;
  const [form] = Form.useForm();
  const course = Form.useWatch("Number", form);
  const letter = (Form.useWatch("Letter", form) || "").trim().toLowerCase();
  const code = rows[Form.useWatch("Specialty", form)]?.Code;
  const mode = Form.useWatch("Format", form),
    plan = Form.useWatch("Plan", form);
  const p = rows[plan];
  const list = (k) =>
    Object.entries(rows).filter(([, x]) => !x.Archived && x.Kind === k);
  const options = {
    Category: ["Штатный", "Университет"],
    Mode: ["Одиночное", "Постоянный", "Динамический"],
    Format: formats,
    Role: ["office", "admin"],
  };
  function control(k) {
    if (k === "Letter") return <Input maxLength={1} placeholder="а" />;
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
      return (
        <Select
          showSearch={{ optionFilterProp: "label" }}
          allowClear
          options={items.map(([value]) => ({
            value,
            label: display(k, value, rows),
          }))}
        />
      );
    }
    if (options[k])
      return (
        <Select
          options={options[k].map((value) => ({
            value,
            label: display(k, value, rows),
          }))}
        />
      );
    if (k === "Day")
      return (
        <Select options={days.map((label, value) => ({ label, value }))} />
      );
    if (k === "Slot")
      return (
        <Select
          options={list("bells").map(([, x]) => ({
            label: x.Number + " · " + x.Name,
            value: x.Number,
          }))}
        />
      );
    if (["Number", "Size", "Hours", "Weekly", "Flow", "Practice"].includes(k))
      return <InputNumber min={kind === "groups" ? 1 : 0} precision={0} />;
    if (["Active", "PE"].includes(k)) return <Switch />;
    if (k === "Slots")
      return (
        <Checkbox.Group>
          {days.map((d, i) => (
            <div key={d}>
              {d}{" "}
              {[0, 1, 2, 3, 4].map((n) => (
                <Checkbox key={n} value={i + "-" + n}>
                  {n + 1}
                </Checkbox>
              ))}
            </div>
          ))}
        </Checkbox.Group>
      );
    if (k === "Password") return <Input.Password autoComplete="new-password" />;
    return (
      <Input
        disabled={k === "Login" && !!row.Login}
        type={["Week", "Start", "End"].includes(k) ? "date" : "text"}
      />
    );
  }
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
  return (
    <Modal
      open
      onCancel={close}
      title={
        titles[kind] || (kind === "copy" ? "Копирование плана" : "Занятие")
      }
      onOk={() => form.submit()}
      confirmLoading={busy}
      okText="Сохранить"
      cancelText="Отмена"
    >
      <p>{hints[kind]}</p>
      <Form
        layout="vertical"
        form={form}
        initialValues={initial}
        onFinish={finish}
      >
        {fields[kind].split(" ").map((token) => {
          const k = token.replace("?", "");
          if (kind === "groups" && k === "Name")
            return (
              <Form.Item key={k} label="Название группы">
                <Input
                  readOnly
                  value={course && code ? course + letter + "-" + code : ""}
                  placeholder="Выберите курс и специальность"
                />
              </Form.Item>
            );
          if (k === "Peer" && kind === "lesson" && mode !== "Поток")
            return null;
          return (
            <Form.Item
              key={k}
              name={k}
              label={
                kind === "specialties" && k === "Name"
                  ? "Наименование"
                  : kind === "groups" && k === "Number"
                    ? "Курс"
                    : kind === "groups" && k === "Size"
                      ? "Численность"
                      : labels[k]
              }
              valuePropName={["Active", "PE"].includes(k) ? "checked" : "value"}
              rules={[
                ...(k === "Letter"
                  ? [
                      {
                        pattern: /^[а-яёa-z]?$/i,
                        message: "Введите одну букву",
                      },
                    ]
                  : []),
                {
                  required:
                    (!token.endsWith("?") &&
                      !["Slots", "PE", "Active"].includes(k)) ||
                    k === "Peer",
                  message: "Заполните поле",
                },
              ]}
            >
              {control(k)}
            </Form.Item>
          );
        })}
        {kind === "availability" && (
          <Button
            onClick={() =>
              form.setFieldValue(
                "Slots",
                rows[form.getFieldValue("Teacher")]?.Slots?.split(",").filter(
                  Boolean,
                ) || [],
              )
            }
          >
            Взять пример из MVP
          </Button>
        )}
      </Form>
    </Modal>
  );
}
