import React, { useState } from "react";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import college from "./college.png";
import { Brand } from "./Navigation";

export default function Login({ send, busy, context }) {
  const [reveal, toggle] = useState(false);
  return (
    <main className="login">
      <div className="cover">
        <Brand />
        <div className="cover-title">
          <h1>Учебная часть</h1>
          <p>Расписание, учебные планы и журнал занятий</p>
        </div>
        <div className="identity">
          <img src={college} alt="ТулГУ" />
          <div>
            Технический колледж имени С. И. Мосина
            <small>Тульский государственный университет</small>
          </div>
        </div>
      </div>
      <section>
        <h2>Вход в систему</h2>
        <p>Введите данные учётной записи колледжа.</p>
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
            placeholder="Введите логин"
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
              placeholder="Введите пароль"
              required
            />
            <button
              type="button"
              aria-label={reveal ? "Скрыть пароль" : "Показать пароль"}
              onClick={() => toggle(!reveal)}
            >
              {reveal ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
          {context}
          <button className="primary" type="submit" disabled={busy}>
            {busy ? "Вход…" : "Войти"} <ArrowRight size={18} />
          </button>
        </form>
      </section>
    </main>
  );
}
