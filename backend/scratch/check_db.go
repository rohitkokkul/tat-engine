package main

import (
	"fmt"
	"log"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func main() {
	db, err := gorm.Open(sqlite.Open("tat_engine.db"), &gorm.Config{})
	if err != nil {
		log.Fatal(err)
	}

	var tables []string
	db.Raw("SELECT name FROM sqlite_master WHERE type='table';").Scan(&tables)
	fmt.Printf("Tables: %v\n", tables)

	for _, table := range tables {
		var count int64
		db.Table(table).Count(&count)
		fmt.Printf("Table %s: %d rows\n", table, count)
	}
}
