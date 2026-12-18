//go:build desktop

package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	_ "github.com/lib/pq"
)

var portableTables = []struct {
	table, read, write string
	columns            int
}{
	{"accounts", "select login,hash,role,active from accounts", "insert into accounts(login,hash,role,active) values(?1,?2,?3,?4)", 4},
	{"catalog", "select id,kind,data::text from catalog", "insert into catalog values(?1,?2,?3)", 3},
	{"schedules", "select week::text,data::text from schedules", "insert into schedules values(?1,?2)", 2},
	{"confirmed", "select id,week::text,lesson::text,actor,created::text from confirmed", "insert into confirmed(id,week,lesson,actor,created) values(?1,?2,?3,?4,?5)", 5},
	{"occupied", "select week::text,version,day,slot,resource from occupied", "insert into occupied values(?1,?2,?3,?4,?5)", 5},
	{"revision", "select id,n from revision", "insert into revision values(?1,?2)", 2},
}

func importFromPostgres(ctx context.Context, source, target *sql.DB) error {
	in, e := source.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if e != nil {
		return e
	}
	defer in.Rollback()
	out, e := target.BeginTx(ctx, nil)
	if e != nil {
		return e
	}
	defer out.Rollback()
	// Check every target table so the command cannot blend or overwrite datasets.
	for _, table := range portableTables {
		var n int
		if e = out.QueryRowContext(ctx, "select count(*) from "+table.table).Scan(&n); e != nil {
			return e
		}
		if n != 0 {
			return errors.New("Для импорта нужна новая пустая локальная база")
		}
	}
	var initialized bool
	if e = in.QueryRowContext(ctx, "select exists(select 1 from revision where id=1)").Scan(&initialized); e != nil {
		return e
	}
	if !initialized {
		return errors.New("Исходная база не инициализирована")
	}
	for _, table := range portableTables {
		if e = transferTable(ctx, in, out, table.read, table.write, table.columns); e != nil {
			return fmt.Errorf("импорт таблицы %s: %w", table.table, e)
		}
	}
	if e = in.Commit(); e != nil {
		return e
	}
	// Sessions deliberately never leave the original installation.
	return out.Commit()
}

func transferTable(ctx context.Context, in, out *sql.Tx, query, insert string, columns int) error {
	rows, e := in.QueryContext(ctx, query)
	if e != nil {
		return e
	}
	defer rows.Close()
	values := make([]any, columns)
	dest := make([]any, columns)
	for i := range dest {
		dest[i] = &values[i]
	}
	for rows.Next() {
		if e = rows.Scan(dest...); e != nil {
			return e
		}
		if _, e = out.ExecContext(ctx, insert, values...); e != nil {
			return e
		}
	}
	return rows.Err()
}
