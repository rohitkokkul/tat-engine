package main

import (
	"fmt"
	"log"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func main() {
	db, err := gorm.Open(sqlite.Open("c:\\Users\\rohitk\\Downloads\\tat-engine\\tat-engine\\backend\\tat_engine.db"), &gorm.Config{})
	if err != nil {
		log.Fatal("failed to connect database")
	}

	var orderCount int64
	db.Table("orders").Count(&orderCount)
	fmt.Printf("Total Orders: %d\n", orderCount)

	var whCount int64
	db.Table("orders").Distinct("warehouse").Count(&whCount)
	fmt.Printf("Unique Warehouses: %d\n", whCount)

	var result []map[string]interface{}
	db.Table("orders").
		Select("warehouse, count(*) as total").
		Group("warehouse").
		Scan(&result)
	
	fmt.Println("Warehouse Distribution:")
	for _, r := range result {
		fmt.Printf("- %s: %v\n", r["warehouse"], r["total"])
	}
}
