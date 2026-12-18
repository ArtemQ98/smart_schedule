import React, { useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Copy,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Button, Checkbox, Confirm, Records } from "./controls";
import { fields, labels, display, formats } from "./catalog";

const names = {
  groups: { Number: "Курс", Size: "Численность" },
  specialties: { Name: "Наименование" },
  teachers: { Name: "Преподаватель" },
  rooms: { Name: "Аудитория" },
  bells: { Name: "Время", Number: "№ пары" },
};

function planColumns(data) {
  const totals = new Map();
  for (const lesson of Object.values(data.Done)) {
    for (const id of [lesson.Plan, lesson.Peer].filter(Boolean)) {
      const t = totals.get(id) || { hours: 0 };
      t.hours += 2;
      t[lesson.Format] = (t[lesson.Format] || 0) + 2;
      totals.set(id, t);
    }
  }
  const name = (key) => data.Rows[key]?.Name || "—";
  return [
    {
      key: "Group",
      title: "Группа",
      render: (x) => (
        <>
          <strong>{name(x.Group)}</strong>
          <small>{name(x.Term)}</small>
        </>
      ),
    },
    {
      key: "Subject",
      title: "Дисциплина",
      render: (x) => (
        <>
          {name(x.Subject)}
          <small>{name(x.Teacher)}</small>
        </>
      ),
    },
    {
      key: "Hours",
      title: "План на семестр",
      render: (x) => (
        <>
          {x.Hours} ч
          {(x.Flow > 0 || x.Practice > 0) && (
            <small>
              Поток {x.Flow} ч · Практика {x.Practice} ч
            </small>
          )}
          {x.Hours % 2 || x.Flow % 2 || x.Practice % 2 ? (
            <span className="warning">Неполная пара</span>
          ) : null}
        </>
      ),
    },
    {
      key: "balance",
      title: "Проведено / остаток",
      render: (x) => {
        const t = totals.get(x.ID) || { hours: 0 };
        return (
          <>
            {t.hours} / {x.Hours - t.hours} ч
            {formats.map((f, i) => {
              const n = [x.Hours - x.Flow - x.Practice, x.Flow, x.Practice][i];
              return (
                n > 0 && (
                  <small key={f}>
                    {f}: {n - (t[f] || 0)} ч
                  </small>
                )
              );
            })}
          </>
        );
      },
    },
    {
      key: "weeks",
      title: "Неделя / осталось",
      render: (x) => {
        const a = data.Stats?.[x.ID];
        return a ? (
          <>
            {a.Number} / {a.Remaining}
            {!a.Remaining && x.Hours > (totals.get(x.ID)?.hours || 0) && (
              <span className="warning">Остались часы</span>
            )}
            <small>
              {Object.entries(a.Targets)
                .filter(([, n]) => n)
                .map(([f, n]) => f + " × " + n)
                .join(", ") || "Нет пар"}
            </small>
          </>
        ) : (
          "—"
        );
      },
    },
  ];
}

export default function CatalogView({
  page,
  week,
  data,
  list,
  weekNav,
  open,
  send,
  query,
  search,
}) {
  const users = page === "user";
  const weekly = ["loads", "availability"].includes(page);
  const [allWeeks, setAllWeeks] = useState(false);
  const byWeek = weekly && !allWeeks;
  const keys = fields[page]
    .replaceAll("?", "")
    .split(" ")
    .filter((k) => k !== "Password");
  const needle = query.trim().toLowerCase();
  const items = (users ? data.Users || [] : list(page)).filter(
    (x) =>
      (!byWeek || x.Week === week) &&
      keys.some(
        (k) =>
          String(display(k, x[k], data.Rows))
            .toLowerCase()
            .includes(needle) ||
          (["Start", "End", "Week"].includes(k) && x[k]?.includes(needle)),
      ),
  );
  const cols =
    page === "plans"
      ? planColumns(data)
      : page === "subjects"
        ? [
            {
              key: "Name",
              title: "Дисциплина",
              render: (x) => (
                <>
                  {x.Name}
                  {x.PE && <small>Физкультура</small>}
                </>
              ),
            },
            { key: "Mode", title: "Режим потока", render: (x) => x.Mode },
            {
              key: "Teacher",
              title: "Преподаватель",
              render: (x) => display("Teacher", x.Teacher, data.Rows),
            },
            { key: "Hours", title: "Часы за семестр", render: (x) => x.Hours },
            { key: "Weekly", title: "Пар в неделю", render: (x) => x.Weekly },
          ]
        : keys.map((k) => ({
            key: k,
            title: names[page]?.[k] || labels[k],
            render: (x) => display(k, x[k], data.Rows),
          }));
  if (page === "teachers")
    cols.push({
      title: "Проведено, ч",
      key: "taught",
      render: (x) =>
        2 *
        Object.values(data.Done).filter((l) =>
          [l.Plan, l.Peer].some((k) => data.Rows[k]?.Teacher === x.ID),
        ).length,
    });
  cols.push({
    title: "Действия",
    key: "actions",
    render: (x) => (
      <div className="actions">
        {x.Archived && <small>В архиве</small>}
        <Button
          title="Изменить"
          disabled={users && x.Login === data.Login}
          onClick={() => open(page, x)}
        >
          <Pencil size={16} />
          <span>Изменить</span>
        </Button>
        {!users && (
          <>
            <Button
              title={x.Archived ? "Вернуть из архива" : "В архив"}
              onClick={() =>
                send({
                  Action: "save",
                  ID: x.ID,
                  Row: { ...x, Archived: !x.Archived },
                })
              }
            >
              {x.Archived ? (
                <ArchiveRestore size={17} />
              ) : (
                <Archive size={17} />
              )}
              <span>{x.Archived ? "Вернуть" : "В архив"}</span>
            </Button>
            <Confirm
              title="Удалить запись?"
              description={x.Name}
              onConfirm={() => send({ Action: "delete", ID: x.ID })}
            >
              <Button danger title="Удалить">
                <Trash2 size={16} />
                <span>Удалить</span>
              </Button>
            </Confirm>
          </>
        )}
      </div>
    ),
  });
  return (
    <>
      <div className="catalog-tools bar">
        {(page === "plans" || byWeek) && weekNav}
        <label className="search">
          <Search size={17} />
          <input
            type="search"
            aria-label="Поиск по таблице"
            placeholder="Поиск по таблице"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {weekly && (
          <Checkbox
            checked={allWeeks}
            onChange={(e) => setAllWeeks(e.target.checked)}
          >
            Все недели
          </Checkbox>
        )}
        <div className="bar main-actions">
          {page === "plans" && data.Role === "office" && (
            <Button icon={<Copy size={16} />} onClick={() => open("copy")}>
              Из шаблона или группы
            </Button>
          )}
          <Button
            type="primary"
            icon={<Plus size={18} />}
            onClick={() => open(page)}
          >
            Добавить
          </Button>
        </div>
      </div>
      <Records
        key={JSON.stringify([page, query, byWeek && week])}
        rowKey={users ? "Login" : "ID"}
        columns={cols}
        dataSource={items}
        empty={
          needle
            ? "По вашему запросу ничего не найдено. Измените или очистите строку поиска."
            : byWeek
              ? "На выбранную неделю записей нет. Выберите другую неделю или нажмите «Добавить»."
              : "Записей пока нет. Нажмите «Добавить», чтобы создать первую."
        }
        rowClassName={(x) => (x.Archived ? "archived" : "")}
      />
    </>
  );
}
