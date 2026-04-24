package models

import (
	"time"
)

type Order struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	CreatedAt      time.Time `gorm:"index;autoCreateTime:false" json:"created_at"`
	UpdatedAt      time.Time `gorm:"autoUpdateTime:false" json:"updated_at"`
	
	// Data Ingestion Spec Fields
	OrderID        string    `gorm:"column:order_code;size:255;index" json:"order_id"`
	TatDate        time.Time `gorm:"index:idx_order_lookup" json:"tat_date"`
	Warehouse      string    `gorm:"size:100;index:idx_order_lookup" json:"warehouse"`
	Channel        string    `gorm:"size:50" json:"channel"`
	Client         string    `gorm:"size:100;index:idx_order_lookup" json:"client"`
	OperationType  string    `gorm:"size:50;index:idx_order_lookup" json:"operation_type"`
	Status         string    `gorm:"size:50" json:"status"`
	Remarks        string    `gorm:"size:255" json:"remarks"`
	Units          int       `json:"units"`
	
	// Calculated Fields
	ProcessedAt    *time.Time `json:"processed_at"`
	SlaHours       float64   `json:"sla_hours"`
	TatHours       float64   `json:"tat_hours"`
	SlaUtilization float64   `json:"sla_utilization"`
	IsInTat        bool      `json:"is_in_tat"`
	DelayHours     float64   `json:"delay_hours"`
	AgingHours     float64   `json:"aging_hours"`
	Zone           string    `gorm:"size:20" json:"zone"`
	RiskScore      float64   `json:"risk_score"`
	
	UploadID       uint      `json:"upload_id"`
}

// Composite Unique Constraint: (order_code, client, warehouse, tat_date, operation_type)
// We'll enforce this via GORM index or manual check in ingest service.

type UploadLog struct {
	ID          uint      `gorm:"primaryKey" json:"upload_id"`
	FileName    string    `json:"file_name"`
	UploadedBy  string    `json:"uploaded_by"`
	TotalRows   int       `json:"total_rows"`
	SuccessRows int       `json:"success_rows"`
	ErrorRows   int       `json:"error_rows"`
	Status      string    `json:"status"` // PENDING, SUCCESS, FAILED
	Timestamp   time.Time `json:"timestamp"`
}

type WarehouseRiskFlag struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Warehouse string    `gorm:"size:100;index" json:"warehouse"`
	Date      time.Time `json:"date"`
	RiskFlag  bool      `json:"risk_flag"`
	Reason    string    `json:"reason"`
}

type User struct {
	ID                uint      `gorm:"primaryKey" json:"id"`
	Username          string    `gorm:"uniqueIndex;size:50" json:"username"`
	Password          string    `json:"-"` // Not exposed in JSON
	Role              string    `gorm:"size:20" json:"role"` // ADMIN, KAM, WH_USER
	AssignedWarehouse string    `gorm:"size:100" json:"assigned_warehouse"`
	AllowedPages      string    `json:"allowed_pages"` // Comma-separated list: trends,upload,root-cause,executive
	LastLogin         time.Time `json:"last_login"`
}

type DashboardStats struct {
	TotalOrders      int64   `json:"total_orders"`
	InTatCount       int64   `json:"in_tat_count"`
	OutTatCount      int64   `json:"out_tat_count"`
	NearBreachCount  int64   `json:"near_breach_count"`
	CriticalCount    int64   `json:"critical_count"`
	TotalUnits       int64   `json:"total_units"`
	TotalBuffer      float64 `json:"total_buffer"`
	AvgUtilization   float64 `json:"avg_utilization"`
	Warehouses       int64   `json:"warehouses"`
	Channels         int64   `json:"channels"`
	HyperFastCount   int64   `json:"hyper_fast_count"`
	SteadyCount      int64   `json:"steady_count"`
	BufferThinCount  int64   `json:"buffer_thin_count"`
}
