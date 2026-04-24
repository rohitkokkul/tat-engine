package main

import (
	"encoding/json"
	"fmt"
	"log"
	"tat-backend/internal/services"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func main() {
	db, err := gorm.Open(sqlite.Open("tat_engine.db"), &gorm.Config{})
	if err != nil {
		log.Fatal(err)
	}

	result := services.FetchKamDashboard(db)
	b, _ := json.MarshalIndent(result, "", "  ")
	fmt.Println(string(b))
}
