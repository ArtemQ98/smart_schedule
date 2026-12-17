import DaySheet, { makeSheet, csvRows } from "./DaySheet";
import React, { useEffect, useState } from "react";
import {
  Button,
  ConfigProvider,
  Form,
  Input,
  Select,
  Table,
  Checkbox,
  Popconfirm,
  message,
  Tag,
  Alert,
  Spin,
} from "antd";
import ru from "antd/locale/ru_RU";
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
function Main() {
  const [course, setCourse] = useState(),
    [specialty, setSpecialty] = useState(),
    [compact, setCompact] = useState(false),
    [wide, setWide] = useState(false);
  useEffect(() => {
    const esc = (e) => {
      if (e.key === "Escape") setWide(false);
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
    [api, context] = message.useMessage();
  async function send(a = {}, w = week) {
    if (a.Action === "login" && a.Login === "demo") w = "2026-12-14";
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
      } else if (a.Action && a.Action !== "login") api.success("Сохранено");
    } catch (e) {
      api.error(e.message, 6);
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
      <div className="login">
        <Spin size="large" />
      </div>
    );
  if (!data)
    return (
      <div className="login">
        {context}
        <section>
          <CalendarRange size={38} />
          <h1>Учебная часть</h1>
          <p>Колледж имени С.И. Мосина при ТулГУ</p>
          <Form
            layout="vertical"
            onFinish={(v) => send({ Action: "login", ...v })}
          >
            <Form.Item name="Login" label="Логин" rules={[{ required: true }]}>
              <Input autoFocus />
            </Form.Item>
            <Form.Item
              name="Password"
              label="Пароль"
              rules={[{ required: true }]}
            >
              <Input.Password />
            </Form.Item>
            <Button block type="primary" htmlType="submit" loading={busy}>
              Войти
            </Button>
          </Form>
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
  const open = (kind, row = {}) => edit({ kind, row });
  const choose = (k) => {
    setWide(false);
    go(k);
    search("");
    view(-1);
  };
  const name = (k) => rows[k]?.Name || "—";
  const weekNav = (
    <div className="bar">
      <Button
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
        icon={<ChevronRight size={16} />}
        onClick={() => send({}, shift(week, 7))}
      />
      <span>по {shift(week, 5)}</span>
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
                  <Tag color="orange">Неполная пара</Tag>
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
                      ).length && <Tag color="orange">Остались часы</Tag>}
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
              <Popconfirm
                title="Удалить запись?"
                onConfirm={() => send({ Action: "delete", ID: x.ID })}
              >
                <Button danger size="small">
                  Удалить
                </Button>
              </Popconfirm>
            </>
          )}
        </div>
      ),
    });
    return (
      <>
        {["plans", "loads", "availability"].includes(page) && weekNav}
        <div className="bar">
          <Input.Search
            allowClear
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
        <Table
          size="middle"
          rowKey={users ? "Login" : "ID"}
          columns={cols}
          dataSource={items}
          rowClassName={(x) => (x.Archived ? "archived" : "")}
          scroll={{ x: "max-content" }}
          pagination={{ defaultPageSize: 15, showSizeChanger: true }}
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
      if (!lines.length) return api.info("Нет занятий для выгрузки");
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
          <Tag color="green">Проведено</Tag>
        ) : office && journal ? (
          <Popconfirm
            title="Засчитать по два часа участникам?"
            onConfirm={() => send({ Action: "confirm", ID: l.ID })}
          >
            <Button size="small">Подтвердить</Button>
          </Popconfirm>
        ) : office && working ? (
          <div className="actions">
            <Button size="small" onClick={() => open("lesson", l)}>
              Изменить
            </Button>
            <Popconfirm
              title="Убрать из черновика?"
              onConfirm={() => send({ Action: "remove", Lesson: l })}
            >
              <Button danger size="small">
                Удалить
              </Button>
            </Popconfirm>
          </div>
        ) : null}
      </article>
    );
    return (
      <>
        {weekNav}
        {!journal && office && working && (
          <section className="bar panel">
            <Select
              mode="multiple"
              showSearch={{ optionFilterProp: "label" }}
              placeholder="Весь колледж"
              style={{ minWidth: 230 }}
              options={opts("groups")}
              value={groups}
              onChange={pick}
              allowClear
            />
            <Checkbox
              checked={sat}
              onChange={(e) => saturday(e.target.checked)}
            >
              Суббота
            </Checkbox>
            <Popconfirm
              title="Пересчитать черновик?"
              description={
                groups.length
                  ? "Изменятся выбранные группы"
                  : "Расчёт для всего колледжа"
              }
              onConfirm={() => send({ Action: "generate", Groups: groups })}
            >
              <Button type="primary" loading={busy}>
                {groups.length ? "Пересчитать группы" : "Сформировать неделю"}
              </Button>
            </Popconfirm>
            <Button onClick={() => open("lesson")}>Добавить пару</Button>
            <Popconfirm
              title="Утвердить расписание недели?"
              onConfirm={() => send({ Action: "approve" })}
            >
              <Button disabled={!draft || !!singleDays.length}>
                Утвердить
              </Button>
            </Popconfirm>
          </section>
        )}
        <div className="bar">
          {!journal && (
            <Select
              style={{ minWidth: 220 }}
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
            <Popconfirm
              title="Заменить черновик этой версией?"
              onConfirm={() => send({ Action: "restore", Index: version })}
            >
              <Button>Восстановить</Button>
            </Popconfirm>
          )}
          <Select
            allowClear
            showSearch={{ optionFilterProp: "label" }}
            style={{ minWidth: 220 }}
            value={filter || undefined}
            onChange={show}
            placeholder="Группа, преподаватель, зал"
            options={["groups", "teachers", "rooms"].map((k) => ({
              label: titles[k],
              options: opts(k),
            }))}
          />
          <Button onClick={() => csv(true)}>CSV за неделю</Button>
        </div>
        <div className="bar">
          <Tag color={working && draft ? "orange" : "blue"}>
            {working && draft
              ? "Черновик"
              : lessons.length
                ? "Версия " + (working ? hist.length : selected + 1)
                : "Нет расписания"}
          </Tag>
          За неделю: {visible.length} пар · проведено{" "}
          {visible.filter(confirmed).length} ·{" "}
          {visible.filter(confirmed).length * 2} ч
          {w.Generated && <small>Последний расчёт {fmt(w.Generated)}</small>}
        </div>
        {singleDays.length > 0 && (
          <Alert
            type="warning"
            title={"Одна пара за день: " + singleDays.join(", ")}
          />
        )}
        {journal && (
          <p>
            Здесь отображается только утверждённая неделя. Подтверждение
            учитывает два часа у каждой группы и каждого преподавателя.
          </p>
        )}
        <div className="bar filters">
          <Select
            style={{ width: 145 }}
            allowClear
            placeholder="Все курсы"
            value={course}
            onChange={setCourse}
            options={[...new Set(active("groups").map((g) => g.Number))]
              .sort()
              .map((value) => ({ value, label: value + " курс" }))}
          />
          <Select
            style={{ width: 280, maxWidth: "100%" }}
            allowClear
            showSearch={{ optionFilterProp: "label" }}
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
          <Button onClick={() => setWide(!wide)}>
            {wide ? "Выйти из полноэкранного режима" : "На весь экран"}
          </Button>
        </div>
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
          {daily && (
            <>
              <Button disabled={!sheet.blocks.length} onClick={() => csv()}>
                CSV за день
              </Button>
              <Button
                type="primary"
                disabled={!sheet.blocks.length}
                onClick={() => window.print()}
              >
                Печать А4
              </Button>
              <small>Нажмите на дисциплину, чтобы открыть занятие</small>
            </>
          )}
        </div>
        {daily && (
          <div className="bar jumpbar">
            <Select
              key={dayIndex}
              showSearch={{ optionFilterProp: "label" }}
              value={null}
              style={{ width: 220 }}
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
            <span>Групп за день: {dayGroups.length}</span>
            <Checkbox
              checked={compact}
              onChange={(e) => setCompact(e.target.checked)}
            >
              Компактно
            </Checkbox>
          </div>
        )}
        {daily ? (
          <DaySheet
            sheet={sheet}
            compact={compact}
            card={card}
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
      {context}
      <aside>
        <h2>
          <CalendarRange /> Учебная часть
        </h2>
        <div className="institution">Колледж имени С.И. Мосина при ТулГУ</div>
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
      <main>
        <header>
          <h1>{titles[page]}</h1>
          <div className="bar">
            <Button
              title="Обновить"
              icon={<RefreshCw size={16} />}
              onClick={() => send()}
            />
            {data.Login}
            <Button
              title="Выйти"
              onClick={() => send({ Action: "logout" })}
              icon={<LogOut size={16} />}
            />
          </div>
        </header>
        <Spin spinning={busy}>
          {["schedule", "journal"].includes(page) ? schedule() : catalog()}
        </Spin>
      </main>
      {model && (
        <Editor
          data={data}
          model={model}
          week={week}
          busy={busy}
          submit={send}
          close={() => edit(null)}
        />
      )}
    </div>
  );
}
export default function App() {
  return (
    <ConfigProvider
      locale={ru}
      theme={{
        token: {
          colorPrimary: "#126757",
          borderRadius: 8,
          fontFamily: "Inter, system-ui, sans-serif",
        },
      }}
    >
      <Main />
    </ConfigProvider>
  );
}
