//go:build desktop

package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func desktopState(t *testing.T, b *DesktopBridge, a Request) State {
	t.Helper()
	r := b.Request(encode(a))
	if r.Status != 200 {
		t.Fatalf("status %d: %s", r.Status, r.Body)
	}
	var s State
	if e := json.Unmarshal([]byte(r.Body), &s); e != nil {
		t.Fatal(e)
	}
	return s
}

func TestDesktopSQLite(t *testing.T) {
	old, oldDialect := db, localSQLite
	t.Cleanup(func() { db, localSQLite = old, oldDialect })
	dir := filepath.Join(t.TempDir(), "Тест расписания")
	var e error
	db, e = openDesktopStore(dir)
	if e != nil {
		t.Fatal(e)
	}
	defer func() { db.Close() }()
	localSQLite = true
	b := &DesktopBridge{}
	if ready, e := b.Ready(); e != nil || ready {
		t.Fatalf("Ready()=%v,%v", ready, e)
	}
	if r := b.Request(encode(Request{})); r.Status != 401 {
		t.Fatal(r)
	}
	if e = b.Setup("short", true); e == nil {
		t.Fatal("short password accepted")
	}
	if e = b.Setup("test-pass-12345", true); e != nil {
		t.Fatal(e)
	}
	if e = b.Setup("another-password", false); e == nil {
		t.Fatal("existing data overwritten")
	}
	s := desktopState(t, b, Request{Action: "login", Login: "office", Password: "test-pass-12345", Week: "2026-12-14"})
	if len(s.Weeks) == 0 || len(s.Done) != 26 || s.Role != "office" {
		t.Fatalf("unexpected demo state: %d weeks %d confirmations, role %q", len(s.Weeks), len(s.Done), s.Role)
	}
	var picked string
	for k, row := range s.Rows {
		if row.Kind == "rooms" {
			picked = k
			break
		}
	}
	room := s.Rows[picked]
	room.Name = "Аудитория после перезапуска"
	s = desktopState(t, b, Request{Action: "save", Rev: s.Rev, ID: picked, Row: room, Week: "2026-12-14"})
	if s.Rows[picked].Name != room.Name {
		t.Fatal("room not changed")
	}
	r := b.Request(encode(Request{Action: "logout"}))
	if r.Status != 200 || b.cookie != nil {
		t.Fatal("logout did not end session")
	}
	if e = db.Close(); e != nil {
		t.Fatal(e)
	}
	db, e = openDesktopStore(dir)
	if e != nil {
		t.Fatal(e)
	}
	s = desktopState(t, &DesktopBridge{}, Request{Action: "login", Login: "office", Password: "test-pass-12345", Week: "2026-12-14"})
	if s.Rows[picked].Name != room.Name || len(s.Done) != 26 {
		t.Fatal("state not persisted")
	}
}

func TestDesktopMigratePostgres(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set TEST_DATABASE_URL for isolated migration test")
	}
	source, e := sql.Open("postgres", dsn)
	if e != nil {
		t.Fatal(e)
	}
	defer source.Close()
	source.SetMaxOpenConns(1)
	name := "test_desktop_" + strings.ToLower(id())
	if _, e = source.Exec("create schema " + name + ";set search_path to " + name); e != nil {
		t.Fatal(e)
	}
	defer source.Exec("drop schema " + name + " cascade")
	old, oldDialect := db, localSQLite
	t.Cleanup(func() { db, localSQLite = old, oldDialect })
	db, localSQLite = source, false
	t.Setenv("LOAD_DEMO", "yes")
	t.Setenv("ADMIN_PASSWORD", "test-pass-12345")
	t.Setenv("DEMO_PASSWORD", "test-pass-12345")
	initDB()
	before := desktopState(t, &DesktopBridge{}, Request{Action: "login", Login: "demo", Password: "test-pass-12345", Week: "2026-12-14"})
	target, e := openDesktopStore(t.TempDir())
	if e != nil {
		t.Fatal(e)
	}
	defer target.Close()
	if e = importFromPostgres(context.Background(), source, target); e != nil {
		t.Fatal(e)
	}
	if e = importFromPostgres(context.Background(), source, target); e == nil {
		t.Fatal("second import overwrote data")
	}
	db, localSQLite = target, true
	var sessions int
	if e = target.QueryRow("select count(*) from sessions").Scan(&sessions); e != nil || sessions != 0 {
		t.Fatal("sessions should not migrate", sessions, e)
	}
	after := desktopState(t, &DesktopBridge{}, Request{Action: "login", Login: "demo", Password: "test-pass-12345", Week: "2026-12-14"})
	if encode(before.Rows) != encode(after.Rows) || encode(before.Weeks) != encode(after.Weeks) || encode(before.Done) != encode(after.Done) || encode(before.Stats) != encode(after.Stats) {
		t.Fatal("catalog, schedule history, completed lessons or accrued hours changed during import")
	}
}
