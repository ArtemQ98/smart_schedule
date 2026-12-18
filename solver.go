package main

import (
	"fmt"
	"math/bits"
	"slices"
	"sort"
	"strings"
	"time"
)

const preferredEnd = "15:50"

type demand struct{ k, f string }
type engine struct {
	State
	week       string
	sat        bool
	days       [6]string
	rows       map[string][]string
	left       map[demand]int
	taken      map[string]bool
	daily      map[string]int
	count      map[demand]int
	lessons    []Lesson
	deadline   time.Time
	expired    bool
	earlyOnly  bool
	lateSlots  [6]bool
	required   map[string][5]bool
	strictDays bool
	reserved   map[demand]int
	cache      map[demand][]choice
}

func (s State) newEngine(w string, sat bool) *engine {
	e := &engine{State: s, week: w, sat: sat, rows: map[string][]string{}, left: map[demand]int{}, taken: map[string]bool{}, daily: map[string]int{}, count: map[demand]int{}}
	e.reserved = map[demand]int{}
	e.cache = map[demand][]choice{}
	// A draft and the active version of the same week describe alternatives.
	// Reserve the larger allocation per plan, never the sum of both.
	for key, x := range s.Weeks {
		if key == w {
			continue
		}
		used := map[demand]int{}
		for _, ls := range [][]Lesson{current(x), x.Draft} {
			counts := map[demand]int{}
			for _, l := range ls {
				if _, ok := s.Done[l.ID]; ok {
					continue
				}
				for _, k := range l.plans() {
					a := demand{k, l.Format}
					counts[a]++
					used[a] = max(used[a], counts[a])
				}
			}
		}
		for a, n := range used {
			e.reserved[a] += n
		}
	}
	for i := range e.days {
		e.days[i] = day(w, i)
	}
	for k, x := range s.Rows {
		if !x.Archived {
			e.rows[x.Kind] = append(e.rows[x.Kind], k)
		}
	}
	for _, keys := range e.rows {
		sort.Strings(keys)
	}
	for _, k := range e.rows["bells"] {
		x := e.Rows[k]
		if _, end, ok := bell(x); ok {
			e.lateSlots[x.Number] = end > preferredEnd
		}
	}
	return e
}
func (e *engine) open(p Row, d string) bool {
	t := e.Rows[p.Term]
	if d < t.Start || d > t.End {
		return false
	}
	for _, k := range e.rows["calendar"] {
		x := e.Rows[k]
		if (x.Group == "" || x.Group == p.Group) && x.Start <= d && d <= x.End {
			return false
		}
	}
	return true
}
func (e *engine) partner(k string) string {
	for _, i := range e.rows["pairs"] {
		x := e.Rows[i]
		if k == x.Plan {
			return x.Peer
		}
		if k == x.Peer {
			return x.Plan
		}
	}
	return ""
}
func (e *engine) weeks(p Row, peer string) int {
	n := 0
	first := e.week
	if start := date(e.Rows[p.Term].Start); start.After(date(first)) {
		first = start.AddDate(0, 0, -((int(start.Weekday()) + 6) % 7)).Format(time.DateOnly)
	}
	for w := first; w <= e.Rows[p.Term].End; w = day(w, 7) {
		for i := 0; i < 6; i++ {
			if i == 5 && !(w == e.week && e.sat || w != e.week && e.Weeks[w].Saturday) {
				continue
			}
			d := day(w, i)
			if e.open(p, d) && (peer == "" || e.open(e.Rows[peer], d)) {
				n++
				break
			}
		}
	}
	return n
}
func (e *engine) targets(k string) map[string]int {
	p := e.Rows[k]
	out := map[string]int{}
	available := func(peer string) bool {
		for i, d := range e.days {
			if (i < 5 || e.sat) && e.open(p, d) && (peer == "" || e.open(e.Rows[peer], d)) {
				return true
			}
		}
		return false
	}
	if !available("") {
		return out
	}
	n := e.weeks(p, "")
	if n == 0 {
		return out
	}
	// Include already taught lessons in this week's target, then subtract
	// them once. Recalculating mid-week must not add replacement lessons.
	taught := map[string]int{}
	for _, l := range current(e.Weeks[e.week]) {
		if _, ok := e.Done[l.ID]; ok && slices.Contains(l.plans(), k) {
			taught[l.Format]++
		}
	}
	remaining := func(f string) int { return max(0, hours(p, f)/2-e.done(k, f)+taught[f]-e.reserved[demand{k, f}]) }
	a, b, c := remaining(flow), remaining(practice), remaining(single)
	ceil := func(v, n int) int { return (v + n - 1) / n }
	out[single] = ceil(c, n)
	if a+b > 0 {
		quota := ceil(a+b, n)
		out[flow] = min(a, (quota*a+(a+b)/2)/(a+b))
		if peer := e.partner(k); peer != "" {
			m := e.weeks(p, peer)
			if !available(peer) {
				out[flow] = 0
			} else if m > 0 {
				out[flow] = ceil(a, m)
			}
		}
		out[practice] = min(b, max(0, quota-out[flow]))
	}
	for _, i := range e.rows["loads"] {
		x := e.Rows[i]
		if x.Plan == k && x.Week == e.week {
			out[x.Format] = x.Weekly
		}
	}
	for f, n := range taught {
		out[f] = max(0, out[f]-n)
	}
	return out
}
func (e *engine) compatible(k, j string) bool {
	p, q := e.Rows[k], e.Rows[j]
	sub := e.Rows[p.Subject]
	return q.Kind == "plans" && p.Group != q.Group && p.Subject == q.Subject && (sub.PE || p.Teacher == q.Teacher) && (sub.Mode == dynamic || sub.Mode == fixed && e.partner(k) == j)
}
func (e *engine) room(l Lesson) bool {
	r := e.Rows[l.Room]
	if r.Kind != "rooms" || r.Archived {
		return false
	}
	size := 0
	for _, k := range l.plans() {
		size += e.Rows[e.Rows[k].Group].Size
	}
	if size > r.Size {
		return false
	}
	restricted := false
	for _, i := range e.rows["requirements"] {
		x := e.Rows[i]
		if x.Subject == e.Rows[l.Plan].Subject && x.Format == l.Format {
			restricted = true
			if (x.Room == "" || x.Room == l.Room) && (x.Type == "" || x.Type == r.Type) {
				return true
			}
		}
	}
	return !restricted
}
func (e *engine) valid(l Lesson) string {
	if l.Day < 0 || l.Day > 5 || l.Day == 5 && !e.sat {
		return "День закрыт"
	}
	found := false
	for _, i := range e.rows["bells"] {
		x := e.Rows[i]
		if x.Number == l.Slot {
			_, end, _ := bell(x)
			found = l.Day != 4 || end <= "14:00"
		}
	}
	if !found {
		return "Проверьте звонки и ограничение пятницы"
	}
	if l.Format == flow && !e.compatible(l.Plan, l.Peer) || l.Format != flow && l.Peer != "" {
		return "Несовместимый состав потока"
	}
	if !e.room(l) {
		return "Аудитория не подходит по типу или вместимости"
	}
	key := slot(l.Day, l.Slot)
	d := e.days[l.Day]
	for _, r := range e.resources(l) {
		if e.taken[key+r] {
			return "Занято: " + e.Rows[r].Name
		}
	}
	for _, k := range l.plans() {
		p := e.Rows[k]
		t := e.Rows[p.Teacher]
		if p.Kind != "plans" || p.Archived || t.Archived || e.Rows[p.Subject].Archived || e.Rows[p.Group].Archived || e.Rows[p.Term].Archived || !e.open(p, d) {
			return "План недоступен на эту дату"
		}
		if e.count[demand{k, l.Format}]+e.reserved[demand{k, l.Format}]+e.done(k, l.Format) >= hours(p, l.Format)/2 {
			return "Нет свободных часов этого формата"
		}
		if e.daily[d+p.Group] >= 4 || e.daily[d+p.Group+p.Subject] >= 2 {
			return "Превышен дневной лимит"
		}
		if t.Category == "Университет" {
			available := false
			for _, i := range e.rows["availability"] {
				x := e.Rows[i]
				if x.Teacher == p.Teacher && x.Week == e.week {
					available = slices.Contains(strings.Split(x.Slots, ","), key)
				}
			}
			if !available {
				return "Недоступен преподаватель: " + t.Name
			}
		}
	}
	return ""
}
func (e *engine) mark(l Lesson, n int) {
	d := e.days[l.Day]
	for _, r := range e.resources(l) {
		e.taken[slot(l.Day, l.Slot)+r] = n > 0
	}
	for _, k := range l.plans() {
		p := e.Rows[k]
		e.daily[d+p.Group] += n
		e.daily[d+p.Group+p.Subject] += n
		if _, done := e.Done[l.ID]; !done {
			e.count[demand{k, l.Format}] += n
		}
	}
	if n == 1 {
		e.lessons = append(e.lessons, l)
	} else {
		e.lessons = e.lessons[:len(e.lessons)-1]
	}
}
func (e *engine) minimum(groups []string) string {
	for _, g := range e.rows["groups"] {
		if len(groups) > 0 && !slices.Contains(groups, g) {
			continue
		}
		for _, d := range e.days {
			if e.daily[d+g] == 1 {
				return e.Rows[g].Name + " · " + d + ": осталась одна пара"
			}
		}
	}
	return ""
}

// Calendar closures and days outside a group's active term are not учебные дни.
func (e *engine) teachingDays(groups []string) map[string][5]bool {
	out := map[string][5]bool{}
	for _, k := range e.rows["plans"] {
		p := e.Rows[k]
		if e.Rows[p.Group].Archived || e.Rows[p.Term].Archived || len(groups) > 0 && !slices.Contains(groups, p.Group) {
			continue
		}
		days := out[p.Group]
		for d := range days {
			days[d] = days[d] || e.open(p, e.days[d])
		}
		out[p.Group] = days
	}
	return out
}

func (e *engine) weekdayProblem(required map[string][5]bool) string {
	for _, g := range e.rows["groups"] {
		for d, open := range required[g] {
			if open && e.daily[e.days[d]+g] < 2 {
				return fmt.Sprintf("%s · %s: нужно минимум две пары в учебный день", e.Rows[g].Name, e.days[d])
			}
		}
	}
	return ""
}

func (e *engine) remainingForWeekdays(g string, days [5]bool) int {
	n := 0
	for d, open := range days {
		if open {
			n += max(0, 2-e.daily[e.days[d]+g])
		}
	}
	return n
}

type choice struct {
	Lesson
	score int
}

func (e *engine) options(a demand) []choice {
	peers := []string{""}
	if a.f == flow {
		peers = nil
		for b, n := range e.left {
			if n > 0 && b.f == flow && e.compatible(a.k, b.k) {
				peers = append(peers, b.k)
			}
		}
	}
	var out []choice
	for _, j := range peers {
		for d := 0; d < 6; d++ {
			for n := 1; n <= 5; n++ {
				l := Lesson{Plan: a.k, Peer: j, Day: d, Slot: n, Format: a.f}
				for _, r := range e.rows["rooms"] {
					l.Room = r
					if !e.room(l) {
						continue
					}
					if msg := e.valid(l); msg != "" {
						if strings.HasPrefix(msg, "Занято:") {
							continue
						}
						break
					}
					score := n
					if e.lateSlots[n] {
						score += 1000
					}
					for _, k := range l.plans() {
						p := e.Rows[k]
						v := e.daily[e.days[d]+p.Group]
						if v == 1 {
							score -= 40
						} else if v == 2 {
							score -= 20
						} else if v == 3 {
							score -= 10
						}
						if d == 5 {
							score += 18
						}
						if e.taken[slot(d, n-1)+p.Teacher] || e.taken[slot(d, n+1)+p.Teacher] {
							score -= 2
						}
					}
					out = append(out, choice{l, score})
				}
			}
		}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].score < out[j].score })
	return out
}

// Cache candidates against immutable bookings. Each branch rechecks only
// mutable occupancy, daily limits and remaining demand.
func (e *engine) possible(l Lesson) bool {
	if e.earlyOnly && e.lateSlots[l.Slot] {
		return false
	}
	if l.Peer != "" && e.left[demand{l.Peer, flow}] < 1 {
		return false
	}
	key := slot(l.Day, l.Slot)
	if e.taken[key+l.Room] {
		return false
	}
	d := e.days[l.Day]
	for _, k := range l.plans() {
		p := e.Rows[k]
		if e.taken[key+p.Teacher] || e.taken[key+p.Group] || e.daily[d+p.Group] >= 4 || e.daily[d+p.Group+p.Subject] >= 2 {
			return false
		}
	}
	return true
}
func (e *engine) search(groups []string) bool {
	if time.Now().After(e.deadline) {
		e.expired = true
		return false
	}
	if e.strictDays {
		remaining := map[string]int{}
		for a, n := range e.left {
			remaining[e.Rows[a.k].Group] += n
		}
		for g, days := range e.required {
			if remaining[g] < e.remainingForWeekdays(g, days) {
				return false
			}
		}
	}
	var best []choice
	bestN := 1
	for a, n := range e.left {
		if n <= 0 {
			continue
		}
		count := 0
		for _, c := range e.cache[a] {
			if e.possible(c.Lesson) {
				count++
				if best != nil && count*bestN >= len(best)*n {
					break
				}
			}
		}
		if count == 0 {
			return false
		}
		if best == nil || count*bestN < len(best)*n {
			best = best[:0]
			bestN = n
			for _, c := range e.cache[a] {
				if e.possible(c.Lesson) {
					best = append(best, c)
				}
			}
		}
	}
	for i, c := range best {
		for _, k := range c.plans() {
			p := e.Rows[k]
			n := e.daily[e.days[c.Day]+p.Group]
			best[i].score -= []int{0, 40, 20, 10}[n]
			if e.strictDays && c.Day < 5 && e.required[p.Group][c.Day] && n < 2 {
				best[i].score -= 150
			}
			if e.taken[slot(c.Day, c.Slot-1)+p.Teacher] || e.taken[slot(c.Day, c.Slot+1)+p.Teacher] {
				best[i].score -= 2
			}
		}
	}
	sort.SliceStable(best, func(i, j int) bool { return best[i].score < best[j].score })
	if best == nil {
		return e.minimum(groups) == "" && (!e.strictDays || e.weekdayProblem(e.required) == "")
	}
	for _, c := range best {
		l := c.Lesson
		for _, k := range l.plans() {
			e.left[demand{k, l.Format}]--
		}
		e.mark(l, 1)
		if e.search(groups) {
			return true
		}
		e.mark(l, -1)
		for _, k := range l.plans() {
			e.left[demand{k, l.Format}]++
		}
		if e.expired {
			return false
		}
	}
	return false
}
func (e *engine) generate(base []Lesson, groups []string) []Lesson {
	selected := func(k string) bool { return len(groups) == 0 || slices.Contains(groups, e.Rows[k].Group) }
	for _, l := range base {
		_, done := e.Done[l.ID]
		if done || !selected(l.Plan) || l.Peer != "" && !selected(l.Peer) {
			e.mark(l, 1)
		}
	}
	total := 0
	for _, k := range e.rows["plans"] {
		if !selected(k) {
			continue
		}
		for f, n := range e.targets(k) {
			a := demand{k, f}
			e.left[a] = max(0, n-e.count[a])
			total += e.left[a]
		}
	}
	e.required = e.teachingDays(groups)
	loads := map[string]int{}
	for a, n := range e.left {
		loads[e.Rows[a.k].Group] += n
	}
	for _, g := range e.rows["groups"] {
		n := e.remainingForWeekdays(g, e.required[g])
		check(loads[g] >= n, fmt.Sprintf("%s: на неделю осталось %d пар, а для заполнения всех учебных дней нужно ещё минимум %d. Проверьте часы и недельную нагрузку.", e.Rows[g].Name, loads[g], n))
	}
	check(total > 0 || len(e.lessons) > 0, "Нет нагрузки. Проверьте семестр, календарь и часы.")
	for g, n := range loads {
		capacity := 0
		for i, d := range e.days {
			if i == 5 && !e.sat {
				continue
			}
			slots := 0
			for _, b := range e.rows["bells"] {
				_, end, _ := bell(e.Rows[b])
				if i != 4 || end <= "14:00" {
					slots++
				}
			}
			capacity += min(4, slots) - e.daily[d+g]
		}
		check(n <= capacity, fmt.Sprintf("%s: нужно %d пар, свободно не более %d", e.Rows[g].Name, n, capacity))
	}
	for a, n := range e.left {
		if n <= 0 {
			continue
		}
		p := e.Rows[a.k]
		label := e.Rows[p.Group].Name + " · " + e.Rows[p.Subject].Name + " · " + a.f
		check(n+e.count[a]+e.reserved[a]+e.done(a.k, a.f) <= hours(p, a.f)/2, label+": недостаточно свободных часов")
		e.cache[a] = e.options(a)
		check(len(e.cache[a]) > 0, label+": нет вариантов. Проверьте доступность, состав потока и аудитории.")
	}
	// An upper bound from distinct group slots catches unavailable days
	// before search. This is diagnostic only; search checks all collisions.
	slots := map[string][5]uint8{}
	for _, choices := range e.cache {
		for _, c := range choices {
			if c.Day >= 5 {
				continue
			}
			for _, k := range c.plans() {
				g := e.Rows[k].Group
				days := slots[g]
				days[c.Day] |= 1 << (c.Slot - 1)
				slots[g] = days
			}
		}
	}
	for _, g := range e.rows["groups"] {
		for d, open := range e.required[g] {
			if open {
				n := bits.OnesCount8(slots[g][d]) + e.daily[e.days[d]+g]
				check(n >= 2, fmt.Sprintf("%s · %s: меньше двух допустимых слотов. Проверьте доступность преподавателей, подходящие аудитории и звонки.", e.Rows[g].Name, e.days[d]))
			}
		}
	}
	// A low slot score alone doesn't prevent a late lesson from being used
	// to complete a partially filled day. Try a complete early schedule
	// first, preserving immutable lessons, and give the fallback its own budget.
	earlyPossible, hasLate := true, false
	for _, choices := range e.cache {
		early := false
		for _, c := range choices {
			if e.lateSlots[c.Slot] {
				hasLate = true
			} else {
				early = true
			}
		}
		earlyPossible = earlyPossible && early
	}
	attempt := func(early bool, budget time.Duration) bool {
		e.earlyOnly, e.expired = early, false
		e.deadline = time.Now().Add(budget)
		return e.search(groups)
	}
	locked := len(e.lessons)
	found := false
	if earlyPossible && hasLate {
		found = attempt(true, 1500*time.Millisecond)
	}
	if !found {
		found = attempt(false, 6*time.Second)
		check(!e.expired, "Лимит поиска исчерпан. Попробуйте частичный расчёт или измените ограничения.")
	}
	check(found, fmt.Sprintf("Не удалось разместить нагрузку (%d пар групп). Проверьте доступность, аудитории, потоки и дневные лимиты.", total))
	e.improveFriday(locked, groups)
	e.fillWeekdays(locked, groups)
	if why := e.weekdayProblem(e.required); why != "" {
		// Local rearrangement did not suffice. Re-run the search with hard
		// weekdays; failed searches restore all locked bookings and demand.
		for len(e.lessons) > locked {
			l := e.lessons[len(e.lessons)-1]
			e.mark(l, -1)
			for _, k := range l.plans() {
				e.left[demand{k, l.Format}]++
			}
		}
		e.strictDays = true
		found = earlyPossible && attempt(true, 1500*time.Millisecond)
		if !found {
			found = attempt(false, 6*time.Second)
		}
		if e.expired {
			panic("Не удалось проверить все учебные дни за отведённое время. " + why + ". Черновик не изменён.")
		}
		check(found, "Не удаётся заполнить все учебные дни. "+why+". Проверьте нагрузку, доступность преподавателей и аудитории.")
		e.improveFriday(locked, groups)
	}
	check(e.weekdayProblem(e.required) == "", e.weekdayProblem(e.required))
	for i := range e.lessons {
		if e.lessons[i].ID == "" {
			e.lessons[i].ID = id()
		}
	}
	return e.lessons
}

// Place two or three lessons into a day as a batch, so neither the
// destination nor a previously covered required day is left with one.
func (e *engine) moveToDay(locked int, groups []string, g string, dest, target int, deadline time.Time) bool {
	n := e.daily[e.days[dest]+g]
	if n >= target {
		return true
	}
	before := map[string]int{}
	for group, days := range e.required {
		for day, open := range days {
			if open {
				key := e.days[day] + group
				before[key] = min(2, e.daily[key])
			}
		}
	}
	var candidates []Lesson
	for _, l := range e.lessons[locked:] {
		if l.Day == dest || l.Day == 4 || !(e.Rows[l.Plan].Group == g || l.Peer != "" && e.Rows[l.Peer].Group == g) {
			continue
		}
		for _, c := range e.cache[demand{l.Plan, l.Format}] {
			if c.Day == dest && c.Peer == l.Peer && (!e.earlyOnly || !e.lateSlots[c.Slot]) {
				candidates = append(candidates, l)
				break
			}
		}
	}
	take := func(l Lesson) {
		i := slices.Index(e.lessons[locked:], l)
		check(i >= 0, "Не удалось восстановить занятие при расчёте")
		last := len(e.lessons) - 1
		e.lessons[locked+i], e.lessons[last] = e.lessons[last], e.lessons[locked+i]
		e.mark(l, -1)
	}
	var move func(start, todo int) bool
	move = func(start, todo int) bool {
		if todo == 0 {
			for key, prev := range before {
				if e.daily[key] < prev {
					return false
				}
			}
			return e.minimum(groups) == ""
		}
		for i := start; i <= len(candidates)-todo; i++ {
			if time.Now().After(deadline) {
				return false
			}
			old := candidates[i]
			take(old)
			for _, c := range e.cache[demand{old.Plan, old.Format}] {
				if c.Day != dest || c.Peer != old.Peer || e.earlyOnly && e.lateSlots[c.Slot] || e.valid(c.Lesson) != "" {
					continue
				}
				l := c.Lesson
				l.ID = old.ID
				e.mark(l, 1)
				if move(i+1, todo-1) {
					return true
				}
				take(l)
			}
			e.mark(old, 1)
		}
		return false
	}
	return move(0, target-n)
}

func (e *engine) improveFriday(locked int, groups []string) {
	deadline := time.Now().Add(1500 * time.Millisecond)
	for _, target := range []int{3, 2} {
		for _, g := range e.rows["groups"] {
			if time.Now().After(deadline) {
				return
			}
			if !e.required[g][4] {
				continue
			}
			e.moveToDay(locked, groups, g, 4, target, time.Now().Add(25*time.Millisecond))
		}
	}
}

func (e *engine) fillWeekdays(locked int, groups []string) {
	deadline := time.Now().Add(1500 * time.Millisecond)
	for _, g := range e.rows["groups"] {
		for d, open := range e.required[g] {
			if time.Now().After(deadline) {
				return
			}
			if open && e.daily[e.days[d]+g] < 2 {
				e.moveToDay(locked, groups, g, d, 2, time.Now().Add(35*time.Millisecond))
			}
		}
	}
}
