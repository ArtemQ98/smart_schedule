//go:build !desktop

package main

import (
	"context"
	"database/sql"
	"log"
	"net/http"
	"os"
	"time"

	_ "github.com/lib/pq"
)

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
