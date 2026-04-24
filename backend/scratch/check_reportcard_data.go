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

	fmt.Println("--- Unique Operation Types ---")
	var ops []string
	db.Table("orders").Distinct().Pluck("operation_type", &ops)
	for _, op := range ops {
		fmt.Println(op)
	}

	fmt.Println("\n--- Unique Channels ---")
	var channels []string
	db.Table("orders").Distinct().Pluck("channel", &channels)
	for _, ch := range channels {
		fmt.Println(ch)
	}

	fmt.Println("\n--- Unique Statuses ---")
	var statuses []string
	db.Table("orders").Distinct().Pluck("status", &statuses)
	for _, st := range statuses {
		fmt.Println(st)
	}

	fmt.Println("\n--- User/Warehouse Mappings ---")
	type UserWH struct {
		Username          string
		AssignedWarehouse string
	}
	var users []UserWH
	db.Table("users").Select("username, assigned_warehouse").Scan(&users)
	for _, u := range users {
		fmt.Printf("User: %s -> Warehouse: %s\n", u.Username, u.AssignedWarehouse)
	}
}
