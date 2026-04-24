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

	var count int64
	db.Table("orders").Where("remarks LIKE ?", "%RTO%").Count(&count)
	fmt.Printf("RTO Keywords in Remarks: %d\n", count)

	db.Table("orders").Where("remarks LIKE ?", "%Inward%").Count(&count)
	fmt.Printf("Inward Keywords in Remarks: %d\n", count)

	db.Table("orders").Where("channel LIKE ?", "%RTO%").Count(&count)
	fmt.Printf("RTO Keywords in Channel: %d\n", count)

	db.Table("orders").Where("channel LIKE ?", "%INWARD%").Count(&count)
	fmt.Printf("Inward Keywords in Channel: %d\n", count)

	db.Table("orders").Where("operation_type LIKE ?", "%INWARD%").Count(&count)
	fmt.Printf("Inward Keywords in OperationType: %d\n", count)
}
