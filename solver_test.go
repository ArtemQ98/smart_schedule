package main

import "testing"

func TestGeneratePrefersEndBy1550(t *testing.T) {
	s := fixture()
	s.Rows["term"] = Row{Kind: "terms", Start: "2026-09-07", End: "2026-09-13"}
	s.Rows["subject"] = Row{Kind: "subjects", Mode: single}
	s.Rows["t"] = Row{Kind: "teachers", Category: "Университет"}
	s.Rows["pA"] = Row{Kind: "plans", Term: "term", Teacher: "t", Subject: "subject", Hours: 4, Group: "A"}
	for _, tc := range []struct {
		name, slots string
		late        int
	}{
		{"prefer another day to Monday fifth period", "0-0,0-4,1-1,1-2", 0},
		{"use fifth when necessary", "0-0,0-4", 1},
		{"Friday never uses fifth", "4-0,4-4,2-0,2-1", 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s.Rows["avail"] = Row{Kind: "availability", Teacher: "t", Week: "2026-09-07", Slots: tc.slots}
			e := s.newEngine("2026-09-07", false)
			ls := e.generate(nil, []string{"A"})
			late := 0
			for _, l := range ls {
				if e.lateSlots[l.Slot] {
					late++
				}
				if l.Day == 4 && l.Slot > 3 {
					t.Fatalf("Friday cutoff violated: %+v", l)
				}
			}
			if len(ls) != 2 || late != tc.late || e.minimum([]string{"A"}) != "" {
				t.Fatalf("got %d lessons with %d late, want 2 with %d late: %+v", len(ls), late, tc.late, ls)
			}
		})
	}
}
