import React from "react";
import { Popover } from "antd";

export function makeSheet({
  date,
  rows,
  lessons,
  filter,
  plans,
  teachers,
  name,
  status,
  matches,
}) {
  const day = new Date(date + "T12:00:00");
  const year = Object.values(rows).find(
    (x) => x.Kind === "years" && x.Start <= date && date <= x.End,
  );
  const groups = new Map();
  for (const l of lessons) {
    for (const p of plans(l)) {
      if (!matches(p.Group)) continue;
      if (!groups.has(p.Group)) groups.set(p.Group, []);
      groups.get(p.Group).push(l);
    }
  }
  for (const x of Object.values(rows)) {
    if (
      x.Kind === "calendar" &&
      !x.Archived &&
      x.Group &&
      matches(x.Group) &&
      (!filter || filter === x.Group) &&
      x.Start <= date &&
      date <= x.End &&
      !groups.has(x.Group)
    )
      groups.set(x.Group, [{ note: x.Name }]);
  }
  const times = Object.fromEntries(
    Object.values(rows)
      .filter((x) => x.Kind === "bells")
      .map((x) => [x.Number, x.Name.replaceAll(":", ".").replace(/^0/, "")]),
  );
  const ordered = [...groups].sort(
    ([a], [b]) =>
      rows[b].Number - rows[a].Number || name(a).localeCompare(name(b), "ru"),
  );
  const heading =
    day
      .toLocaleDateString("ru-RU", { day: "numeric", month: "long" })
      .toUpperCase() +
    " (" +
    day.toLocaleDateString("ru-RU", { weekday: "long" }).toUpperCase() +
    ")";
  const academic = year ? year.Name + " учебный год" : "";
  const note = [status, filter && name(filter)].filter(Boolean).join(" · ");
  const blocks = ordered.map(([g, items]) => {
    const title = name(rows[g].Specialty);
    return {
      g,
      items: items.map((l, i) => {
        let subject = l.note || name(rows[l.Plan].Subject);
        if (l.Format === "Практика") subject += " (практич.)";
        if (l.Peer)
          subject +=
            "\n(поток с " +
            name(plans(l).find((p) => p.Group !== g)?.Group) +
            ")";
        return {
          lesson: l,
          cells: [
            i ? "" : "«" + title + "»",
            i ? "" : name(g),
            times[l.Slot] || "",
            subject,
            l.note ? "" : teachers(l).map(name).join("\n"),
            l.note ? "" : name(l.Room),
          ],
        };
      }),
    };
  });
  return { heading, academic, note, blocks };
}
const title = "РАСПИСАНИЕ УЧЕБНЫХ ЗАНЯТИЙ";
const columns = [
  "Специальность",
  "Группа",
  "№ пары",
  "Наименование дисциплины",
  "Преподаватель",
  "Аудитория",
];
export function csvRows({ heading, academic, note, blocks }) {
  const line = (text) => [text, "", "", "", "", ""];
  return [
    line(title),
    line([heading, academic].filter(Boolean).join("    ")),
    ...(note ? [line(note)] : []),
    columns,
    ...blocks.flatMap((b) =>
      b.items.map((x) => x.cells.map((v) => v.replaceAll("\n", " "))),
    ),
  ];
}
export default function DaySheet({ sheet, card, confirmed, compact }) {
  const { heading, academic, note, blocks } = sheet;
  const header = (
    <>
      <h2>{title}</h2>
      <div className="sheet-date">
        {heading}
        <span>{academic}</span>
      </div>
      {note && <div className="sheet-note">{note}</div>}
    </>
  );
  return (
    <section className={compact ? "sheet compact" : "sheet"}>
      {blocks.length ? (
        <table>
          <colgroup>
            {[22, 10, 11, 33, 15, 9].map((w) => (
              <col key={w} style={{ width: w + "%" }} />
            ))}
          </colgroup>
          <thead>
            <tr className="sheet-heading">
              <th colSpan={6}>{header}</th>
            </tr>
            <tr>
              {columns.map((x) => (
                <th key={x} scope="col">
                  {x}
                </th>
              ))}
            </tr>
          </thead>
          {blocks.map(({ g, items }) => (
            <tbody key={g} id={"block-" + g}>
              {items.map(({ lesson: l, cells }) => (
                <tr key={l.ID || g}>
                  {cells.map((v, i) => (
                    <td key={columns[i]}>
                      {i === 3 && !l.note ? (
                        <Popover trigger="click" content={card(l)}>
                          <button
                            className="subject-link"
                            title="Открыть занятие"
                          >
                            {v}
                            {confirmed(l) && (
                              <span className="checkmark"> ✓</span>
                            )}
                          </button>
                        </Popover>
                      ) : (
                        v
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      ) : (
        <>
          {header}
          <p>На этот день занятий по выбранным условиям нет.</p>
        </>
      )}
    </section>
  );
}
