import DaySheet, { makeSheet, csvRows } from "./DaySheet";
import Training from "./Training";
import React, { useEffect, useRef, useState } from "react";
import {
  Button,
  Checkbox,
  Confirm,
  Select,
  Dialog,
  Dropdown,
  BackToTop,
} from "./controls";
import Navigation from "./Navigation";
import Login from "./Login";
import CatalogView from "./CatalogView";
import {
  Printer,
  Maximize2,
  Minimize2,
  CalendarRange,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  WandSparkles,
  Check,
  SlidersHorizontal,
  Download,
  Users,
  Clock3,
  CircleCheck,
  Layers,
  MapPin,
  RotateCcw,
  Info,
} from "lucide-react";
import { Editor, titles, display, days } from "./catalog";

function shift(date, n) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function monday(v) {
  return shift(v, -((new Date(v).getUTCDay() + 6) % 7));
}
const initial = monday(new Date().toLocaleDateString("sv-SE"));
const fmt = (d) =>
  new Date(d).toLocaleString("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  });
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
const dateLabel = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
function weekLabel(week) {
  return dateLabel
    .formatRange(new Date(week), new Date(shift(week, 5)))
    .replace(/\sг\.$/, "");
}

export default function App() {
  const mainRef = useRef(null);
  const [menu, toggleMenu] = useState(false),
    [error, fail] = useState(""),
    [notice, notify] = useState("");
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
    if (busy) return;
    if (a.Action === "login" && a.Login === "demo") w = "2026-12-14";
    if (
      a.Action === "save" &&
      ["loads", "availability"].includes(a.Row.Kind) &&
      a.Row.Week
    )
      w = a.Row.Week;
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
        toggleMenu(false);
        go("schedule");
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
      if (w !== week || a.Action === "generate") setSheetDay(null);
      setWeek(w);
      saturday(next?.Weeks[w]?.Saturday || false);
      if (a.Action !== "confirm") view(-1);
      if (!next) {
        setWide(false);
        go("schedule");
        toggleMenu(false);
        setCourse(undefined);
        setSpecialty(undefined);
        setSheetDay(null);
        expand(false);
        search("");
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
  if (data === undefined)
    return (
      <div className="loading" role="status">
        Загрузка…
      </div>
    );
  if (!data) return <Login send={send} busy={busy} context={context} />;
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
    notify("");
    toggleMenu(false);
    fail("");
    mainRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    search("");
    view(-1);
  };
  const name = (k) => rows[k]?.Name || "—";
  const weekNav = (
    <div className="weeknav">
      <Button
        title="Предыдущая неделя"
        icon={<ChevronLeft size={18} />}
        onClick={() => send({}, shift(week, -7))}
      />
      <label className="week-date">
        <CalendarDays size={18} />
        {weekLabel(week)}
        <input
          aria-label="Неделя"
          type="date"
          value={week}
          onClick={(e) => {
            if (e.currentTarget.showPicker && window.self === window.top) {
              e.preventDefault();
              e.currentTarget.showPicker();
            }
          }}
          onChange={(e) => e.target.value && send({}, monday(e.target.value))}
        />
      </label>
      <Button
        title="Следующая неделя"
        icon={<ChevronRight size={18} />}
        onClick={() => send({}, shift(week, 7))}
      />
    </div>
  );
  function pageHeader(status, actions) {
    return (
      <>
        <header className="page-header">
          <div className="bar page-title">
            <h1>{titles[page]}</h1>
            {status}
            <Button
              title="Обновить"
              disabled={busy}
              icon={<RefreshCw size={17} />}
              onClick={() => send()}
            />
          </div>
          {actions}
        </header>
        {context}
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
    const singleDays =
      !working || !draft
        ? []
        : active("groups").flatMap((g) =>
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
    const sheets = daily
      ? [buildDay(dayIndex)]
      : days.map((_, i) => buildDay(i));
    const sheet = daily ? sheets[0] : null;
    const dayGroups =
      sheet?.blocks.map(({ g }) => ({ value: g, label: name(g) })) || [];
    const filtered = !!(course || specialty || filter);
    const clearFilters = () => {
      setCourse(undefined);
      setSpecialty(undefined);
      show(undefined);
    };
    const doneCount = visible.filter(confirmed).length;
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
    const card = (l) => {
      const details = (
        <>
          <strong>{name(rows[l.Plan].Subject)}</strong>
          <small>
            {groupNames(l)}· {l.Format}
          </small>
          <small>{teachers(l).map(name).join(", ")}</small>
          <b>
            <MapPin size={14} />
            {name(l.Room)}
          </b>
          {confirmed(l) && (
            <span className="done-text">
              <CircleCheck size={14} /> Проведено
            </span>
          )}
        </>
      );
      return (
        <article>
          {details}
          {confirmed(l) ? null : office && journal ? (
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
    };
    const currentLabel = draft
      ? "Черновик"
      : hist.length
        ? "Утверждено"
        : "Новая неделя";
    const versionLabel = working
      ? currentLabel
      : selected === hist.length - 1
        ? "Утверждено"
        : "Архив";
    const versionClass =
      working && draft
        ? "draft"
        : !working && selected < hist.length - 1
          ? "archive"
          : hist.length
            ? "approved"
            : "";
    return (
      <>
        {pageHeader(
          !journal && (
            <div className={"version " + versionClass}>
              <span>{versionLabel}</span>
              {!!hist.length && (
                <>
                  <ChevronDown size={14} />
                  <Select
                    label="Версия расписания"
                    value={version}
                    onChange={view}
                    options={[
                      {
                        value: -1,
                        label:
                          !draft && hist.length
                            ? "Действующая версия"
                            : currentLabel,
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
                  />{" "}
                </>
              )}
            </div>
          ),
          office && !journal && (
            <div className="bar main-actions">
              {working ? (
                <>
                  <Button
                    onClick={() =>
                      open("lesson", daily ? { Day: dayIndex } : {})
                    }
                    icon={<Plus size={18} />}
                  >
                    Добавить пару
                  </Button>
                  {draft && (
                    <Confirm
                      title="Утвердить расписание недели?"
                      description={weekLabel(week)}
                      onConfirm={() => send({ Action: "approve" })}
                    >
                      <Button
                        icon={<Check size={17} />}
                        disabled={!!singleDays.length}
                      >
                        Утвердить
                      </Button>
                    </Confirm>
                  )}
                  <Button
                    type="primary"
                    icon={<WandSparkles size={17} />}
                    onClick={() => {
                      fail("");
                      configure(true);
                    }}
                  >
                    Сформировать неделю
                  </Button>
                </>
              ) : (
                <Confirm
                  title="Заменить черновик этой версией?"
                  onConfirm={() => send({ Action: "restore", Index: version })}
                >
                  <Button icon={<RotateCcw size={16} />}>Восстановить</Button>
                </Confirm>
              )}
            </div>
          ),
        )}
        {!working && !journal && (
          <p className="hint">
            Версия от {fmt(hist[selected].At)} · {hist[selected].Actor}
          </p>
        )}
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
        {singleDays.length > 0 && working && draft && (
          <p role="alert">
            Для утверждения нужно минимум две пары в день. Осталась одна пара у
            групп: {singleDays.join(", ")}.
          </p>
        )}
        <div className="calendar-bar">
          {weekNav}
          <div className="day-selector" role="group" aria-label="Дни недели">
            {days.map((label, i) => (
              <button
                key={i}
                aria-pressed={dayIndex === i}
                onClick={() => setSheetDay(i)}
              >
                <span>{label}</span> {Number(shift(week, i).slice(-2))}
              </button>
            ))}
            <button
              aria-pressed={!daily}
              onClick={() => setSheetDay(-1)}
              title="Вся неделя"
              aria-label="Вся неделя"
            >
              <CalendarRange size={17} />
              <span>Вся неделя</span>
            </button>
          </div>
        </div>
        {journal && (
          <div className="journal-tip bar">
            <Info size={17} />
            <span>
              Подтверждайте только проведённые занятия. За пару группе и
              преподавателю засчитывается два часа.
            </span>
          </div>
        )}
        {journal && office && (
          <div className="bar journal-tools">
            {daily ? (
              eligible.length > 0 ? (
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
              ) : (
                <small>Нет завершившихся пар для подтверждения.</small>
              )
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
              {journalDate.split("-").reverse().join(".")} · все группы. Снимите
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
          {!daily && (
            <div className="jump">
              <CalendarRange size={16} />
              <Select
                value={null}
                placeholder="Перейти ко дню"
                options={sheets.map((item, i) => ({
                  label: item.heading,
                  value: i,
                }))}
                onChange={(i) =>
                  document
                    .getElementById("day-" + i)
                    ?.scrollIntoView({ block: "start" })
                }
              />
            </div>
          )}
          {daily && (
            <div className="jump">
              <Users size={16} />
              <Select
                key={dayIndex}
                value={null}
                disabled={!dayGroups.length}
                placeholder="Перейти к группе"
                onChange={(id) => {
                  const el = document.getElementById("block-" + id);
                  el?.scrollIntoView({ block: "start" });
                  if (
                    !window.matchMedia("(prefers-reduced-motion: reduce)")
                      .matches
                  )
                    el?.animate(
                      [
                        { background: "#dceaff" },
                        { background: "transparent" },
                      ],
                      1200,
                    );
                }}
                options={dayGroups}
              />
            </div>
          )}
          <Button
            icon={<SlidersHorizontal size={16} />}
            onClick={() => expand(!filters)}
            aria-expanded={filters}
          >
            Фильтры
            {filtered
              ? " (" + [course, specialty, filter].filter(Boolean).length + ")"
              : ""}
          </Button>
          <Checkbox
            checked={compact}
            onChange={(e) => setCompact(e.target.checked)}
          >
            Компактно
          </Checkbox>
          <div className="bar exports">
            <Dropdown
              label={
                <>
                  <Download size={16} /> CSV <ChevronDown size={14} />
                </>
              }
            >
              {daily && (
                <Button disabled={!sheet.blocks.length} onClick={() => csv()}>
                  CSV за день
                </Button>
              )}
              <Button onClick={() => csv(true)}>CSV за неделю</Button>
            </Dropdown>
            <Button
              disabled={!sheets.some((item) => item.blocks.length)}
              aria-label="Печать А4"
              title="Печать А4"
              icon={<Printer size={17} />}
              onClick={() => window.print()}
            >
              <span>Печать А4</span>
            </Button>
            <Button
              icon={wide ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
              title={wide ? "Выйти из полноэкранного режима" : "На весь экран"}
              onClick={() => setWide(!wide)}
            />
          </div>
        </div>
        {filters && (
          <div className="bar filters">
            <Select
              placeholder="Все курсы"
              value={course}
              onChange={setCourse}
              options={[...new Set(active("groups").map((g) => g.Number))]
                .sort()
                .map((value) => ({ value, label: value + " курс" }))}
            />
            <Select
              placeholder="Все специальности"
              value={specialty}
              onChange={setSpecialty}
              options={opts("specialties").map((o) => ({
                ...o,
                label: display("Specialty", o.value, rows),
              }))}
            />
            <Select
              value={filter || undefined}
              onChange={show}
              placeholder="Группа, преподаватель, аудитория"
              options={["groups", "teachers", "rooms"].map((k) => ({
                label: titles[k],
                options: opts(k),
              }))}
            />
            {filtered && (
              <Button onClick={clearFilters}>Сбросить фильтры</Button>
            )}
          </div>
        )}
        {!filters && filtered && (
          <div className="bar applied">
            <span>
              {[
                course && course + " курс",
                specialty && name(specialty),
                filter && name(filter),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <Button onClick={clearFilters}>Сбросить фильтры</Button>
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
          {daily && (
            <span>
              <Users size={15} /> Групп за день <b>{dayGroups.length}</b>
            </span>
          )}
          <span>
            <Layers size={15} /> Пар за неделю <b>{visible.length}</b>
          </span>
          <span>
            <CircleCheck size={15} /> Проведено{" "}
            <b>
              {doneCount} ({doneCount * 2} ч)
            </b>
          </span>
          {w.Generated && working && (
            <span className="generated">
              <Clock3 size={14} /> Расчёт {fmt(w.Generated)}
            </span>
          )}
        </div>
        {sheets.map((item, i) => (
          <DaySheet
            key={item.heading}
            day={daily ? dayIndex : i}
            weekly={!daily}
            sheet={item}
            emptyMessage={
              filtered
                ? "Измените фильтры или выберите другой день."
                : journal
                  ? "В журнал попадают только утверждённые занятия. Проверьте расписание или выберите другую дату."
                  : office && working && !lessons.length
                    ? "Проверьте учебные планы и нажмите «Сформировать неделю» или добавьте пару вручную."
                    : "Выберите другой день или неделю."
            }
            compact={compact}
            inspect={inspect}
            confirmed={confirmed}
          />
        ))}
      </>
    );
  }
  return (
    <div className={wide ? "shell wide" : "shell"}>
      <Navigation
        menu={menu}
        toggleMenu={toggleMenu}
        office={office}
        login={data.Login}
        page={page}
        choose={choose}
        logout={() => send({ Action: "logout" })}
      />
      <main ref={mainRef}>
        <BackToTop container={mainRef} />
        <div inert={busy} aria-busy={busy}>
          {!["schedule", "journal"].includes(page) && pageHeader()}
          {page === "training" ? (
            <Training
              key={data.Login}
              account={data.Login}
              onOpenSection={choose}
            />
          ) : ["schedule", "journal"].includes(page) ? (
            schedule()
          ) : (
            <CatalogView
              key={page}
              week={week}
              page={page}
              data={data}
              list={list}
              weekNav={weekNav}
              open={open}
              send={send}
              query={query}
              search={search}
            />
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
