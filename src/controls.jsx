import React, { useEffect, useRef, useState } from "react";
import { X, ArrowUp } from "lucide-react";

export function Dialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-content">
        <header>
          <h2>{title}</h2>
          <button type="button" aria-label="Закрыть" onClick={close}>
            <X size={22} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Button({
  children,
  icon,
  type,
  htmlType = "button",
  danger,
  loading,
  disabled,
  ...props
}) {
  return (
    <button
      type={htmlType}
      className={danger ? "danger" : type === "primary" ? "primary" : ""}
      disabled={disabled || loading}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}
export function Checkbox({ children, ...props }) {
  return (
    <label className="check">
      <input type="checkbox" {...props} />
      {children}
    </label>
  );
}
export function Confirm({ title, description, onConfirm, children }) {
  return React.cloneElement(children, {
    onClick: () => {
      if (window.confirm([title, description].filter(Boolean).join("\n")))
        onConfirm();
    },
  });
}
export function Select({
  value,
  onChange,
  options,
  placeholder,
  id,
  required,
  disabled,
  style,
  label,
}) {
  const flat = options.flatMap((x) => x.options || [x]);
  function select(e) {
    const opt = flat.find((x) => String(x.value) === e.target.value);
    onChange(opt?.value);
  }
  const item = (x) => (
    <option key={x.value} value={x.value}>
      {x.label}
    </option>
  );
  return (
    <select
      id={id}
      style={style}
      required={required}
      disabled={disabled}
      aria-label={id ? undefined : label || placeholder}
      value={value ?? ""}
      onChange={select}
    >
      {(placeholder || value == null || value === "") && (
        <option value="" disabled={required}>
          {placeholder || "Выберите из списка"}
        </option>
      )}
      {options.map((x) =>
        x.options ? (
          <optgroup key={x.label} label={x.label}>
            {x.options.map(item)}
          </optgroup>
        ) : (
          item(x)
        ),
      )}
    </select>
  );
}
export function Records({ columns, dataSource, rowKey, rowClassName, empty }) {
  const [page, setPage] = useState(1),
    [size, setSize] = useState(15);
  const table = useRef(null);
  useEffect(() => {
    table.current.scrollTop = 0;
    if (table.current.getBoundingClientRect().top < 0)
      table.current.scrollIntoView({ block: "start" });
  }, [page, size]);
  const pages = Math.max(1, Math.ceil(dataSource.length / size)),
    current = Math.min(page, pages);
  return (
    <div className="catalog-table">
      <div className="records" ref={table}>
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key}>{c.title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dataSource.slice((current - 1) * size, current * size).map((r) => (
              <tr key={r[rowKey]} className={rowClassName(r)}>
                {columns.map((c) => (
                  <td key={c.key} data-label={c.title}>
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!dataSource.length && <p className="empty">{empty}</p>}
      </div>
      <div className="bar pager">
        <span>Всего записей: {dataSource.length}</span>
        <select
          aria-label="Записей на странице"
          value={size}
          onChange={(e) => {
            setPage(1);
            setSize(Number(e.target.value));
          }}
        >
          {[15, 30, 50, 100].map((n) => (
            <option key={n} value={n}>
              По {n}
            </option>
          ))}
        </select>
        <button disabled={current === 1} onClick={() => setPage(current - 1)}>
          Назад
        </button>
        {current} из {pages}
        <button
          disabled={current === pages}
          onClick={() => setPage(current + 1)}
        >
          Далее
        </button>
      </div>
    </div>
  );
}

export function Dropdown({ label, children }) {
  const root = useRef(null);
  useEffect(() => {
    const close = (e) => {
      if (!root.current.contains(e.target)) root.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  return (
    <details
      className="dropdown"
      ref={root}
      onBlur={(e) => {
        if (e.relatedTarget && !root.current.contains(e.relatedTarget))
          root.current.open = false;
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && root.current.open) {
          e.stopPropagation();
          root.current.open = false;
          root.current.querySelector("summary").focus();
        }
      }}
    >
      <summary>{label}</summary>
      <div
        onClick={() => {
          root.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}

export function BackToTop({ container }) {
  const marker = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      setShown(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <div ref={marker} />
      {shown && (
        <button
          className="back-top"
          aria-label="Наверх"
          title="Наверх"
          onClick={() => {
            container.current.scrollTop = 0;
            window.scrollTo(0, 0);
            container.current
              .querySelector("[aria-busy] button:not(:disabled)")
              ?.focus({ preventScroll: true });
          }}
        >
          <ArrowUp size={19} />
        </button>
      )}
    </>
  );
}
