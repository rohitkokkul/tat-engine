package services

import (
	"tat-backend/internal/models"
	"gorm.io/gorm"
)

func GetRiskOrders(db *gorm.DB, limit int, filters map[string]string) []models.Order {
	var orders []models.Order
	query := db.Model(&models.Order{})

	if w, ok := filters["warehouse"]; ok && w != "" {
		query = query.Where("warehouse = ?", w)
	}
	if c, ok := filters["client"]; ok && c != "" {
		query = query.Where("client = ?", c)
	}

	// Risk orders are defined as those with SlaUtilization >= 0.8
	// or those in RISK/CRITICAL/DELAY zones.
	query.Where("sla_utilization >= ?", 0.8).
		Order("risk_score desc").
		Limit(limit).
		Find(&orders)

	return orders
}
