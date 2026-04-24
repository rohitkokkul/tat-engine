package main

import (
	"log"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func main() {
	db, err := gorm.Open(sqlite.Open("tat_engine.db"), &gorm.Config{})
	if err != nil {
		log.Fatal(err)
	}

	db.Exec("CREATE INDEX IF NOT EXISTS idx_orders_client ON orders(client)")
	db.Exec("CREATE INDEX IF NOT EXISTS idx_orders_warehouse ON orders(warehouse)")
	db.Exec("CREATE INDEX IF NOT EXISTS idx_orders_channel ON orders(channel)")
	db.Exec("CREATE INDEX IF NOT EXISTS idx_orders_tat_date ON orders(tat_date)")
	
	log.Println("Indexes created successfully")
}
