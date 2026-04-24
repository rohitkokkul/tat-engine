package main

import (
	"fmt"
	"tat-backend/internal/handlers"
	"tat-backend/internal/services"
)

func main() {
	handlers.InitDB()
	db := handlers.DB

	filters := make(map[string]string)
	results := services.FetchWarehousePerformance(db, filters)

	fmt.Printf("Total results: %d\n", len(results))
	totalOrders := 0
	for _, r := range results {
		orders := int(r["total_orders"].(int64))
		fmt.Printf("- %s: %d orders\n", r["warehouse"], orders)
		totalOrders += orders
	}
	fmt.Printf("Sum of all orders in aggregation: %d\n", totalOrders)
}
