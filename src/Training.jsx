import React, { useEffect, useRef, useState } from "react";
import { BookOpen, CheckCircle2 } from "lucide-react";
import { lessons } from "./training-lessons";
import "./training.css";

function readProgress(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(saved)
      ? lessons
          .filter((lesson) => saved.includes(lesson.id))
          .map((lesson) => lesson.id)
      : [];
  } catch {
    return [];
  }
}

export default function Training({ account, onOpenSection }) {
  const storageKey = "smart-schedule-training-v2:" + account;
  const [completed, setCompleted] = useState(() => readProgress(storageKey));
  const [screen, setScreen] = useState("overview");
  const [index, setIndex] = useState(0);
  const heading = useRef(null);
  const firstRender = useRef(true);
  const lesson = lessons[index];
  const allDone = completed.length === lessons.length;
  const firstRemaining = lessons.findIndex(
    (item) => !completed.includes(item.id),
  );

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(completed));
    } catch {
      // The course remains usable if local storage is disabled.
    }
  }, [storageKey, completed]);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [screen, index]);

  function openLesson(next) {
    setIndex(next);
    setScreen("lesson");
  }

  function startOver() {
    setCompleted([]);
    openLesson(0);
  }

  const allDoneAfterNext = lessons.every(
    (item) => item.id === lesson.id || completed.includes(item.id),
  );

  function continueCourse() {
    const viewed = completed.includes(lesson.id)
      ? completed
      : [...completed, lesson.id];
    setCompleted(viewed);
    if (index + 1 < lessons.length) {
      openLesson(index + 1);
    } else {
      const remaining = lessons.findIndex((item) => !viewed.includes(item.id));
      if (remaining === -1) setScreen("complete");
      else openLesson(remaining);
    }
  }

  const progress = (
    <div className="training-progress">
      <label htmlFor="training-progress">
        Пройдено: {completed.length} из {lessons.length}
      </label>
      <progress
        id="training-progress"
        max={lessons.length}
        value={completed.length}
      />
    </div>
  );

  const contents = (
    <ol className="training-contents" aria-label="Разделы инструктажа">
      {lessons.map((item, i) => (
        <li key={item.id}>
          <button
            type="button"
            aria-current={
              screen === "lesson" && index === i ? "step" : undefined
            }
            onClick={() => openLesson(i)}
          >
            <span className="training-number" aria-hidden="true">
              {i + 1}
            </span>
            <span>
              {item.title}
              {completed.includes(item.id) && (
                <span className="training-sr-only">, пройден</span>
              )}
            </span>
            {completed.includes(item.id) && (
              <CheckCircle2 size={16} aria-hidden="true" />
            )}
          </button>
        </li>
      ))}
    </ol>
  );

  return (
    <section
      className="training"
      aria-label="Инструктаж по работе с расписанием"
    >
      {screen === "overview" && (
        <div className="training-intro">
          <div className="training-panel">
            <BookOpen size={27} aria-hidden="true" />
            <h2 ref={heading} tabIndex={-1}>
              Как пользоваться расписанием
            </h2>
            <p>
              Пошаговый инструктаж: где найти нужный раздел, что проверить и как
              правильно работать с расписанием. Можно пройти всё по порядку или
              сразу открыть нужную тему.
            </p>
            {progress}
            <div className="training-actions">
              {completed.length === 0 ? (
                <button className="primary" type="button" onClick={startOver}>
                  Пройти обучение
                </button>
              ) : (
                <>
                  {!allDone && (
                    <button
                      className="primary"
                      type="button"
                      onClick={() => openLesson(firstRemaining)}
                    >
                      Продолжить обучение
                    </button>
                  )}
                  <button
                    className={allDone ? "primary" : undefined}
                    type="button"
                    onClick={startOver}
                  >
                    Пройти обучение заново
                  </button>
                </>
              )}
            </div>
          </div>
          {contents}
        </div>
      )}
      {screen === "lesson" && (
        <div className="training-layout">
          <div>
            <button type="button" onClick={() => setScreen("overview")}>
              К списку разделов
            </button>
            {progress}
            {contents}
          </div>
          <article className="training-panel">
            <p className="training-step">
              Раздел {index + 1} из {lessons.length}
            </p>
            <h2 ref={heading} tabIndex={-1}>
              {lesson.title}
            </h2>
            <p>{lesson.summary}</p>
            <ol className="training-instructions">
              {lesson.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <div className="training-open">
              <button
                type="button"
                onClick={() => onOpenSection(lesson.section)}
              >
                Открыть «{lesson.sectionLabel}»
              </button>
            </div>
            <div className="training-actions">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => openLesson(index - 1)}
              >
                Назад
              </button>
              <button
                className="primary"
                type="button"
                onClick={continueCourse}
              >
                {index + 1 < lessons.length
                  ? "Следующий раздел"
                  : allDoneAfterNext
                    ? "Завершить обучение"
                    : "К непросмотренному разделу"}
              </button>
            </div>
          </article>
        </div>
      )}
      {screen === "complete" && (
        <div className="training-panel training-complete">
          <CheckCircle2 size={30} aria-hidden="true" />
          <h2 ref={heading} tabIndex={-1}>
            Обучение пройдено
          </h2>
          <p>
            Вы разобрали весь рабочий цикл: исходные данные, черновик,
            утверждение, журнал и выгрузку. К любому разделу можно вернуться
            через «Обучение».
          </p>
          {progress}
          <div className="training-actions">
            <button type="button" onClick={() => setScreen("overview")}>
              К списку разделов
            </button>
            <button className="primary" type="button" onClick={startOver}>
              Пройти обучение заново
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
