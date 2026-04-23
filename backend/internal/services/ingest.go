package services

import (
	"bytes"
	"encoding/csv"
	"fmt"
	"io"
	"math"
	"strconv"
	"strings"
	"time"

	"tat-backend/internal/engine"
	"tat-backend/internal/models"

	"gorm.io/gorm"

	"github.com/xuri/excelize/v2"
)

func IngestFile(r io.Reader, filename string, dryRun bool) map[string]interface{} {
	db := ConnectDB()
	data, err := io.ReadAll(r)
	if err != nil {
		return map[string]interface{}{"status": "error", "message": "File read failed: " + err.Error()}
	}

	if strings.HasSuffix(strings.ToLower(filename), ".csv") {
		return ingestCSV(bytes.NewReader(data), filename, db, dryRun)
	}
	if strings.HasSuffix(strings.ToLower(filename), ".xlsx") || strings.HasSuffix(strings.ToLower(filename), ".xls") {
		return ingestXLSX(bytes.NewReader(data), filename, db, dryRun)
	}
	return map[string]interface{}{"status": "error", "message": "Unsupported file format. Use .csv or .xlsx"}
}

func parseTimestamp(s string) (time.Time, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return time.Time{}, fmt.Errorf("empty string")
	}

	// Try Excel serial format first
	if f, err := strconv.ParseFloat(s, 64); err == nil {
		// Excel date starts from Dec 30, 1899 (for serial >= 1)
		return excelize.ExcelDateToTime(f, false)
	}

	formats := []string{
		"2006-01-02 15:04:05",
		"02-01-2006 15:04:05",
		"02/01/2006 15:04:05",
		"2006-01-02 15:04",
		"02-01-2006 15:04",
		"02/01/2006 15:04",
		"2006-01-02",
		"02-01-2006",
		"02/01/2006",
	}

	for _, f := range formats {
		if t, err := time.Parse(f, s); err == nil {
			return t, nil
		}
	}
	// Try fuzzy matching if exact fails (handle different separators)
	s = strings.ReplaceAll(s, "/", "-")
	s = strings.ReplaceAll(s, ".", "-")
	fuzzyFormats := []string{"02-01-2006", "2006-01-02", "02-01-06"}
	for _, f := range fuzzyFormats {
		if t, err := time.Parse(f, s); err == nil {
			return t, nil
		}
	}

	return time.Time{}, fmt.Errorf("unsupported date format: %s", s)
}

func ingestCSV(reader io.Reader, filename string, db *gorm.DB, dryRun bool) map[string]interface{} {
	csvReader := csv.NewReader(reader)
	records, err := csvReader.ReadAll()
	if err != nil {
		return map[string]interface{}{"status": "error", "message": "CSV parse failed"}
	}

	if len(records) < 2 {
		return map[string]interface{}{"status": "error", "message": "No data rows found"}
	}

	return processRecordsAtomic(records, filename, db, dryRun)
}

func ingestXLSX(reader io.Reader, filename string, db *gorm.DB, dryRun bool) map[string]interface{} {
	f, err := excelize.OpenReader(reader)
	if err != nil {
		return map[string]interface{}{"status": "error", "message": "Excel parse failed: " + err.Error()}
	}
	defer f.Close()

	sheets := f.GetSheetList()
	if len(sheets) == 0 {
		return map[string]interface{}{"status": "error", "message": "No sheets found in Excel"}
	}

	records, err := f.GetRows(sheets[0])
	if err != nil {
		return map[string]interface{}{"status": "error", "message": "Excel read failed: " + err.Error()}
	}

	if len(records) < 2 {
		return map[string]interface{}{"status": "error", "message": "No data rows found in sheet " + sheets[0]}
	}

	return processRecordsAtomic(records, filename, db, dryRun)
}

type ValidationError struct {
	Row    int    `json:"row"`
	Reason string `json:"reason"`
}

func processRecordsAtomic(records [][]string, filename string, db *gorm.DB, dryRun bool) map[string]interface{} {
	headers := records[0]
	hMap := make(map[string]int)
	for i, h := range headers {
		hMap[strings.ToLower(strings.TrimSpace(h))] = i
	}

	// Status can be COMPLETED, ACTIVE, CANCELLED etc in raw data
	// We map them to internal engine status "IN TAT" / "OUT TAT" later

	var validOrders []models.Order
	var errors []ValidationError

	for i, row := range records[1:] {
		rowNum := i + 2
		get := func(keys ...string) string {
			for _, k := range keys {
				if idx, ok := hMap[k]; ok && idx < len(row) {
					val := strings.TrimSpace(row[idx])
					if val == "#N/A" || val == "NULL" { return "" }
					return val
				}
			}
			return ""
		}

		// Required Fields Check
		orderCode := get("display order code", "order_code", "order_id", "order id")
		warehouse := strings.ToUpper(get("warehouse name", "warehouse", "wh", "node"))
		client    := strings.ToUpper(get("client name", "client", "customer", "merchant"))
		opType    := strings.ToUpper(get("parameter", "operation_type", "op_type", "operation"))
		
		createdAtStr  := get("fulfillment tat date", "tat_date", "created_at", "order_date", "date")
		processedAtStr := get("processed_at", "completion_date", "shipped_at")
		slaHoursStr    := get("sla_hours", "sla")
		unitsStr       := get("count", "units", "qty", "quantity")

		if orderCode == "" { errors = append(errors, ValidationError{rowNum, "order_code is required"}); continue }
		if warehouse == "" { errors = append(errors, ValidationError{rowNum, "warehouse is required"}); continue }
		if opType == ""    { errors = append(errors, ValidationError{rowNum, "operation_type is required"}); continue }
		if createdAtStr == "" { errors = append(errors, ValidationError{rowNum, "created_at/date is required"}); continue }

		// Units
		units := 1
		if unitsStr != "" {
			if u, err := strconv.Atoi(unitsStr); err == nil { units = u }
		}

		// SLA Hours
		slaHours := 24.0
		if slaHoursStr != "" {
			if s, err := strconv.ParseFloat(slaHoursStr, 64); err == nil { slaHours = s }
		}

		// Timestamps
		createdAt, err := parseTimestamp(createdAtStr)
		if err != nil {
			errors = append(errors, ValidationError{rowNum, fmt.Sprintf("Invalid date format: '%s'. Expected DD-MM-YYYY or similar.", createdAtStr)}); continue
		}

		var processedAt *time.Time
		if processedAtStr != "" {
			if pt, err := parseTimestamp(processedAtStr); err == nil {
				processedAt = &pt
			}
		}

		// Calculation Logic
		var tatHours float64
		if processedAt != nil {
			tatHours = processedAt.Sub(createdAt).Hours()
		} else {
			tatHours = time.Now().Sub(createdAt).Hours()
		}
		
		// In-TAT Calculation
		isInTat := tatHours <= slaHours
		
		// If rawStatus is COMPLETED but tat > sla, it's OUT TAT
		status := "IN TAT"
		if !isInTat {
			status = "OUT TAT"
		}

		// For trends, we want the date part only
		tatDate := time.Date(createdAt.Year(), createdAt.Month(), createdAt.Day(), 0, 0, 0, 0, createdAt.Location())

		// Duplicate Rule Check
		var existing models.Order
		db.Where("order_id = ? AND client = ? AND warehouse = ? AND tat_date = ? AND operation_type = ?",
			orderCode, client, warehouse, tatDate, opType).First(&existing)
		if existing.ID != 0 {
			// Instead of error, we can skip or update. Let's skip for atomicity.
			errors = append(errors, ValidationError{rowNum, "Duplicate record found"}); continue
		}

		slaUtilization := tatHours / slaHours
		
		order := models.Order{
			OrderID:       orderCode,
			Warehouse:     warehouse,
			Client:        client,
			Channel:       strings.ToUpper(get("channel name/type", "channel", "source")),
			OperationType: opType,
			Status:        status,
			TatDate:       tatDate, // Use the truncated date for grouping
			Units:         units,
			Remarks:       get("remarks", "comment"),
			
			ProcessedAt:    processedAt,
			SlaHours:       slaHours,
			TatHours:       tatHours,
			SlaUtilization: slaUtilization,
			IsInTat:        isInTat,
			DelayHours:     math.Max(0, tatHours-slaHours),
			AgingHours:     tatHours,
			Zone:           string(engine.GetZone(slaUtilization)),
			RiskScore:      slaUtilization * 1.2, // Simple weight
			
			CreatedAt:     time.Now(),
			UpdatedAt:     time.Now(),
		}

		validOrders = append(validOrders, order)
	}


	// ATOMICITY: Reject entire file if any error exists
	if len(errors) > 0 {
		return map[string]interface{}{
			"status":       "FAILED",
			"message":      fmt.Sprintf("Rejected entire file due to %d validation errors.", len(errors)),
			"error_detail": errors,
		}
	}

	if dryRun {
		return map[string]interface{}{
			"status":   "READY_FOR_CONFIRM",
			"message":  fmt.Sprintf("Validation passed for %d records. Proceed with upload?", len(validOrders)),
			"inserted": len(validOrders),
		}
	}

	// Insert into DB
	tx := db.Begin()
	uploadLog := models.UploadLog{
		FileName:    filename,
		UploadedBy:  "Admin", // Placeholder
		TotalRows:   len(records) - 1,
		SuccessRows: len(validOrders),
		ErrorRows:   0,
		Status:      "SUCCESS",
		Timestamp:   time.Now(),
	}
	tx.Create(&uploadLog)

	for _, o := range validOrders {
		o.UploadID = uploadLog.ID
		tx.Create(&o)
	}

	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		return map[string]interface{}{"status": "error", "message": "Transaction failed: " + err.Error()}
	}

	// Trigger Rule Engine
	engine.ProcessRiskRules(db)

	return map[string]interface{}{
		"status":   "SUCCESS",
		"message":  fmt.Sprintf("Successfully ingested %d orders.", len(validOrders)),
		"inserted": len(validOrders),
	}
}
