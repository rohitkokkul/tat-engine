package main

import (
	"fmt"
	"tat-backend/internal/services"
	"tat-backend/internal/models"
	"gorm.io/gorm"
)

func main() {
	db := services.ConnectDB()
	
	fmt.Println("Wiping existing orders and upload logs...")
	db.Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(&models.Order{})
	db.Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(&models.UploadLog{})
	db.Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(&models.WarehouseRiskFlag{})
	
	fmt.Println("Cleanup complete. Please re-upload your Excel/CSV files.")
}
