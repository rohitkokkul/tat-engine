package main

import (
	"fmt"
	"tat-backend/internal/handlers"
	"tat-backend/internal/services"
	"tat-backend/internal/engine"
	"tat-backend/internal/models"
)

func main() {
	handlers.InitDB()
	db := services.ConnectDB()

	var orders []models.Order
	db.Find(&orders)
	fmt.Printf("Total orders in DB: %d\n", len(orders))

	trends := engine.ComputeTrends(orders, "date")
	fmt.Println("\n--- Trends (Daily) ---")
	for _, t := range trends {
		fmt.Printf("Period: %s | Total: %v | In-TAT%%: %.2f%%\n", t["period"], t["total_orders"], t["in_tat_percent"])
	}

	whPerf := engine.ComputeWarehousePerformance(orders)
	fmt.Println("\n--- Warehouse Performance ---")
	for _, w := range whPerf {
		fmt.Printf("WH: %-15s | Total: %3v | Score: %.2f\n", w["warehouse"], w["total_orders"], w["efficiency_score"])
	}
}
