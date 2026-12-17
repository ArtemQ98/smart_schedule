package main

import (
	"database/sql"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"
)

const (
	single   = "Одиночное"
	flow     = "Поток"
	practice = "Практика"
	fixed    = "Постоянный"
	dynamic  = "Динамический"
)

func date(v string) time.Time {
	d, e := time.Parse(time.DateOnly, v)
	check(e == nil, "Проверьте дату")
	return d
}
func day(w string, n int) string { return date(w).AddDate(0, 0, n).Format(time.DateOnly) }
func monday(w string) {
	check(date(w).Weekday() == time.Monday, "Выберите понедельник")
}

var specialtyCode = regexp.MustCompile(`^([0-9]{2})[.]?([0-9]{2})[.]?([0-9]{2})$`)

var groupLetter = regexp.MustCompile(`^[а-яёa-z]?$`)

func (s State) groupName(x Row) string {
	code := s.Rows[x.Specialty].Code
	check(code != "", "Сначала укажите код специальности")
	return fmt.Sprintf("%d%s-%s", x.Number, x.Letter, code)
}

func (s State) edit(t *sql.Tx, a Request) {
	k, x := a.ID, a.Row
	old, exists := s.Rows[k]
	if k == "" {
		k = id()
	} else {
		check(exists, "Запись отсутствует")
	}
	if a.Action == "delete" {
		check(exists, "Запись отсутствует")
		delete(s.Rows, k)
	} else {
		check(!exists || old.Kind == x.Kind, "Неверный тип записи")
		x.Name = strings.TrimSpace(x.Name)
		if x.Kind == "specialties" {
			x.Code = strings.TrimSpace(x.Code)
			check(specialtyCode.MatchString(x.Code), "Введите шестизначный код, например 090207 или 09.02.07")
			x.Code = strings.ReplaceAll(x.Code, ".", "")
			for key, y := range s.Rows {
				check(key == k || y.Kind != "specialties" || y.Code != x.Code, "Код специальности уже используется: "+x.Code)
			}
		}
		if x.Kind == "groups" {
			x.Letter = strings.ToLower(strings.TrimSpace(x.Letter))
			check(groupLetter.MatchString(x.Letter), "Введите одну букву или оставьте поле пустым")
			x.Name = s.groupName(x)
		}
		s.Rows[k] = x
		if x.Kind == "specialties" && old.Code != x.Code {
			for key, g := range s.Rows {
				if g.Kind == "groups" && g.Specialty == k {
					g.Name = s.groupName(g)
					s.Rows[key] = g
					exec(t, "update catalog set data=$2 where id=$1", key, encode(g))
				}
			}
		}
	}
	for key, r := range s.Rows {
		s.validateRow(key, r)
	}
	for _, w := range s.Weeks {
		lists := [][]Lesson{w.Draft}
		for _, v := range w.History {
			lists = append(lists, v.Lessons)
		}
		for _, ls := range lists {
			for _, l := range ls {
				check(l.Plan != k && l.Peer != k || exists && a.Action != "delete" && old.Group == x.Group && old.Teacher == x.Teacher && old.Subject == x.Subject && old.Term == x.Term, "План связан с расписанием. Сохраните назначения или архивируйте запись.")
				check(l.Room != k || a.Action != "delete", "Аудитория используется в расписании")
				if old.Kind == "bells" && old.Number == l.Slot {
					check(!x.Archived && a.Action != "delete" && old.Number == x.Number && old.Name == x.Name, "Звонок используется в расписании")
				}
			}
		}
	}
	if a.Action == "delete" {
		exec(t, "delete from catalog where id=$1", k)
	} else {
		exec(t, "insert into catalog values($1,$2,$3) on conflict(id) do update set data=$3", k, x.Kind, encode(x))
	}
}
func (s State) validateRow(k string, x Row) {
	ref := func(key, kind string) Row {
		r := s.Rows[key]
		check(r.Kind == kind, "Отсутствует связанная запись или она используется в «"+x.Name+"». Проверьте связи.")
		return r
	}
	unique := func(test func(Row) bool) {
		for i, y := range s.Rows {
			if i != k && x.Kind == y.Kind {
				check(!test(y), "Дублирование записи: "+y.Name)
			}
		}
	}
	period := func() {
		check(!date(x.Start).After(date(x.End)) && date(x.End).Sub(date(x.Start)) < 740*24*time.Hour, "Проверьте границы периода")
	}
	check(x.Name != "", "Введите название")
	switch x.Kind {
	case "teachers":
		check(x.Category == "Университет" || x.Category == "Штатный", "Выберите категорию")
	case "subjects":
		check(slices.Contains([]string{single, fixed, dynamic}, x.Mode), "Выберите режим")
		if x.Teacher != "" {
			ref(x.Teacher, "teachers")
		}
		if x.PE {
			unique(func(y Row) bool { return y.PE })
		}
	case "specialties":
	case "groups":
		ref(x.Specialty, "specialties")
		if !x.Archived {
			unique(func(y Row) bool { return !y.Archived && strings.EqualFold(x.Name, y.Name) })
		}
		check(x.Size > 0 && x.Number > 0, "Введите численность и курс")
	case "rooms":
		check(x.Size > 0 && x.Type != "", "Укажите тип и вместимость")
	case "years":
		period()
	case "terms":
		period()
		y := ref(x.Year, "years")
		check(x.Start >= y.Start && x.End <= y.End, "Семестр вне учебного года")
	case "calendar":
		period()
		if x.Group != "" {
			ref(x.Group, "groups")
		}
	case "bells":
		_, _, ok := bell(x)
		check(ok, "Формат звонка 08:30–10:10, номер от 1 до 5")
		unique(func(y Row) bool {
			a, b, _ := bell(x)
			c, d, _ := bell(y)
			return x.Number == y.Number || x.Number < y.Number && b > c || x.Number > y.Number && a < d
		})
	case "plans":
		ref(x.Group, "groups")
		ref(x.Teacher, "teachers")
		ref(x.Term, "terms")
		m := ref(x.Subject, "subjects").Mode
		check(x.Hours > 0 && x.Flow >= 0 && x.Practice >= 0 && ((m == single && x.Flow+x.Practice == 0) || (m != single && x.Flow+x.Practice == x.Hours)), "Сверьте часы и формат дисциплины")
		unique(func(y Row) bool { return x.Group == y.Group && x.Term == y.Term && x.Subject == y.Subject })
		for _, f := range []string{single, practice, flow} {
			check(hours(x, f) >= s.done(k, f)*2, "План меньше проведённых часов")
		}
	case "pairs":
		p, q := ref(x.Plan, "plans"), ref(x.Peer, "plans")
		sub := s.Rows[p.Subject]
		check(p.Subject == q.Subject && p.Term == q.Term && p.Group != q.Group && sub.Mode == fixed && p.Flow > 0 && p.Flow == q.Flow && (p.Teacher == q.Teacher || sub.PE), "Нужны разные группы одного семестра, одинаковые предмет и поточные часы, совместимые преподаватели")
		unique(func(y Row) bool {
			return !x.Archived && !y.Archived && (x.Plan == y.Plan || x.Plan == y.Peer || x.Peer == y.Plan || x.Peer == y.Peer)
		})
	case "requirements":
		ref(x.Subject, "subjects")
		if x.Room != "" {
			ref(x.Room, "rooms")
		}
		check(x.Room != "" || x.Type != "", "Укажите тип или кабинет")
	case "availability":
		monday(x.Week)
		ref(x.Teacher, "teachers")
		unique(func(y Row) bool { return x.Teacher == y.Teacher && x.Week == y.Week })
	case "loads":
		monday(x.Week)
		p := ref(x.Plan, "plans")
		check(x.Weekly >= 0 && x.Weekly <= 24 && hours(p, x.Format) > 0, "Проверьте формат и нагрузку")
		unique(func(y Row) bool { return x.Plan == y.Plan && x.Format == y.Format && x.Week == y.Week })
	default:
		panic("Неизвестный справочник")
	}
}
func bell(x Row) (string, string, bool) {
	a, b, ok := strings.Cut(strings.ReplaceAll(x.Name, "-", "–"), "–")
	_, e := time.Parse("15:04", a)
	_, f := time.Parse("15:04", b)
	return a, b, ok && e == nil && f == nil && len(a) == 5 && len(b) == 5 && a < b && x.Number >= 1 && x.Number <= 5
}
func hours(p Row, f string) int {
	switch f {
	case flow:
		return p.Flow
	case practice:
		return p.Practice
	case single:
		return p.Hours - p.Flow - p.Practice
	}
	return 0
}
func (l Lesson) plans() []string {
	if l.Peer != "" {
		return []string{l.Plan, l.Peer}
	}
	return []string{l.Plan}
}
func (s State) done(k, f string) int {
	n := 0
	for _, l := range s.Done {
		if l.Format == f && slices.Contains(l.plans(), k) {
			n++
		}
	}
	return n
}
func (s State) resources(l Lesson) []string {
	a := []string{l.Room}
	for _, k := range l.plans() {
		p := s.Rows[k]
		a = append(a, p.Group)
		if !slices.Contains(a, p.Teacher) {
			a = append(a, p.Teacher)
		}
	}
	return a
}
func slot(d, n int) string { return fmt.Sprintf("%d-%d", d, n-1) }

type Progress struct {
	Remaining, Number int
	Targets           map[string]int
}

func (s *State) progress(w string) {
	monday(w)
	s.Stats = map[string]Progress{}
	e := s.newEngine(w, s.Weeks[w].Saturday)
	for _, k := range e.rows["plans"] {
		p := s.Rows[k]
		start := date(s.Rows[p.Term].Start)
		n := int(date(w).Sub(start).Hours()/24) + ((int(start.Weekday()) + 6) % 7)
		s.Stats[k] = Progress{e.weeks(p, ""), max(0, n/7+1), e.targets(k)}
	}
}
func (s State) copyPlan(t *sql.Tx, a Request) {
	check((a.ID == "") == (a.Kind == ""), "Выберите и группу, и семестр источника")
	var plans []Row
	for _, p := range s.Rows {
		if p.Archived {
			continue
		}

		if a.ID != "" && p.Kind == "plans" && p.Group == a.ID && p.Term == a.Kind {
			plans = append(plans, p)
		}
	}
	if a.ID == "" {
		for k, x := range s.Rows {
			if x.Kind == "subjects" && x.Hours > 0 && x.Teacher != "" && !x.Archived {
				p := Row{Kind: "plans", Subject: k, Teacher: x.Teacher, Hours: x.Hours}
				if x.Mode != single {
					p.Practice = p.Hours
				}
				plans = append(plans, p)
			}
		}
	}
	check(len(plans) > 0, "Нет строк для копирования")
	for _, p := range plans {
		p.Group = a.Row.Group
		p.Term = a.Row.Term
		p.Name = s.Rows[p.Group].Name + " · " + s.Rows[p.Subject].Name + " · " + s.Rows[p.Term].Name
		s.edit(t, Request{Action: "save", Row: p})
	}
}
