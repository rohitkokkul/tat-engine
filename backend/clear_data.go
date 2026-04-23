package main

import (
	"fmt"
	"log"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

type Order struct{}
type UploadLog struct{}
type WarehouseRiskFlag struct{}

func main() {
	db, err := gorm.Open(sqlite.Open("tat_engine.db"), &gorm.Config{})
	if err != nil {
		log.Fatal("failed to connect database")
	}

	fmt.Println("Clearing operational data...")
	
	db.Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(&Order{})
	db.Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(&UploadLog{})
	db.Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(&WarehouseRiskFlag{})

	fmt.Println("Database cleared successfully.")
}
