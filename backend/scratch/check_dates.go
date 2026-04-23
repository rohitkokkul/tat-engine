package main

import (
	"fmt"
	"tat-backend/internal/services"
	"tat-backend/internal/models"
)

func main() {
	db := services.ConnectDB()
	var results []struct {
		TatDate string
		Count   int
	}
	db.Model(&models.Order{}).Select("tat_date, count(*) as count").Group("tat_date").Scan(&results)
	
	fmt.Println("Date Distribution:")
	for _, r := range results {
		fmt.Printf("%s: %d\n", r.TatDate, r.Count)
	}
}
