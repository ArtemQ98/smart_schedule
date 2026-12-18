package main

import (
	"fmt"
	"strings"
	"testing"
	"time"
)

func TestConfirmDay(t *testing.T) {
	s := fixture()
	const week = "2026-12-21"
	loc, err := time.LoadLocation("Europe/Moscow")
	if err != nil {
		t.Fatal(err)
	}
	l := Lesson{ID: "ended", Day: 0, Slot: 1, Plan: "pA"}
	m := Lesson{ID: "ongoing", Day: 0, Slot: 2, Plan: "pA"}
	req := Request{Week: week, Date: week, IDs: []string{l.ID, m.ID}}
	w := Week{History: []Version{{Lessons: []Lesson{l, m}}}}
	end := time.Date(2026, 12, 21, 12, 0, 0, 0, loc)
	reject := func(t *testing.T, w Week, req Request, now time.Time, hint string) {
		t.Helper()
		defer func() {
			if msg := fmt.Sprint(recover()); !strings.Contains(msg, hint) {
				t.Fatalf("want %q, got %q", hint, msg)
			}
		}()
		s.confirmableDay(w, req, now)
	}
	t.Run("unfinished pair is rejected", func(t *testing.T) { reject(t, w, req, end.Add(-time.Minute), "ещё не закончилась") })
	t.Run("changed draft is rejected", func(t *testing.T) {
		m.Slot = 3
		w.Draft = []Lesson{l, m}
		reject(t, w, req, end, "согласуйте изменения")
	})
	t.Run("only selected finished lessons and no duplicates", func(t *testing.T) {
		req.IDs = []string{l.ID, l.ID}
		got := s.confirmableDay(w, req, end)
		if len(got) != 1 || got[0] != l {
			t.Fatal(got)
		}
		s.Done[l.ID] = l
		if got = s.confirmableDay(w, req, end); len(got) != 0 {
			t.Fatal(got)
		}
	})
}
