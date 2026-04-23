package models

import (
	"time"
)

type Order struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	CreatedAt      time.Time `gorm:"index;autoCreateTime:false" json:"created_at"`
	UpdatedAt      time.Time `gorm:"autoUpdateTime:false" json:"updated_at"`
	
	// Data Ingestion Spec Fields
	OrderID        string    `gorm:"column:order_code;size:255" json:"order_id"`
	TatDate        time.Time `gorm:"index" json:"tat_date"`
	Warehouse      string    `gorm:"size:100;index" json:"warehouse"`
	Channel        string    `gorm:"size:50" json:"channel"`
	Client         string    `gorm:"size:100" json:"client"`
	OperationType  string    `gorm:"size:50" json:"operation_type"`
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
	ID                uint   `gorm:"primaryKey" json:"id"`
	Username          string `gorm:"uniqueIndex;size:100" json:"username"`
	Password          string `json:"-"` // Hashed
	Role              string `json:"role"` // ADMIN, KAM, WH_USER
	AssignedWarehouse string `json:"assigned_warehouse"` // For WH_USER
}
