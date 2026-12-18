//go:build desktop

package main

import (
	"database/sql"
	_ "embed"
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"
)

//go:embed desktop_schema.sql
var desktopSchema string

type demoData struct {
	Catalog   map[string]json.RawMessage `json:"catalog"`
	Schedules map[string]json.RawMessage `json:"schedules"`
	Confirmed []struct {
		ID, Week, Created string
		Lesson            json.RawMessage
	} `json:"confirmed"`
	Occupied []struct {
		Week, Resource     string
		Version, Day, Slot int
	} `json:"occupied"`
}

func openDesktopStore(dir string) (*sql.DB, error) {
	if e := os.MkdirAll(dir, 0700); e != nil {
		return nil, e
	}
	path := filepath.Join(dir, "college.sqlite3")
	file, e := os.OpenFile(path, os.O_CREATE|os.O_RDWR, 0600)
	if e != nil {
		return nil, e
	}
	if e = file.Close(); e != nil {
		return nil, e
	}
	// Set these pragmas on each connection. SQLite remains the only local store.
	u := url.URL{Scheme: "file", Path: filepath.ToSlash(path)}
	if len(u.Path) > 1 && u.Path[1] == ':' {
		u.Path = "/" + u.Path
	}
	u.RawQuery = url.Values{"_pragma": {"foreign_keys(1)", "busy_timeout(5000)"}}.Encode()
	conn, e := sql.Open("sqlite", u.String())
	if e != nil {
		return nil, e
	}
	conn.SetMaxOpenConns(1)
	if _, e = conn.Exec(desktopSchema); e != nil {
		conn.Close()
		return nil, e
	}
	return conn, nil
}

func initialized() (bool, error) {
	var ready bool
	e := db.QueryRow("select exists(select 1 from revision where id=1)").Scan(&ready)
	return ready, e
}

func setupDesktop(pass string, demo bool) (err error) {
	defer func() {
		if v := recover(); v != nil {
			err = fmt.Errorf("%v", v)
		}
	}()
	check(len(pass) >= 10 && len(pass) <= 72, "Пароль от 10 до 72 байт")
	t, e := db.Begin()
	must(e)
	defer t.Rollback()
	var ready bool
	must(t.QueryRow("select exists(select 1 from revision where id=1)").Scan(&ready))
	check(!ready, "Локальная база уже настроена")
	hash := password(pass)
	exec(t, "insert into revision values(1,1)")
	exec(t, "insert into accounts(login,hash,role) values('admin',$1,'admin')", hash)
	exec(t, "insert into accounts(login,hash,role) values('office',$1,'office')", hash)
	if demo {
		initDesktopDemo(t)
	} else {
		initSeed(t)
	}
	must(t.Commit())
	return nil
}

func initDesktopDemo(t *sql.Tx) {
	var d demoData
	must(json.Unmarshal([]byte(demoSnapshot), &d))
	for k, v := range d.Catalog {
		var row Row
		must(json.Unmarshal(v, &row))
		exec(t, "insert into catalog values($1,$2,$3)", k, row.Kind, string(v))
	}
	for k, v := range d.Schedules {
		exec(t, "insert into schedules values($1,$2)", k, string(v))
	}
	for _, x := range d.Confirmed {
		exec(t, "insert into confirmed(id,week,lesson,created) values($1,$2,$3,$4)", x.ID, x.Week, string(x.Lesson), x.Created)
	}
	for _, x := range d.Occupied {
		exec(t, "insert into occupied values($1,$2,$3,$4,$5)", x.Week, x.Version, x.Day, x.Slot, x.Resource)
	}
}
