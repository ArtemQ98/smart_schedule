package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	process "os/exec"
	"slices"
	"strings"
	"testing"
)

const mondayTest = "2026-12-21"

func fixture() State {
	s := State{Rows: map[string]Row{}, Done: map[string]Lesson{}, Weeks: map[string]Week{}}
	must(json.Unmarshal(seed, &s.Rows))
	s.Rows["room"] = Row{Kind: "rooms", Size: 50}
	s.Rows["term"] = Row{Kind: "terms", Start: mondayTest, End: "2026-12-27"}
	s.Rows["subject"] = Row{Kind: "subjects", Mode: dynamic, PE: true}
	for i, g := range []string{"A", "B", "C"} {
		s.Rows[g] = Row{Kind: "groups", Name: g, Size: 25}
		s.Rows["p"+g] = Row{Kind: "plans", Term: "term", Teacher: []string{"nik", "syc", "mil"}[i], Subject: "subject", Flow: 4, Hours: 4, Group: g}
	}
	return s
}
func TestStreams(t *testing.T) {
	s := fixture()
	s.Rows["closed"] = Row{Kind: "calendar", Start: "2026-12-22", End: "2026-12-25"}
	e := s.newEngine(mondayTest, false)
	ls := e.generate(nil, []string{"A", "B"})
	if len(ls) != 2 || len(s.resources(ls[0])) != 5 {
		t.Fatal(ls)
	}
	if e.minimum(nil) != "" {
		t.Fatal("minimum")
	}
	l := ls[0]
	l.ID = ""
	l.Day = 4
	friday := fixture() // The two-period stream fixture above closes this date.
	l.Slot = 3
	if msg := friday.newEngine(mondayTest, false).valid(l); msg != "" {
		t.Fatalf("Friday 14:00 must be allowed: %s", msg)
	}
	for _, n := range []int{4, 5} {
		l.Slot = n
		if friday.newEngine(mondayTest, false).valid(l) == "" {
			t.Fatalf("Friday slot %d ends after 14:00", n)
		}
	}
	l.Day = 2
	l.Slot = 4
	for _, change := range []struct {
		k string
		x Row
	}{
		{"subject", Row{Kind: "subjects", Mode: dynamic}},
		{"room", Row{Kind: "rooms", Size: 49}},
		{"holiday", Row{Kind: "calendar", Start: "2026-12-23", End: "2026-12-23", Group: "B"}},
	} {
		f := fixture()
		f.Rows[change.k] = change.x
		if f.newEngine(mondayTest, false).valid(l) == "" {
			t.Fatal(change)
		}
	}
	if !slices.Equal(s.newEngine(mondayTest, false).generate(ls, []string{"A"}), ls) {
		t.Fatal("cross-group stream moved")
	}
}
func TestDatabase(t *testing.T) {
	t.Setenv("LOAD_DEMO", "no")
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set TEST_DATABASE_URL")
	}
	var err error
	db, err = sql.Open("postgres", dsn)
	must(err)
	defer db.Close()
	db.SetMaxOpenConns(1)
	name := "test_" + strings.ReplaceAll(id(), "-", "")
	_, err = db.Exec("create schema " + name + ";set search_path to " + name)
	must(err)
	defer db.Exec("drop schema " + name + " cascade")
	t.Setenv("ADMIN_PASSWORD", "test-pass-12345")
	initDB()
	_, err = db.Exec(`insert into catalog values('legacy','specialties','{"Kind":"specialties","Name":"090207"}')`)
	must(err)
	initDB()
	var legacy bool
	must(db.QueryRow("select data->>'Code'='090207' and data->>'Name'='Информационные системы и программирование' from catalog where id='legacy'").Scan(&legacy))
	if !legacy {
		t.Fatal("specialty migration")
	}
	_, err = db.Exec("delete from catalog where id='legacy'")
	must(err)
	var c *http.Cookie
	var s State
	call := func(a Request, status int) {
		if a.Week == "" {
			a.Week = mondayTest
		}
		a.Rev = s.Rev
		r := httptest.NewRequest("POST", "/api", strings.NewReader(encode(a)))
		r.Header.Set("Content-Type", "application/json")
		if c != nil {
			r.AddCookie(c)
		}
		w := httptest.NewRecorder()
		api(w, r)
		if w.Code != status {
			t.Fatalf("%s %s: %d %s", a.Action, a.Row.Kind, w.Code, w.Body.String())
		}
		if status != 200 {
			return
		}
		if a.Action == "login" {
			c = w.Result().Cookies()[0]
		}
		s = State{}
		must(json.Unmarshal(w.Body.Bytes(), &s))
	}
	ok := func(a Request) { call(a, 200) }
	call(Request{Action: "read"}, 401)
	ok(Request{Action: "login", Login: "admin", Password: "test-pass-12345"})
	if len(s.Rows) != 22 {
		t.Fatal("seed", len(s.Rows))
	}
	ok(Request{Action: "user", Login: "office", Password: "test-pass-12345", Active: true, Role: "office"})
	call(Request{Action: "approve"}, 422)
	ok(Request{Action: "login", Login: "office", Password: "test-pass-12345"})
	call(Request{Action: "user", Login: "other", Role: "admin"}, 422)
	add := func(x Row) string {
		ok(Request{Action: "save", Row: x})
		for i, y := range s.Rows {
			if y == x {
				return i
			}
		}
		panic(x)
	}
	call(Request{Action: "save", Row: Row{Kind: "colleges", Name: "Other"}}, 422)
	sp := add(Row{Kind: "specialties", Code: "090207", Name: "Информационные системы и программирование"})
	call(Request{Action: "save", Row: Row{Kind: "specialties", Code: "09.02.07", Name: "Дубликат"}}, 422)
	call(Request{Action: "save", Row: Row{Kind: "specialties", Name: "Без кода"}}, 422)
	g := add(Row{Kind: "groups", Name: "4а-090207", Letter: "а", Size: 25, Specialty: sp, Number: 4})
	call(Request{Action: "save", Row: Row{Kind: "groups", Letter: "А", Number: 4, Size: 20, Specialty: sp}}, 422)
	ok(Request{Action: "save", ID: g, Row: Row{Kind: "groups", Name: "ignored", Letter: "Б", Number: 3, Size: 25, Specialty: sp}})
	if s.Rows[g].Name != "3б-090207" {
		t.Fatal(s.Rows[g])
	}
	ok(Request{Action: "save", ID: sp, Row: Row{Kind: "specialties", Code: "090201", Name: "Проверка"}})
	if s.Rows[g].Name != "3б-090201" {
		t.Fatal(s.Rows[g])
	}
	ok(Request{Action: "save", ID: sp, Row: Row{Kind: "specialties", Code: "09.02.07", Name: "Новое название"}})
	initDB()
	ok(Request{Action: "read"})
	if s.Rows[g].Specialty != sp || s.Rows[sp].Name != "Новое название" || s.Rows[sp].Code != "090207" {
		t.Fatal("specialty update")
	}
	y := add(Row{Kind: "years", Name: "2026", Start: "2026-09-01", End: "2027-06-30"})
	sem := add(Row{Kind: "terms", Name: "1", Year: y, Start: mondayTest, End: day(mondayTest, 125)})
	add(Row{Kind: "rooms", Name: "101", Size: 30, Type: "Обычная"})
	for _, i := range []string{"vor", "aty"} {
		add(Row{Kind: "availability", Teacher: i, Name: i, Slots: s.Rows[i].Slots, Week: mondayTest})
	}
	ok(Request{Action: "copy", Row: Row{Group: g, Term: sem}})
	s.Rev--
	call(Request{Action: "delete", ID: g}, 409)
	s.Rev++
	temp := add(Row{Kind: "teachers", Name: "Temporary", Category: "Штатный"})
	changed := s.Rows[temp]
	changed.Name = "Changed"
	ok(Request{Action: "save", ID: temp, Row: changed})
	if s.Rows[temp].Name != "Changed" {
		t.Fatal("update")
	}
	ok(Request{Action: "delete", ID: temp})
	if _, ok := s.Rows[temp]; ok {
		t.Fatal("delete")
	}
	call(Request{Action: "delete", ID: g}, 422)
	ok(Request{Action: "generate"})
	ls := s.Weeks[mondayTest].Draft
	if len(ls) != 19 {
		t.Fatal("expected 19", len(ls))
	}
	ok(Request{Action: "approve"})
	for range 2 {
		ok(Request{Action: "confirm", ID: ls[0].ID})
	}
	ok(Request{Action: "restore", Index: 0})
	ok(Request{Action: "approve"})
	if len(s.Done) != 1 || len(s.Weeks[mondayTest].History) != 2 {
		t.Fatal(fmt.Sprint(s.Done))
	}

	// A historical published day for the desktop/web journal. Its synthetic
	// lessons are distinct from the current scheduler fixture and each other.
	const oldWeek = "2020-01-06"
	batch := append([]Lesson(nil), ls[:5]...)
	for i := range batch {
		batch[i].ID = fmt.Sprintf("batch-%d", i)
		batch[i].Day, batch[i].Slot = i/4, i%4+1
	}
	history := Week{History: []Version{{Lessons: batch, Actor: "office", At: "2020-01-06T16:30:00+03:00"}}}
	_, err = db.Exec("insert into schedules values($1,$2)", oldWeek, encode(history))
	must(err)
	request := Request{Action: "confirm_day", Week: oldWeek, Date: oldWeek, IDs: []string{"batch-0", "batch-4"}}
	call(request, 422)
	ok(Request{Action: "read", Week: oldWeek})
	if _, done := s.Done["batch-0"]; done {
		t.Fatal("partial batch was saved")
	}
	request.IDs = []string{"batch-0", "batch-0"}
	ok(request)
	ok(request)
	if len(s.Done) != 2 {
		t.Fatalf("expected one confirmation saved by batch, got %d total", len(s.Done))
	}
	if path := os.Getenv("UI_TEST"); path != "" {
		mux := http.NewServeMux()
		mux.HandleFunc("/api", api)
		mux.Handle("/", http.FileServer(http.Dir("dist")))
		server := httptest.NewServer(mux)
		defer server.Close()
		cmd := process.Command("node", path, server.URL)
		out, e := cmd.CombinedOutput()
		t.Log(string(out))
		if e != nil {
			t.Fatal(e)
		}
	}
}

func TestClosedWeek(t *testing.T) {
	s := fixture()
	s.Rows["term"] = Row{Kind: "terms", Start: mondayTest, End: "2027-01-30"}
	s.Rows["off"] = Row{Kind: "calendar", Group: "A", Start: mondayTest, End: day(mondayTest, 6)}
	e := s.newEngine(mondayTest, false)
	if len(e.targets("pA")) != 0 || e.weeks(s.Rows["pB"], "")-e.weeks(s.Rows["pA"], "") != 1 {
		t.Fatal("calendar")
	}
}

func TestCollege(t *testing.T) {
	s := fixture()
	for _, k := range []string{"pA", "pB", "pC"} {
		delete(s.Rows, k)
	}
	for i := range 10 {
		g := fmt.Sprintf("group%d", i)
		s.Rows[g] = Row{Kind: "groups", Name: g, Size: 20}
		s.Rows["room"+g] = Row{Kind: "rooms", Size: 30}
		for j := range 5 {
			teacher := fmt.Sprintf("teacher%d-%d", i, j)
			s.Rows[teacher] = Row{Kind: "teachers", Category: "Штатный"}
			subject := fmt.Sprintf("course%d", j)
			s.Rows[subject] = Row{Kind: "subjects", Mode: single}
			s.Rows[g+subject] = Row{Kind: "plans", Group: g, Term: "term", Subject: subject, Teacher: teacher, Hours: 8 - 2*(j/4)}
		}
	}
	ls := s.newEngine(mondayTest, false).generate(nil, nil)
	if len(ls) != 190 {
		t.Fatal(len(ls))
	}
}

func TestDemoSnapshot(t *testing.T) {
	var snap struct {
		Catalog   map[string]Row
		Schedules map[string]Week
		Confirmed []struct{ Lesson Lesson }
	}
	must(json.Unmarshal([]byte(demoSnapshot), &snap))
	s := State{Rows: snap.Catalog, Weeks: snap.Schedules, Done: map[string]Lesson{}}
	for _, item := range snap.Confirmed {
		s.Done[item.Lesson.ID] = item.Lesson
	}
	n := 0
	for k, r := range s.Rows {
		s.validateRow(k, r)
		if r.Kind == "groups" {
			n++
		}
	}
	if n != 20 || len(s.Done) != 26 || len(s.Weeks["2026-12-14"].Draft) == 0 {
		t.Fatal("incomplete demo")
	}
}
