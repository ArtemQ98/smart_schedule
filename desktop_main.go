//go:build desktop

package main

import (
	"context"
	"database/sql"
	"embed"
	"flag"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"time"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
)

//go:embed all:dist
var desktopAssets embed.FS

func main() {
	var custom string
	flag.StringVar(&custom, "data-dir", "", "Separate directory for demonstration or testing")
	importLegacy := flag.Bool("import-postgres", false, "Copy a PostgreSQL snapshot into a new local database and exit")
	flag.Parse()
	dir := custom
	if dir == "" {
		config, e := os.UserConfigDir()
		if e != nil {
			log.Fatal(e)
		}
		dir = filepath.Join(config, "SmartSchedule")
	}
	var e error
	dir, e = filepath.Abs(dir)
	if e != nil {
		log.Fatal(e)
	}
	db, e = openDesktopStore(dir)
	if e != nil {
		log.Fatal(e)
	}
	defer db.Close()
	localSQLite = true
	if *importLegacy {
		dsn := os.Getenv("COLLEGE_IMPORT_DSN")
		if dsn == "" {
			log.Fatal("Задайте COLLEGE_IMPORT_DSN для исходной базы")
		}
		source, e := sql.Open("postgres", dsn)
		if e != nil {
			log.Fatal(e)
		}
		defer source.Close()
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
		defer cancel()
		if e = importFromPostgres(ctx, source, db); e != nil {
			log.Fatal(e)
		}
		log.Print("Копия данных сохранена в локальной базе. Исходная база не изменена.")
		return
	}
	b := &DesktopBridge{}
	assets, e := fs.Sub(desktopAssets, "dist")
	if e != nil {
		log.Fatal(e)
	}
	if e = wails.Run(&options.App{
		Title: "Расписание колледжа",
		Width: 1240, Height: 840, MinWidth: 780, MinHeight: 540,
		AssetServer: &assetserver.Options{Assets: assets},
		OnStartup:   func(ctx context.Context) { b.ctx = ctx },
		Bind:        []any{b},
	}); e != nil {
		log.Fatal(e)
	}
}
