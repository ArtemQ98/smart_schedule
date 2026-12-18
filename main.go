package main

import (
	"context"
	"crypto/rand"
	"database/sql"
	_ "embed"
	"encoding/json"
	"fmt"
	_ "github.com/lib/pq"
	"golang.org/x/crypto/bcrypt"
	"log"
	"net/http"
	"os"
	"strings"
	"time"
	_ "time/tzdata"
)

//go:embed schema.sql
var schema string

//go:embed seed.json
var seed []byte
var db *sql.DB

type Row struct {
	Kind, Name, Code, Letter, Category, Slots, Teacher, Mode, Specialty, Year, Start, End, Group, Term, Subject, Type, Room, Plan, Peer, Week, Format string
	Number, Size, Hours, Weekly, Flow, Practice                                                                                                       int
	PE, Archived                                                                                                                                      bool
}
type Lesson struct {
	ID, Plan, Peer, Room, Format string
	Day, Slot                    int
}
type Version struct {
	Lessons   []Lesson
	Actor, At string
	Saturday  bool
}
type Week struct {
	Draft     []Lesson
	History   []Version
	Saturday  bool
	Generated string
}
type State struct {
	Stats       map[string]Progress
	Rev         int
	Rows        map[string]Row
	Weeks       map[string]Week
	Done        map[string]Lesson
	Users       []User
	Login, Role string
}
type User struct {
	Login, Role string
	Active      bool
}
type Request struct {
	Action, Login, Password, Role, ID, Week, Kind string
	Rev, Index                                    int
	Active, Saturday                              bool
	Row                                           Row
	Lesson                                        Lesson
	Groups                                        []string
	Date                                          string
	IDs                                           []string
}

func must(e error) {
	if e != nil {
		panic(e)
	}
}
func check(ok bool, msg string) {
	if !ok {
		panic(msg)
	}
}
func id() string                         { return rand.Text() }
func encode(v any) string                { b, e := json.Marshal(v); must(e); return string(b) }
func exec(t *sql.Tx, q string, a ...any) { _, e := t.Exec(q, a...); must(e) }
func password(p string) string {
	check(len(p) >= 10 && len(p) <= 72, "Пароль от 10 до 72 байт")
	h, e := bcrypt.GenerateFromPassword([]byte(p), bcrypt.DefaultCost)
	must(e)
	return string(h)
}

//go:embed demo.json
var demoSnapshot string

func initDemo(t *sql.Tx) {
	exec(t, "insert into accounts(login,hash,role) values('demo',$1,'office')", password(os.Getenv("DEMO_PASSWORD")))
	exec(t, `insert into catalog select key,value->>'Kind',value from jsonb_each($1::jsonb->'catalog')`, demoSnapshot)
	exec(t, `insert into schedules select key::date,value from jsonb_each($1::jsonb->'schedules')`, demoSnapshot)
	exec(t, `insert into confirmed(id,week,lesson,created) select * from jsonb_to_recordset($1::jsonb->'confirmed') as r(id text,week date,lesson jsonb,created timestamptz)`, demoSnapshot)
	exec(t, `insert into occupied select * from jsonb_populate_recordset(null::occupied,$1::jsonb->'occupied')`, demoSnapshot)
}

func initDB() {
	t, e := db.Begin()
	must(e)
	defer t.Rollback()
	exec(t, schema)
	var n int
	must(t.QueryRow("select count(*) from revision").Scan(&n))
	if n == 0 {
		exec(t, "insert into revision values(1,1)")
		exec(t, "insert into accounts(login,hash,role) values('admin',$1,'admin')", password(os.Getenv("ADMIN_PASSWORD")))
		if os.Getenv("LOAD_DEMO") == "yes" {
			initDemo(t)
		} else {
			var rows map[string]Row
			must(json.Unmarshal(seed, &rows))
			for k, v := range rows {
				exec(t, "insert into catalog values($1,$2,$3)", k, v.Kind, encode(v))
			}
		}
	}
	must(t.Commit())
}
func load(t *sql.Tx, s *State) {
	s.Rows = map[string]Row{}
	s.Weeks = map[string]Week{}
	s.Done = map[string]Lesson{}
	for _, q := range []string{"select id,data from catalog where kind <> 'colleges'", "select to_char(week,'YYYY-MM-DD'),data from schedules", "select id,lesson from confirmed"} {
		r, e := t.Query(q)
		must(e)
		defer r.Close()
		for r.Next() {
			var k string
			var b []byte
			must(r.Scan(&k, &b))
			switch {
			case strings.Contains(q, "catalog"):
				var x Row
				must(json.Unmarshal(b, &x))
				s.Rows[k] = x
			case strings.Contains(q, "schedules"):
				var w Week
				must(json.Unmarshal(b, &w))
				s.Weeks[k] = w
			default:
				var l Lesson
				must(json.Unmarshal(b, &l))
				s.Done[k] = l
			}
		}
		must(r.Err())
	}
	if s.Role == "admin" {
		r, e := t.Query("select login,role,active from accounts order by login")
		must(e)
		defer r.Close()
		for r.Next() {
			var u User
			must(r.Scan(&u.Login, &u.Role, &u.Active))
			s.Users = append(s.Users, u)
		}
		must(r.Err())
	}
}
func api(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	defer func() {
		if v := recover(); v != nil {
			if m, ok := v.(string); ok {
				http.Error(w, m, 422)
			} else {
				log.Print(v)
				http.Error(w, "Ошибка сервера", 500)
			}
		}
	}()
	check(r.Method == "POST" && r.Header.Get("Content-Type") == "application/json", "Ожидается JSON")
	var a Request
	check(json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&a) == nil, "Ошибка формата")
	t, e := db.BeginTx(r.Context(), nil)
	must(e)
	defer t.Rollback()
	cookie, _ := r.Cookie("college")
	if a.Action == "login" {
		var h string
		e = t.QueryRow("select hash from accounts where login=$1 and active", a.Login).Scan(&h)
		if e != nil || bcrypt.CompareHashAndPassword([]byte(h), []byte(a.Password)) != nil {
			http.Error(w, "Неверный логин или пароль", 401)
			return
		}
		cookie = &http.Cookie{Name: "college", Value: id(), Path: "/", HttpOnly: true, Secure: r.TLS != nil, SameSite: http.SameSiteStrictMode, MaxAge: 28800}
		exec(t, "delete from sessions where expires<now()")
		exec(t, "insert into sessions values($1,$2,now()+interval '8 hours')", cookie.Value, a.Login)
		http.SetCookie(w, cookie)
		a.Action = "read"
	}
	var s State
	lock := " for update"
	if a.Action == "read" {
		lock = " for share"
	}
	must(t.QueryRow("select n from revision where id=1" + lock).Scan(&s.Rev))
	if cookie == nil || t.QueryRow("select login,role from sessions join accounts using(login) where active and token=$1 and expires>now()", cookie.Value).Scan(&s.Login, &s.Role) != nil {
		http.Error(w, "Войдите в систему", 401)
		return
	}
	if a.Action == "logout" {
		exec(t, "delete from sessions where token=$1", cookie.Value)
		must(t.Commit())
		fmt.Fprint(w, "null")
		return
	}
	if a.Action != "read" {
		if a.Rev != s.Rev {
			http.Error(w, "Данные изменились. Обновите страницу перед повторной правкой.", 409)
			return
		}
		if a.Action == "user" {
			check(s.Role == "admin" && a.Login != "" && a.Login != s.Login && (a.Role == "admin" || a.Role == "office"), "Нельзя изменить эту учётную запись")
			if a.Password != "" {
				exec(t, "insert into accounts values($1,$2,$3,$4) on conflict(login) do update set hash=$2,role=$3,active=$4", a.Login, password(a.Password), a.Role, a.Active)
			} else {
				var found bool
				must(t.QueryRow("select exists(select from accounts where login=$1)", a.Login).Scan(&found))
				check(found, "Задайте пароль")
				exec(t, "update accounts set role=$2,active=$3 where login=$1", a.Login, a.Role, a.Active)
			}
			exec(t, "delete from sessions where login=$1", a.Login)
		} else {
			check(s.Role == "office" || a.Action == "save" || a.Action == "delete", "Действие доступно учебной части")
			load(t, &s)
			if a.Action == "copy" {
				s.copyPlan(t, a)
			} else if a.Action == "save" || a.Action == "delete" {
				s.edit(t, a)
			} else {
				s.schedule(t, a)
			}
		}
		exec(t, "update revision set n=n+1")
		s.Rev++
		s.Users = nil
	}
	load(t, &s)
	if a.Week != "" {
		s.progress(a.Week)
	}
	must(t.Commit())
	w.Header().Set("Content-Type", "application/json")
	must(json.NewEncoder(w).Encode(s))
}
func main() {
	var e error
	db, e = sql.Open("postgres", os.Getenv("DATABASE_URL"))
	must(e)
	initDB()
	m := http.NewServeMux()
	m.HandleFunc("/api", api)
	m.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if db.PingContext(ctx) != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusOK)
	})
	m.Handle("/", http.FileServer(http.Dir("dist")))
	addr := os.Getenv("ADDR")
	if addr == "" {
		addr = "127.0.0.1:8080"
	}
	srv := http.Server{Addr: addr, Handler: http.NewCrossOriginProtection().Handler(m), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 45 * time.Second, IdleTimeout: 60 * time.Second}
	log.Print(addr)
	if os.Getenv("TLS_CERT") != "" {
		log.Fatal(srv.ListenAndServeTLS(os.Getenv("TLS_CERT"), os.Getenv("TLS_KEY")))
	}
	log.Fatal(srv.ListenAndServe())
}
