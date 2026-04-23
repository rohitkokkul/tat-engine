package services

import (
	"tat-backend/internal/models"
	"strings"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func applyMultiFilter(query *gorm.DB, col string, val string) *gorm.DB {
	if val == "" { return query }
	vals := strings.Split(val, ",")
	if len(vals) > 1 {
		return query.Where(col+" IN ?", vals)
	}
	return query.Where(col+" = ?", val)
}

func ConnectDB() *gorm.DB {
	db, err := gorm.Open(sqlite.Open("tat_engine.db"), &gorm.Config{})
	if err != nil {
		panic("failed to connect database")
	}
	sqlDB, err := db.DB()
	if err != nil {
		panic("failed to get sqlDB")
	}
	sqlDB.SetMaxIdleConns(10)
	return db
}

func FetchOrders(db *gorm.DB, filters map[string]string) []models.Order {
	var orders []models.Order
	query := db.Model(&models.Order{})

	query = applyMultiFilter(query, "warehouse", filters["warehouse"])
	query = applyMultiFilter(query, "client", filters["client"])
	query = applyMultiFilter(query, "channel", filters["channel"])
	query = applyMultiFilter(query, "operation_type", filters["operation_type"])
	
	if df, ok := filters["date_from"]; ok && df != "" {
		query = query.Where("tat_date >= ?", df+" 00:00:00")
	}
	if dt, ok := filters["date_to"]; ok && dt != "" {
		query = query.Where("tat_date <= ?", dt+" 23:59:59")
	}

	query = applyMultiFilter(query, "status", filters["status"])

	query.Find(&orders)
	return orders
}

func GetFilters(db *gorm.DB, filters map[string]string) map[string][]string {
	var warehouses, clients, channels, ops, statuses []string

	// For each filter, we get the distinct values based on OTHER filters
	getDim := func(col string, excludeCol string) []string {
		var res []string
		q := db.Model(&models.Order{})
		for k, v := range filters {
			if k != excludeCol && v != "" {
				if k == "date_from" { q = q.Where("tat_date >= ?", v+" 00:00:00")
				} else if k == "date_to" { q = q.Where("tat_date <= ?", v+" 23:59:59")
				} else {
					vals := strings.Split(v, ",")
					if len(vals) > 1 { q = q.Where(k+" IN ?", vals) } else { q = q.Where(k+" = ?", v) }
				}
			}
		}
		q.Distinct().Pluck(col, &res)
		return res
	}

	warehouses = getDim("warehouse", "warehouse")
	clients    = getDim("client", "client")
	channels   = getDim("channel", "channel")
	ops        = getDim("operation_type", "operation_type")
	statuses   = getDim("status", "status")

	return map[string][]string{
		"warehouse":      warehouses,
		"client":         clients,
		"channel":        channels,
		"operation_type": ops,
		"status":         statuses,
	}
}
