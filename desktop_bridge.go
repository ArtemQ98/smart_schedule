//go:build desktop

package main

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type DesktopReply struct {
	Status int
	Body   string
}

type DesktopBridge struct {
	mu     sync.Mutex
	ctx    context.Context
	cookie *http.Cookie
}

func (b *DesktopBridge) Ready() (bool, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return initialized()
}

func (b *DesktopBridge) Setup(pass string, demo bool) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	return setupDesktop(pass, demo)
}

func (b *DesktopBridge) Request(payload string) DesktopReply {
	b.mu.Lock()
	defer b.mu.Unlock()
	// Reuse authorization and business rules without exposing a network listener.
	req := httptest.NewRequest(http.MethodPost, "/api", strings.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	if b.cookie != nil {
		req.AddCookie(b.cookie)
	}
	rec := httptest.NewRecorder()
	api(rec, req)
	res := rec.Result()
	defer res.Body.Close()
	if res.StatusCode >= 200 && res.StatusCode < 300 {
		for _, c := range res.Cookies() {
			if c.Name == "college" {
				b.cookie = c
			}
		}
		if strings.TrimSpace(rec.Body.String()) == "null" {
			b.cookie = nil
		}
	}
	return DesktopReply{res.StatusCode, rec.Body.String()}
}

func (b *DesktopBridge) SaveCSV(name, data string) (bool, error) {
	if b.ctx == nil {
		return false, errors.New("Окно приложения ещё не готово")
	}
	if len(data) > 32<<20 {
		return false, errors.New("Выгрузка слишком большая")
	}
	path, e := wailsRuntime.SaveFileDialog(b.ctx, wailsRuntime.SaveDialogOptions{
		Title:           "Сохранить расписание",
		DefaultFilename: filepath.Base(name),
		Filters:         []wailsRuntime.FileFilter{{DisplayName: "Таблица CSV", Pattern: "*.csv"}},
	})
	if e != nil || path == "" {
		return false, e
	}
	if !strings.EqualFold(filepath.Ext(path), ".csv") {
		return false, errors.New("Выберите имя файла с расширением .csv")
	}
	if e = os.WriteFile(path, []byte(data), 0600); e != nil {
		return false, e
	}
	return true, nil
}

func (b *DesktopBridge) Print() {
	if b.ctx != nil {
		wailsRuntime.WindowPrint(b.ctx)
	}
}
