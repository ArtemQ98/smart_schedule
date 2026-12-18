package main

import (
	"database/sql"
	"slices"
	"time"
)

func current(w Week) []Lesson {
	if len(w.History) > 0 {
		return w.History[len(w.History)-1].Lessons
	}
	return nil
}
func (s State) schedule(t *sql.Tx, a Request) {
	monday(a.Week)
	w := s.Weeks[a.Week]
	base := w.Draft
	if base == nil {
		base = current(w)
	}
	next := append([]Lesson{}, base...)
	now := time.Now().Format(time.RFC3339)
	locked := map[string]Lesson{}
	for _, l := range current(w) {
		if _, ok := s.Done[l.ID]; ok {
			locked[l.ID] = l
		}
	}
	switch a.Action {
	case "generate":
		w.Saturday = a.Saturday
		next = s.newEngine(a.Week, w.Saturday).generate(next, a.Groups)
		w.Generated = now
	case "restore":
		check(a.Index >= 0 && a.Index < len(w.History), "Версия не найдена")
		w.Saturday = w.History[a.Index].Saturday
		next = []Lesson{}
		for _, l := range w.History[a.Index].Lessons {
			if _, ok := locked[l.ID]; !ok {
				next = append(next, l)
			}
		}
		for _, l := range locked {
			next = append(next, l)
		}
	case "lesson", "remove":
		w.Saturday = a.Saturday
		l := a.Lesson
		if l.ID != "" {
			_, ok := locked[l.ID]
			check(!ok, "Пара уже проведена")
			i := slices.IndexFunc(next, func(x Lesson) bool { return x.ID == l.ID })
			check(i >= 0, "Пара не найдена")
			next = slices.Delete(next, i, i+1)
		} else {
			check(a.Action == "lesson", "Не указана пара")
			l.ID = id()
		}
		if a.Action == "lesson" {
			next = append(next, l)
		}
	case "approve":
		check(w.Draft != nil && len(next) > 0, "Нет черновика")
	case "confirm_day":
		for _, l := range s.confirmableDay(w, a, time.Now()) {
			exec(t, "insert into confirmed(id,week,lesson,actor) values($1,$2,$3,$4)", l.ID, a.Week, encode(l), s.Login)
		}
		return
	case "confirm":
		for _, l := range current(w) {
			if l.ID == a.ID {
				if _, ok := locked[l.ID]; ok {
					return
				}
				check(slices.Contains(next, l), "Сначала согласуйте изменения этой пары в черновике")
				exec(t, "insert into confirmed(id,week,lesson,actor) values($1,$2,$3,$4)", l.ID, a.Week, encode(l), s.Login)
				return
			}
		}
		panic("Подтверждать можно только утверждённые занятия")
	default:
		panic("Неизвестная команда")
	}
	e := s.newEngine(a.Week, w.Saturday)
	for _, l := range locked {
		check(slices.Contains(next, l), "Нельзя изменить проведённое занятие")
		e.mark(l, 1)
	}
	for _, l := range next {
		if _, ok := locked[l.ID]; ok {
			continue
		}
		msg := e.valid(l)
		check(msg == "", msg)
		e.mark(l, 1)
	}
	version := 0
	w.Draft = next
	if a.Action == "approve" {
		msg := e.minimum(nil)
		check(msg == "", msg)
		msg = e.weekdayProblem(e.teachingDays(nil))
		check(msg == "", msg)
		w.History = append(w.History, Version{next, s.Login, now, w.Saturday})
		w.Draft = nil
		version = len(w.History)
	}
	exec(t, "insert into schedules values($1,$2) on conflict(week) do update set data=$2", a.Week, encode(w))
	exec(t, "delete from occupied where week=$1 and version=0", a.Week)
	for _, l := range next {
		for _, k := range s.resources(l) {
			exec(t, "insert into occupied values($1,$2,$3,$4,$5)", a.Week, version, l.Day, l.Slot, k)
		}
	}
}

// Validate the whole selection before writing any hours. Repeating a
// previously saved selection does not duplicate its confirmed hours.
func (s State) confirmableDay(w Week, a Request, now time.Time) []Lesson {
	check(len(a.IDs) > 0, "Выберите хотя бы одну проведённую пару")
	found := false
	for i := 0; i < 6; i++ {
		found = found || a.Date == day(a.Week, i)
	}
	check(found, "Выберите день этой недели")
	approved := map[string]Lesson{}
	for _, l := range current(w) {
		approved[l.ID] = l
	}
	draft := map[string]Lesson{}
	for _, l := range w.Draft {
		draft[l.ID] = l
	}
	e := s.newEngine(a.Week, w.Saturday)
	core := map[int]string{}
	for _, k := range e.rows["bells"] {
		b := s.Rows[k]
		if _, end, ok := bell(b); ok {
			core[b.Number] = end
		}
	}
	loc, err := time.LoadLocation("Europe/Moscow")
	must(err)
	todo := []Lesson{}
	seen := map[string]bool{}
	for _, id := range a.IDs {
		if seen[id] {
			continue
		}
		seen[id] = true
		l, ok := approved[id]
		check(ok && a.Date == day(a.Week, l.Day), "В списке есть занятие не из действующего расписания выбранного дня")
		if _, done := s.Done[id]; done {
			continue
		}
		if w.Draft != nil {
			check(draft[id] == l, "Сначала согласуйте изменения этой пары в черновике")
		}
		when, err := time.ParseInLocation(time.DateOnly+" 15:04", a.Date+" "+core[l.Slot], loc)
		check(err == nil, "Не найдено время окончания пары. Проверьте расписание звонков")
		check(!now.Before(when), "Нельзя подтвердить пару, которая ещё не закончилась")
		todo = append(todo, l)
	}
	return todo
}
