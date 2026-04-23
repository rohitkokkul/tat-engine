package main

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"tat-backend/internal/handlers"
	"tat-backend/internal/services"
)

func main() {
	// Initialize DB
	handlers.InitDB()

	// Path to sample orders
	csvPath := "../sample_orders.csv"
	file, err := os.Open(csvPath)
	if err != nil {
		log.Fatalf("Failed to open %s: %v", csvPath, err)
	}
	defer file.Close()

	fmt.Println("Ingesting sample_orders.csv...")
	result := services.IngestFile(file, filepath.Base(csvPath), false)
	
	fmt.Printf("Status: %v\n", result["status"])
	fmt.Printf("Message: %v\n", result["message"])
	if detail, ok := result["error_detail"]; ok {
		fmt.Printf("Errors: %v\n", detail)
	}
}
