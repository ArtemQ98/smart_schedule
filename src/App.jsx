import DaySheet, { makeSheet, csvRows } from "./DaySheet";
import Training from "./Training";
import React, { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Confirm, Select, Dialog, Records } from "./controls";
import logo from "./college.png";
import { Printer, Menu, Maximize2, Minimize2, Eye, EyeOff } from "lucide-react";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Plus,
  RefreshCw,
} from "lucide-react";
import {
  Editor,
  sections,
  titles,
  fields,
  labels,
  display,
  days,
  formats,
} from "./catalog";
function shift(date, n) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function monday(v) {
  return shift(v, -((new Date(v).getUTCDay() + 6) % 7));
}
const initial = monday(new Date().toLocaleDateString("sv-SE"));
const fmt = (d) => new Date(d).toLocaleString("ru-RU");
const moscowClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Moscow",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function lessonEndOn(date, bell) {
  const end = bell?.Name.match(/^\d{2}:\d{2}[-–](\d{2}:\d{2})$/)?.[1];
  return end && date + " " + end;
}
const college = "Технический колледж имени С. И. Мосина";
export default function App() {
  const mainRef = useRef(null);
  const [menu, toggleMenu] = useState(false),
    [error, fail] = useState(""),
    [notice, notify] = useState(""),
    [reveal, toggle] = useState(false);
  const [dayReview, reviewDay] = useState(null);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [generation, configure] = useState(false),
    [lesson, inspect] = useState(null),
    [filters, expand] = useState(false);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(""), 3200);
      return () => clearTimeout(timer);
    }
  }, [notice]);

  const [course, setCourse] = useState(),
    [specialty, setSpecialty] = useState(),
    [compact, setCompact] = useState(false),
    [wide, setWide] = useState(false);
  useEffect(() => {
    const esc = (e) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        setWide(false);
        toggleMenu(false);
      }
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const [sheetDay, setSheetDay] = useState(null);
  const [data, set] = useState(),
    [page, go] = useState("schedule"),
    [week, setWeek] = useState(initial),
    [model, edit] = useState(),
    [query, search] = useState(""),
    [busy, wait] = useState(false),
    [groups, pick] = useState([]),
    [sat, saturday] = useState(false),
    [version, view] = useState(-1),
    [filter, show] = useState(""),
    context = error ? (
      <div className="notice" role="alert">
        {error}
        <button onClick={() => fail("")}>Закрыть</button>
      </div>
    ) : notice ? (
      <div className="notice" role="status">
        {notice}
      </div>
    ) : null;
  useEffect(() => {
    if (page !== "journal") return;
    setCurrentTime(Date.now());
    const timer = setInterval(() => setCurrentTime(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [page]);
  async function send(a = {}, w = week) {
    if (a.Action === "login" && a.Login === "demo") w = "2026-12-14";
    fail("");
    notify("");
    wait(true);
    try {
      const res = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          Week: w,
          Rev: data?.Rev,
          Saturday: sat,
          Action: "read",
          ...a,
        }),
      });
      if (res.status === 401) {
        setWide(false);
        set(null);
        if (!a.Action) return;
      }
      if (!res.ok) throw Error(await res.text());
      const next = await res.json();
      set(next);
      configure(false);
      reviewDay(null);
      inspect(null);
      edit(null);
      if (w !== week) setSheetDay(null);
      setWeek(w);
      saturday(next?.Weeks[w]?.Saturday || false);
      if (a.Action !== "confirm") view(-1);
      if (!next) {
        setWide(false);
        go("schedule");
        pick([]);
        show("");
      } else if (a.Action && a.Action !== "login")
        notify(
          a.Action === "confirm_day"
            ? "Пары за день подтверждены"
            : "Сохранено",
        );
    } catch (e) {
      fail(e.message);
      if (!data) set(null);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    send();
  }, []);
  if (data === undefined) return <div className="login">Загрузка…</div>;
  if (!data)
    return (
      <div className="login">
        <section>
          <div className="identity">
            <img src={logo} alt="ТулГУ" />
            <div>
              <strong>{college}</strong>
              <span>Тульский государственный университет</span>
            </div>
          </div>
          <h1>Вход в учебную часть</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send({
                Action: "login",
                ...Object.fromEntries(new FormData(e.currentTarget)),
              });
            }}
          >
            <label htmlFor="Login">Логин</label>
            <input
              id="Login"
              name="Login"
              autoComplete="username"
              required
              autoFocus
            />
            <label htmlFor="Password">Пароль</label>
            <div className="password">
              <input
                id="Password"
                name="Password"
                type={reveal ? "text" : "password"}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                aria-label={reveal ? "Скрыть пароль" : "Показать пароль"}
                onClick={() => toggle(!reveal)}
              >
                {reveal ? <EyeOff /> : <Eye />}
              </button>
            </div>
            <button className="primary" type="submit" disabled={busy}>
              {busy ? "Вход…" : "Войти"}
            </button>
          </form>
          {context}
        </section>
      </div>
    );
  const rows = data.Rows,
    office = data.Role === "office",
    w = data.Weeks[week] || {},
    hist = w.History || [],
    draft = w.Draft !== null && w.Draft !== undefined;
  const list = (k) =>
    Object.entries(rows)
      .filter(([, x]) => x.Kind === k)
      .map(([ID, x]) => ({ ...x, ID }))
      .sort((a, b) => a.Name.localeCompare(b.Name, "ru"));
  const active = (k) => list(k).filter((x) => !x.Archived);
  const opts = (k) => active(k).map((x) => ({ value: x.ID, label: x.Name }));
  const open = (kind, row = {}) => {
    inspect(null);
    fail("");
    edit({ kind, row });
  };
  const choose = (k) => {
    setWide(false);
    go(k);
    toggleMenu(false);
    fail("");
    mainRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    search("");
    view(-1);
  };
  const name = (k) => rows[k]?.Name || "—";
  const weekNav = (
    <div className="bar weeknav">
      <strong>Неделя</strong>
      <Button
        title="Предыдущая неделя"
        icon={<ChevronLeft size={16} />}
        onClick={() => send({}, shift(week, -7))}
      />
      <input
        aria-label="Неделя"
        type="date"
        value={week}
        onChange={(e) => e.target.value && send({}, monday(e.target.value))}
      />
      <Button
        title="Следующая неделя"
        icon={<ChevronRight size={16} />}
        onClick={() => send({}, shift(week, 7))}
      />
      <span>по {shift(week, 5).split("-").reverse().join(".")}</span>
    </div>
  );
  function catalog() {
    const users = page === "user";
    const keys = fields[page]
      .replaceAll("?", "")
      .split(" ")
      .filter((k) => k !== "Password");
    const items = (users ? data.Users || [] : list(page)).filter((x) =>
      keys.some((k) =>
        String(display(k, x[k], rows))
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    );
    const cols = keys.map((k) => ({
      title:
        page === "specialties" && k === "Name"
          ? "Наименование"
          : page === "groups" && k === "Number"
            ? "Курс"
            : page === "groups" && k === "Size"
              ? "Численность"
              : labels[k],
      key: k,
      render: (_, x) => <span>{display(k, x[k], rows)}</span>,
    }));
    if (page === "teachers")
      cols.push({
        title: "Проведено, ч",
        key: "taught",
        render: (_, x) =>
          2 *
          Object.values(data.Done).filter((l) =>
            [l.Plan, l.Peer].some((k) => rows[k]?.Teacher === x.ID),
          ).length,
      });
    if (page === "plans")
      cols.push(
        {
          title: "Факт / остаток",
          key: "balance",
          render: (_, x) => {
            const done = Object.values(data.Done).filter((l) =>
              [l.Plan, l.Peer].includes(x.ID),
            );
            return (
              <div>
                {done.length * 2} / {x.Hours - done.length * 2} ч
                {formats.map((f, i) => {
                  const n = [x.Hours - x.Flow - x.Practice, x.Flow, x.Practice][
                    i
                  ];
                  return n > 0 ? (
                    <small key={f}>
                      {f}: {n - 2 * done.filter((l) => l.Format === f).length} ч
                    </small>
                  ) : null;
                })}
                {x.Hours % 2 || x.Flow % 2 || x.Practice % 2 ? (
                  <span className="warning">Неполная пара</span>
                ) : null}
              </div>
            );
          },
        },
        {
          title: "Текущая / осталось недель",
          key: "weeks",
          render: (_, x) => {
            const a = data.Stats?.[x.ID];
            return a ? (
              <>
                {a.Number} / {a.Remaining}
                {!a.Remaining &&
                  x.Hours >
                    2 *
                      Object.values(data.Done).filter((l) =>
                        [l.Plan, l.Peer].includes(x.ID),
                      ).length && (
                    <span className="warning">Остались часы</span>
                  )}
                <small>
                  {Object.entries(a.Targets)
                    .filter(([, n]) => n)
                    .map(([f, n]) => f + " × " + n)
                    .join(", ") || "Нет пар"}
                </small>
              </>
            ) : null;
          },
        },
      );
    cols.push({
      title: "Действия",
      key: "actions",
      render: (_, x) => (
        <div className="actions">
          <Button
            size="small"
            disabled={users && x.Login === data.Login}
            onClick={() => open(page, x)}
          >
            Изменить
          </Button>
          {!users && (
            <>
              <Button
                size="small"
                onClick={() =>
                  send({
                    Action: "save",
                    ID: x.ID,
                    Row: { ...x, Archived: !x.Archived },
                  })
                }
              >
                {x.Archived ? "Вернуть" : "В архив"}
              </Button>
              <Confirm
                title="Удалить запись?"
                onConfirm={() => send({ Action: "delete", ID: x.ID })}
              >
                <Button danger size="small">
                  Удалить
                </Button>
              </Confirm>
            </>
          )}
        </div>
      ),
    });
    return (
      <>
        {["plans", "loads", "availability"].includes(page) && weekNav}
        <div className="bar">
          <input
            type="search"
            aria-label="Поиск по таблице"
            placeholder="Поиск по таблице"
            value={query}
            onChange={(e) => search(e.target.value)}
            style={{ maxWidth: 290 }}
          />
          <Button
            type="primary"
            icon={<Plus size={16} />}
            onClick={() => open(page)}
          >
            Добавить
          </Button>
          {page === "plans" && office && (
            <Button onClick={() => open("copy")}>Из шаблона или группы</Button>
          )}
        </div>
        <Records
          key={page + query}
          rowKey={users ? "Login" : "ID"}
          columns={cols}
          dataSource={items}
          rowClassName={(x) => (x.Archived ? "archived" : "")}
        />
      </>
    );
  }
  function schedule() {
    const journal = page === "journal",
      selected = journal ? hist.length - 1 : version;
    const working = !journal && selected === -1;
    const lessons =
      (working ? (w.Draft ?? hist.at(-1)?.Lessons) : hist[selected]?.Lessons) ||
      [];
    const plans = (l) => [l.Plan, l.Peer].filter(Boolean).map((k) => rows[k]);
    const teachers = (l) => [...new Set(plans(l).map((x) => x.Teacher))];
    const groupNames = (l) =>
      plans(l)
        .map((x) => name(x.Group))
        .join(" + ");
    const matches = (g) =>
      (!course || rows[g]?.Number === course) &&
      (!specialty || rows[g]?.Specialty === specialty) &&
      (rows[filter]?.Kind !== "groups" || filter === g);
    const visible = lessons
      .filter((l) => plans(l).some((p) => matches(p.Group)))
      .filter(
        (l) =>
          !filter ||
          l.Room === filter ||
          plans(l).some((p) => [p.Teacher, p.Group].includes(filter)),
      )
      .sort((a, b) => a.Day - b.Day || a.Slot - b.Slot);
    const dayIndex = sheetDay ?? visible[0]?.Day ?? 0;
    const daily = dayIndex !== -1;
    const today = visible.filter((l) => l.Day === dayIndex);
    const dayGroups = active("groups").filter(
      (g) =>
        matches(g.ID) &&
        (today.some((l) => plans(l).some((p) => p.Group === g.ID)) ||
          ((!filter || filter === g.ID) &&
            active("calendar").some(
              (c) =>
                c.Group === g.ID &&
                c.Start <= shift(week, dayIndex) &&
                c.End >= shift(week, dayIndex),
            ))),
    );
    const bells = active("bells").sort((a, b) => a.Number - b.Number);
    const confirmed = (l) => !!data.Done[l.ID];
    const journalDate = daily ? shift(week, dayIndex) : null;
    const draftLessons = new Map((w.Draft ?? []).map((l) => [l.ID, l]));
    const eligible =
      journal && office && daily
        ? lessons
            .filter((l) => {
              if (l.Day !== dayIndex || confirmed(l)) return false;
              const revised = draftLessons.get(l.ID);
              if (
                draft &&
                !Object.keys(l).every((key) => l[key] === revised?.[key])
              )
                return false;
              const end = lessonEndOn(
                journalDate,
                bells.find((b) => b.Number === l.Slot),
              );
              return end && end <= moscowClock.format(currentTime);
            })
            .sort(
              (a, b) =>
                a.Slot - b.Slot ||
                groupNames(a).localeCompare(groupNames(b), "ru"),
            )
        : [];
    const selectedForDay = eligible.filter((l) =>
      dayReview?.ids.includes(l.ID),
    );
    const singleDays = active("groups").flatMap((g) =>
      days.flatMap((d, i) =>
        lessons.filter(
          (l) => l.Day === i && plans(l).some((p) => p.Group === g.ID),
        ).length === 1
          ? [g.Name + " " + d]
          : [],
      ),
    );
    const buildDay = (i) =>
      makeSheet({
        date: shift(week, i),
        rows,
        lessons: visible.filter((l) => l.Day === i),
        filter,
        plans,
        teachers,
        name,
        matches,
        status:
          working && draft
            ? "Черновик"
            : !working && selected < hist.length - 1
              ? "Архив"
              : "",
      });
    const sheet = daily ? buildDay(dayIndex) : null;
    function csv(weekly = false) {
      const lines = weekly
        ? days
            .map((_, i) => buildDay(i))
            .filter((x) => x.blocks.length)
            .flatMap(csvRows)
        : csvRows(sheet);
      if (!lines.length) return notify("Нет занятий для выгрузки");
      const url = URL.createObjectURL(
        new Blob(
          [
            "\ufeff" +
              lines
                .map((r) =>
                  r
                    .map(
                      (v) =>
                        '"' +
                        String(v)
                          .replace(/^[=+@-]/, "'$&")
                          .replaceAll('"', '""') +
                        '"',
                    )
                    .join(";"),
                )
                .join("\r\n"),
          ],
          { type: "text/csv;charset=utf-8" },
        ),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download =
        (weekly ? "Неделя-" + week : "Расписание-" + shift(week, dayIndex)) +
        ".csv";
      a.click();
      URL.revokeObjectURL(url);
    }
    const card = (l) => (
      <article
        key={l.ID}
        className={confirmed(l) ? "done" : l.Peer ? "stream" : ""}
      >
        <strong>{name(rows[l.Plan].Subject)}</strong>
        <small>
          {groupNames(l)} · {l.Format}
        </small>
        <small>{teachers(l).map(name).join(", ")}</small>
        <b>{name(l.Room)}</b>
        {confirmed(l) ? (
          <span className="done-text">Проведено</span>
        ) : office && journal ? (
          <Confirm
            title="Засчитать по два часа участникам?"
            onConfirm={() => send({ Action: "confirm", ID: l.ID })}
          >
            <Button size="small">Подтвердить</Button>
          </Confirm>
        ) : office && working ? (
          <div className="actions">
            <Button size="small" onClick={() => open("lesson", l)}>
              Изменить
            </Button>
            <Confirm
              title="Убрать из черновика?"
              onConfirm={() => send({ Action: "remove", Lesson: l })}
            >
              <Button danger size="small">
                Удалить
              </Button>
            </Confirm>
          </div>
        ) : null}
      </article>
    );
    return (
      <>
        <div className="toolbar">
          {weekNav}
          {!journal && (
            <Select
              label="Версия расписания"
              value={version}
              onChange={view}
              options={[
                {
                  value: -1,
                  label: draft
                    ? "Черновик"
                    : hist.length
                      ? "Действующая версия"
                      : "Новая неделя",
                },
                ...hist.map((v, i) => ({
                  value: i,
                  label:
                    (i === hist.length - 1 ? "Утверждено" : "Архив") +
                    " · " +
                    fmt(v.At) +
                    " · " +
                    v.Actor,
                })),
              ]}
            />
          )}
          {!working && !journal && office && (
            <Confirm
              title="Заменить черновик этой версией?"
              onConfirm={() => send({ Action: "restore", Index: version })}
            >
              <Button>Восстановить</Button>
            </Confirm>
          )}

          <div className="bar main-actions">
            {office && working && (
              <>
                <Button
                  onClick={() => open("lesson")}
                  icon={<Plus size={19} />}
                >
                  Добавить пару
                </Button>
                <Button
                  type="primary"
                  onClick={() => {
                    fail("");
                    configure(true);
                  }}
                >
                  Сформировать неделю
                </Button>
                {draft && (
                  <Confirm
                    title="Утвердить расписание недели?"
                    onConfirm={() => send({ Action: "approve" })}
                  >
                    <Button disabled={!!singleDays.length}>Утвердить</Button>
                  </Confirm>
                )}
              </>
            )}
          </div>
        </div>
        {generation && (
          <Dialog
            title="Сформировать неделю"
            close={() => {
              configure(false);
              fail("");
            }}
          >
            <p>
              С {week.split("-").reverse().join(".")} по{" "}
              {shift(week, 5).split("-").reverse().join(".")}. Утверждённое
              расписание сохранится. Расчёт заменит занятия в черновике.
            </p>
            <Checkbox
              checked={sat}
              onChange={(e) => saturday(e.target.checked)}
            >
              Разрешить занятия в субботу
            </Checkbox>
            <h3>
              {groups.length
                ? "Выбрано групп: " + groups.length
                : "Все группы колледжа"}
            </h3>
            <p>Для частичного расчёта отметьте нужные группы.</p>
            <div className="choices">
              {active("groups").map((g) => (
                <Checkbox
                  key={g.ID}
                  checked={groups.includes(g.ID)}
                  onChange={(e) =>
                    pick(
                      e.target.checked
                        ? [...groups, g.ID]
                        : groups.filter((id) => id !== g.ID),
                    )
                  }
                >
                  {g.Name}
                </Checkbox>
              ))}
            </div>
            {groups.length > 0 && (
              <button onClick={() => pick([])}>Снять отметки</button>
            )}
            {error && <p role="alert">{error}</p>}
            <footer>
              <button
                onClick={() => {
                  configure(false);
                  fail("");
                }}
              >
                Отмена
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() => send({ Action: "generate", Groups: groups })}
              >
                {busy
                  ? "Идёт расчёт…"
                  : groups.length
                    ? "Пересчитать выбранные группы"
                    : "Рассчитать все группы"}
              </button>
            </footer>
          </Dialog>
        )}
        {singleDays.length > 0 && (
          <p role="alert">Одна пара за день: {singleDays.join(", ")}</p>
        )}
        {journal && (
          <p>
            Подтверждайте только проведённые занятия. Каждой группе и
            преподавателю засчитываются два часа.
          </p>
        )}
        <div className="bar day-selector">
          {days.map((label, i) => (
            <Button
              key={i}
              type={dayIndex === i ? "primary" : "default"}
              onClick={() => setSheetDay(i)}
            >
              {label} {shift(week, i).slice(5).split("-").reverse().join(".")}
            </Button>
          ))}
          <Button
            type={daily ? "default" : "primary"}
            onClick={() => setSheetDay(-1)}
          >
            Вся неделя
          </Button>
        </div>
        {journal && office && (
          <div className="bar tools">
            {daily ? (
              <>
                <Button
                  type="primary"
                  disabled={eligible.length === 0}
                  onClick={() => {
                    fail("");
                    reviewDay({
                      date: journalDate,
                      ids: eligible.map((l) => l.ID),
                    });
                  }}
                >
                  Подтвердить проведённые пары за день
                </Button>
                {eligible.length === 0 && (
                  <small>
                    Нет завершившихся неподтверждённых пар в действующем
                    расписании.
                  </small>
                )}
              </>
            ) : (
              <small>Выберите день, чтобы подтвердить пары за него.</small>
            )}
          </div>
        )}
        {dayReview && dayReview.date === journalDate && journal && (
          <Dialog
            title="Подтвердить пары за день"
            close={() => {
              if (busy) return;
              reviewDay(null);
              fail("");
            }}
          >
            <p>
              {journalDate.split("-").reverse().join(".")} · все группы. Сними
              отметки с отменённых или перенесённых занятий. Будущих и уже
              подтверждённых пар здесь нет.
            </p>
            <div className="bar">
              <strong>
                Выбрано: {selectedForDay.length} из {eligible.length}
              </strong>
              <Button
                disabled={busy}
                onClick={() =>
                  reviewDay({
                    ...dayReview,
                    ids:
                      selectedForDay.length === eligible.length
                        ? []
                        : eligible.map((l) => l.ID),
                  })
                }
              >
                {selectedForDay.length === eligible.length
                  ? "Снять все отметки"
                  : "Отметить все"}
              </Button>
            </div>
            <div className="journal-review-list">
              {eligible.map((l) => (
                <Checkbox
                  key={l.ID}
                  disabled={busy}
                  checked={dayReview.ids.includes(l.ID)}
                  onChange={(e) =>
                    reviewDay({
                      ...dayReview,
                      ids: e.target.checked
                        ? [...dayReview.ids, l.ID]
                        : dayReview.ids.filter((id) => id !== l.ID),
                    })
                  }
                >
                  {l.Slot} · {bells.find((b) => b.Number === l.Slot)?.Name} ·{" "}
                  {groupNames(l)} · {name(rows[l.Plan].Subject)}
                </Checkbox>
              ))}
            </div>
            {error && <p role="alert">{error}</p>}
            <footer>
              <Button
                disabled={busy}
                onClick={() => {
                  reviewDay(null);
                  fail("");
                }}
              >
                Отмена
              </Button>
              <Button
                type="primary"
                disabled={!selectedForDay.length || busy}
                onClick={() =>
                  send({
                    Action: "confirm_day",
                    Date: dayReview.date,
                    IDs: selectedForDay.map((l) => l.ID),
                  })
                }
              >
                {busy ? "Подтверждаю…" : "Подтвердить выбранные пары"}
              </Button>
            </footer>
          </Dialog>
        )}
        <div className="bar tools">
          {daily && (
            <>
              {" "}
              <Select
                key={dayIndex}

                value={null}
                style={{ width: 195 }}
                placeholder="Перейти к группе"
                onChange={(id) => {
                  const el = document.getElementById("block-" + id);
                  el?.scrollIntoView({ block: "start" });
                  el?.animate(
                    [{ background: "#b7efd9" }, { background: "transparent" }],
                    1800,
                  );
                }}
                options={dayGroups.map((g) => ({ label: g.Name, value: g.ID }))}
              />
            </>
          )}
          <Button onClick={() => expand(!filters)} aria-expanded={filters}>
            {filters ? "Скрыть фильтры" : "Фильтры"}
            {filter || course || specialty ? " · включены" : ""}
          </Button>
          {daily && (
            <Checkbox
              checked={compact}
              onChange={(e) => setCompact(e.target.checked)}
            >
              Компактно
            </Checkbox>
          )}
          <Button
            icon={wide ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            onClick={() => setWide(!wide)}
          >
            {wide ? "Выйти из полноэкранного режима" : "На весь экран"}
          </Button>
          <div className="bar exports">
            <Button onClick={() => csv(true)}>CSV за неделю</Button>
            {daily && (
              <>
                <Button disabled={!sheet.blocks.length} onClick={() => csv()}>
                  CSV за день
                </Button>
                <Button
                  disabled={!sheet.blocks.length}
                  icon={<Printer size={19} />}
                  onClick={() => window.print()}
                >
                  Печать А4
                </Button>
              </>
            )}
          </div>
        </div>
        {filters && (
          <div className="bar filters">
            <Select
              style={{ width: 145 }}

              placeholder="Все курсы"
              value={course}
              onChange={setCourse}
              options={[...new Set(active("groups").map((g) => g.Number))]
                .sort()
                .map((value) => ({ value, label: value + " курс" }))}
            />
            <Select
              style={{ width: 280, maxWidth: "100%" }}

              placeholder="Все специальности"
              value={specialty}
              onChange={setSpecialty}
              options={opts("specialties").map((o) => ({
                ...o,
                label: display("Specialty", o.value, rows),
              }))}
            />
            {(course || specialty || filter) && (
              <Button
                onClick={() => {
                  setCourse(undefined);
                  setSpecialty(undefined);
                  show(undefined);
                }}
              >
                Сбросить фильтры
              </Button>
            )}
            <Select
              style={{ minWidth: 220 }}
              value={filter || undefined}
              onChange={show}
              placeholder="Группа, преподаватель, зал"
              options={["groups", "teachers", "rooms"].map((k) => ({
                label: titles[k],
                options: opts(k),
              }))}
            />
          </div>
        )}
        {lesson && (
          <Dialog
            title="Занятие"
            close={() => {
              inspect(null);
              fail("");
            }}
          >
            <p>
              {days[lesson.Day]},{" "}
              {shift(week, lesson.Day).split("-").reverse().join(".")} ·{" "}
              {bells.find((b) => b.Number === lesson.Slot)?.Name}
            </p>
            {card(lesson)}
            {error && <p role="alert">{error}</p>}
          </Dialog>
        )}
        <div className="summary">
          {daily && <span>Групп за день: {dayGroups.length}</span>}
          <span>
            За неделю: {visible.length} пар · проведено{" "}
            {visible.filter(confirmed).length} (
            {visible.filter(confirmed).length * 2} ч)
          </span>
          {w.Generated && <span>Расчёт: {fmt(w.Generated)}</span>}
        </div>
        {daily ? (
          <DaySheet
            sheet={sheet}
            compact={compact}
            inspect={inspect}
            confirmed={confirmed}
          />
        ) : visible.length ? (
          <div className="grid">
            <table>
              <thead>
                <tr>
                  <th>Звонки</th>
                  {days.map((d, i) => (
                    <th key={d}>
                      {d} · {shift(week, i).slice(5)}
                      <small>
                        {visible.filter((l) => l.Day === i).length} пар
                      </small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bells.map((b) => (
                  <tr key={b.ID}>
                    <th>
                      {b.Number}
                      <small>{b.Name}</small>
                    </th>
                    {days.map((d, i) => (
                      <td key={d}>
                        {visible
                          .filter((l) => l.Day === i && l.Slot === b.Number)
                          .map(card)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <section className="empty">
            <CalendarRange size={36} />
            <h2>
              {journal ? "Нет утверждённых занятий" : "Нет занятий для показа"}
            </h2>
            <p>
              {journal
                ? "Утвердите расписание выбранной недели."
                : "Проверьте фильтр и учебные планы или выберите другую неделю."}
            </p>
          </section>
        )}
      </>
    );
  }
  return (
    <div className={wide ? "shell wide" : "shell"}>
      <div className="masthead">
        <div className="identity">
          <img src={logo} alt="ТулГУ" />
          <div>
            <strong>{college}</strong>
            <span>Тульский государственный университет</span>
          </div>
        </div>
        <div className="bar account">
          <span>
            {data.Login} · {office ? "Учебная часть" : "Администратор"}
          </span>
          <button onClick={() => send({ Action: "logout" })}>
            <LogOut size={18} />
            Выйти
          </button>
        </div>
      </div>
      <button
        className="menubtn"
        onClick={() => toggleMenu(!menu)}
        aria-expanded={menu}
      >
        <Menu /> {menu ? "Закрыть меню" : "Меню"}
      </button>
      <aside className={menu ? "shown" : ""}>
        {Object.entries(sections).map(([name, items]) => (
          <nav key={name}>
            <small>{name}</small>
            {Object.entries(items).map(([k, v]) =>
              k === "user" && office ? null : (
                <button
                  key={k}
                  className={page === k ? "active" : ""}
                  onClick={() => choose(k)}
                >
                  {v}
                </button>
              ),
            )}
          </nav>
        ))}
      </aside>
      <main ref={mainRef}>
        <header>
          <h1>{titles[page]}</h1>
          <Button icon={<RefreshCw size={17} />} onClick={() => send()}>
            Обновить
          </Button>
        </header>
        {context}
        <div inert={busy} aria-busy={busy}>
          {page === "training" ? (
            <Training
              key={data.Login}
              account={data.Login}
              onOpenSection={choose}
            />
          ) : ["schedule", "journal"].includes(page) ? (
            schedule()
          ) : (
            catalog()
          )}
        </div>
      </main>
      {model && (
        <Editor
          data={data}
          model={model}
          week={week}
          busy={busy}
          submit={send}
          error={error}
          close={() => {
            edit(null);
            fail("");
          }}
        />
      )}
    </div>
  );
}
