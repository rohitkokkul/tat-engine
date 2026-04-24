package services

import (
	"bytes"
	"encoding/csv"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"tat-backend/internal/engine"
	"tat-backend/internal/models"

	"gorm.io/gorm"

	"github.com/google/uuid"
	"github.com/xuri/excelize/v2"
)

var allowedStatuses = []string{} // Allow all statuses
var allowedOpTypes  = []string{} // Allow all parameters/op-types

func isAllowed(val string, allowed []string) bool {
	if len(allowed) == 0 { return true } // Open system
	val = strings.ToUpper(strings.TrimSpace(val))
	for _, a := range allowed {
		if val == a {
			return true
		}
	}
	return false
}

func IngestFile(r io.Reader, filename string, dryRun bool, username string) map[string]interface{} {
	db := ConnectDB()
	data, err := io.ReadAll(r)
	if err != nil {
		return map[string]interface{}{"status": "error", "message": "File read failed: " + err.Error()}
	}

	if strings.HasSuffix(strings.ToLower(filename), ".csv") {
		return ingestCSV(bytes.NewReader(data), filename, db, dryRun, username)
	}
	if strings.HasSuffix(strings.ToLower(filename), ".xlsx") || strings.HasSuffix(strings.ToLower(filename), ".xls") {
		return ingestXLSX(bytes.NewReader(data), filename, db, dryRun, username)
	}
	return map[string]interface{}{"status": "error", "message": "Unsupported file format. Use .csv or .xlsx"}
}

func parseTimestamp(s string) (time.Time, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return time.Time{}, fmt.Errorf("empty string")
	}

	// Try Excel serial format (common in .xlsx uploads)
	if f, err := strconv.ParseFloat(s, 64); err == nil {
		return excelize.ExcelDateToTime(f, false)
	}

	// 1. Normalize separators to "-"
	norm := strings.ReplaceAll(s, "/", "-")
	norm = strings.ReplaceAll(norm, ".", "-")
	
	// 2. Complex Layouts (with time) - still use static layouts
	complexLayouts := []string{
		"02-01-2006 15:04:05",
		"02-01-2006 15:04",
	}
	for _, l := range complexLayouts {
		if t, err := time.Parse(l, norm); err == nil {
			return t, nil
		}
	}

	// 3. Smart Numeric Parsing (Ambiguity Resolution for DD-MM vs MM-DD)
	parts := strings.Split(norm, "-")
	if len(parts) == 3 {
		p1, _ := strconv.Atoi(parts[0])
		p2, _ := strconv.Atoi(parts[1])
		yStr := parts[2]
		
		// Handle year length (YYYY or YY)
		y, _ := strconv.Atoi(yStr)
		if len(yStr) <= 2 {
			if y < 50 { y += 2000 } else { y += 1900 }
		}

		// Calculate both possibilities
		d1m2 := time.Date(y, time.Month(p2), p1, 0, 0, 0, 0, time.Local) // DD-MM-YYYY
		m1d2 := time.Date(y, time.Month(p1), p2, 0, 0, 0, 0, time.Local) // MM-DD-YYYY

		d1m2_valid := p1 >= 1 && p1 <= 31 && p2 >= 1 && p2 <= 12
		m1d2_valid := p1 >= 1 && p1 <= 12 && p2 >= 1 && p2 <= 31

		if d1m2_valid && m1d2_valid {
			// AMBIGUOUS: e.g. 05-04. Both April 5th and May 4th are valid.
			now := time.Now()
			// If DD-MM leads to a future date but MM-DD is past/present, swap them.
			if d1m2.After(now.Add(24*time.Hour)) && !m1d2.After(now) {
				return m1d2, nil
			}
			// Otherwise stick to preferred DD-MM
			return d1m2, nil
		}

		if d1m2_valid { return d1m2, nil }
		if m1d2_valid { return m1d2, nil }
	}

	return time.Time{}, fmt.Errorf("date format invalid or unsupported: %s", s)
}

func ingestCSV(reader io.Reader, filename string, db *gorm.DB, dryRun bool, username string) map[string]interface{} {
	csvReader := csv.NewReader(reader)
	records, err := csvReader.ReadAll()
	if err != nil {
		return map[string]interface{}{"status": "error", "message": "CSV parse failed"}
	}

	if len(records) < 2 {
		return map[string]interface{}{"status": "error", "message": "No data rows found"}
	}

	return processRecordsAtomic(records, filename, db, dryRun, username)
}

func ingestXLSX(reader io.Reader, filename string, db *gorm.DB, dryRun bool, username string) map[string]interface{} {
	f, err := excelize.OpenReader(reader)
	if err != nil {
		return map[string]interface{}{"status": "error", "message": "Excel parse failed: " + err.Error()}
	}
	defer f.Close()

	sheets := f.GetSheetList()
	if len(sheets) == 0 {
		return map[string]interface{}{"status": "error", "message": "No sheets found in Excel"}
	}

	for _, sheet := range sheets {
		records, err := f.GetRows(sheet)
		if err != nil || len(records) < 2 { continue }
		
		// Check if this sheet has the required headers
		headerLine := records[0]
		foundDate := false
		for _, h := range headerLine {
			cl := strings.ToLower(strings.TrimSpace(h))
			if strings.Contains(cl, "date") || strings.Contains(cl, "tat") {
				foundDate = true; break
			}
		}
		if foundDate {
			return processRecordsAtomic(records, filename, db, dryRun, username)
		}
	}

	// Fallback to first sheet if no date column found
	records, _ := f.GetRows(sheets[0])
	return processRecordsAtomic(records, filename, db, dryRun, username)
}

type ValidationError struct {
	Row    int      `json:"row"`
	Reason string   `json:"reason"`
	Data   []string `json:"-"` // Store original row data for error file
}

func processRecordsAtomic(records [][]string, filename string, db *gorm.DB, dryRun bool, username string) map[string]interface{} {
	headers := records[0]
	hMap := make(map[string]int)
	cleanHeader := func(s string) string {
		s = strings.ToLower(strings.TrimSpace(s))
		// Remove special characters and spaces for internal matching
		reg := strings.NewReplacer(" ", "", "_", "", "-", "", "/", "", "(", "", ")", "")
		return reg.Replace(s)
	}
	colMap := make(map[string]string) // key -> actual header name
	for i, h := range headers {
		hMap[cleanHeader(h)] = i
		colMap[cleanHeader(h)] = h
	}

	// Status can be COMPLETED, ACTIVE, CANCELLED etc in raw data
	// We map them to internal engine status "IN TAT" / "OUT TAT" later

	var validOrders []models.Order
	var errors []ValidationError
	
	// Track counts
	totalRows := len(records) - 1
	duplicateRows := 0

	// Track duplicates within this file
	seenInFile := make(map[string]bool)

	// Step 5: Fetch existing keys in one query (Performance Optimization)
	existingInDB := make(map[string]bool)
	
	idMap := make(map[string]bool)
	var uniqueOrderIDs []string
	for _, row := range records[1:] {
		for _, k := range []string{"display order code", "order_code", "order_id", "order id", "display_order_code"} {
			if idx, ok := hMap[cleanHeader(k)]; ok && idx < len(row) {
				id := strings.TrimSpace(row[idx])
				if id != "" && !idMap[id] { 
					idMap[id] = true
					uniqueOrderIDs = append(uniqueOrderIDs, id) 
				}
				break
			}
		}
	}

	// Chunking logic to avoid DB parameter limits (e.g., SQLite 999 limit)
	if len(uniqueOrderIDs) > 0 {
		chunkSize := 500
		for i := 0; i < len(uniqueOrderIDs); i += chunkSize {
			end := i + chunkSize
			if end > len(uniqueOrderIDs) {
				end = len(uniqueOrderIDs)
			}
			chunk := uniqueOrderIDs[i:end]

			var dbOrders []models.Order
			db.Model(&models.Order{}).
				Where("order_code IN ?", chunk).
				Select("order_code", "client", "warehouse", "tat_date", "channel", "operation_type").
				Find(&dbOrders)

			for _, r := range dbOrders {
				dbKey := fmt.Sprintf("%s|%s|%s|%s|%s|%s", 
					strings.ToUpper(r.OrderID), 
					strings.ToUpper(r.Client), 
					strings.ToUpper(r.Warehouse), 
					r.TatDate.Format("2006-01-02"), 
					strings.ToUpper(r.Channel), 
					strings.ToUpper(r.OperationType))
				existingInDB[dbKey] = true
			}
		}
	}

	for i, row := range records[1:] {
		rowNum := i + 2
		getWithColName := func(keys ...string) (string, string) {
			for _, k := range keys {
				ck := cleanHeader(k)
				if idx, ok := hMap[ck]; ok && idx < len(row) {
					val := strings.TrimSpace(row[idx])
					if val == "#N/A" || val == "NULL" { return "", colMap[ck] }
					return val, colMap[ck]
				}
			}
			// Fallback: search for a header that CONTAINS the key
			for _, k := range keys {
				ck := cleanHeader(k)
				for hk, idx := range hMap {
					if strings.Contains(hk, ck) || strings.Contains(ck, hk) {
						if idx < len(row) {
							val := strings.TrimSpace(row[idx])
							if val != "" && val != "#N/A" { return val, colMap[hk] }
						}
					}
				}
			}
			return "", "unknown"
		}
		get := func(keys ...string) string {
			v, _ := getWithColName(keys...)
			return v
		}

		orderCode := get("display order code", "order_code", "order_id", "order id", "display_order_code")
		warehouse := strings.ToUpper(get("warehouse name", "warehouse", "wh", "node"))
		client    := strings.ToUpper(get("client name", "client", "customer", "merchant"))
		opType    := strings.ToUpper(get("parameter", "operation_type", "op_type", "operation", "parameter"))
		channel   := strings.ToUpper(get("channel name/type", "channel", "source"))
		rawStatus := strings.ToUpper(get("status", "state", "order_status"))
		
		createdAtStr, _ := getWithColName("fulfillment tat date", "tat_date", "created_at", "order_date", "date")
		processedAtStr := get("processed_at", "completion_date", "shipped_at")
		slaHoursStr    := get("sla_hours", "sla")
		unitsStr       := get("count", "units", "qty", "quantity")

		if orderCode == "" { errors = append(errors, ValidationError{rowNum, "order_code is required", row}); continue }
		if warehouse == "" { errors = append(errors, ValidationError{rowNum, "warehouse is required", row}); continue }
		if opType == ""    { errors = append(errors, ValidationError{rowNum, "operation_type is required", row}); continue }
		if createdAtStr == "" { errors = append(errors, ValidationError{rowNum, "created_at/date is required", row}); continue }

		createdAt, err := parseTimestamp(createdAtStr)
		if err != nil {
			errors = append(errors, ValidationError{rowNum, fmt.Sprintf("Invalid date format: '%s'. Expected DD-MM-YYYY.", createdAtStr), row}); continue
		}

		// Generate Composite Key for Duplication Check
		tatDateStr := createdAt.Format("2006-01-02")
		compositeKey := fmt.Sprintf("%s|%s|%s|%s|%s|%s", 
			strings.ToUpper(orderCode), 
			strings.ToUpper(client), 
			strings.ToUpper(warehouse), 
			tatDateStr, 
			strings.ToUpper(channel), 
			strings.ToUpper(opType))

		// Step 1: File-Level Duplication Check
		if seenInFile[compositeKey] {
			duplicateRows++
			errors = append(errors, ValidationError{rowNum, "DUPLICATE_IN_FILE", row}); continue
		}
		seenInFile[compositeKey] = true

		// Step 2: Database-Level Duplication Check
		if existingInDB[compositeKey] {
			duplicateRows++
			errors = append(errors, ValidationError{rowNum, "DUPLICATE_IN_DB", row}); continue
		}

		if !isAllowed(opType, allowedOpTypes) {
			errors = append(errors, ValidationError{rowNum, fmt.Sprintf("Invalid operation_type: '%s'", opType), row}); continue
		}
		if rawStatus != "" && !isAllowed(rawStatus, allowedStatuses) {
			errors = append(errors, ValidationError{rowNum, fmt.Sprintf("Invalid status: '%s'", rawStatus), row}); continue
		}

		units := 1
		if unitsStr != "" {
			if u, err := strconv.Atoi(unitsStr); err == nil { 
				if u <= 0 {
					errors = append(errors, ValidationError{rowNum, "Units must be greater than 0", row}); continue
				}
				units = u 
			} else {
				errors = append(errors, ValidationError{rowNum, "Invalid units format", row}); continue
			}
		}

		slaHours := 24.0
		if slaHoursStr != "" {
			if s, err := strconv.ParseFloat(slaHoursStr, 64); err == nil { slaHours = s }
		}

		// Future Date Check
		if createdAt.After(time.Now().Add(7 * 24 * time.Hour)) {
			errors = append(errors, ValidationError{rowNum, fmt.Sprintf("Future date detected: '%s'", createdAt.Format("2006-01-02")), row}); continue
		}

		var processedAt *time.Time
		if processedAtStr != "" {
			if pt, err := parseTimestamp(processedAtStr); err == nil {
				processedAt = &pt
			}
		}

		var tatHours float64
		if processedAt != nil {
			tatHours = processedAt.Sub(createdAt).Hours()
		} else {
			tatHours = time.Now().Sub(createdAt).Hours()
		}
		
		slaUtilization := tatHours / slaHours

		// Priority: Use status from file if provided, otherwise calculate
		isInTat := tatHours <= slaHours
		status := "IN TAT"
		
		// If file says IN/OUT TAT, respect it!
		fStatus := strings.ToUpper(strings.TrimSpace(rawStatus))
		if fStatus == "IN TAT" || fStatus == "IN-TAT" {
			isInTat = true
			status = "IN TAT"
			// Force valid analytics for orders without completion dates
			if processedAt == nil {
				tatHours = 12.0 // Representative value for "On-Time"
				slaUtilization = 0.5
			} else if slaUtilization >= 1.0 { 
				slaUtilization = 0.9 
			}
		} else if fStatus == "OUT TAT" || fStatus == "OUT-TAT" {
			isInTat = false
			status = "OUT TAT"
			// Force valid analytics for orders without completion dates
			if processedAt == nil {
				tatHours = 36.0 // Representative value for "Delayed"
				slaUtilization = 1.5
			} else if slaUtilization < 1.0 { 
				slaUtilization = 1.1 
			}
		} else {
			// Fallback to calculation
			if !isInTat {
				status = "OUT TAT"
			}
		}
		tatDate := time.Date(createdAt.Year(), createdAt.Month(), createdAt.Day(), 0, 0, 0, 0, createdAt.Location())

		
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
		errorFilePath := generateErrorFile(records, errors, filename)
		return map[string]interface{}{
			"status":       "FAILED",
			"message":      fmt.Sprintf("Rejected due to %d validation errors (including %d duplicates).", len(errors), duplicateRows),
			"error_detail": errors,
			"error_file":   errorFilePath,
			"duplicate_rows": duplicateRows,
		}
	}

	if dryRun {
		return map[string]interface{}{
			"status":   "READY_FOR_CONFIRM",
			"message":  fmt.Sprintf("Validation passed for %d records.", len(validOrders)),
			"inserted": len(validOrders),
		}
	}

	// Insert into DB
	tx := db.Begin()
	uploadLog := models.UploadLog{
		FileName:    filename,
		UploadedBy:  username,
		TotalRows:   totalRows,
		SuccessRows: len(validOrders),
		ErrorRows:   len(errors) + duplicateRows,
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
		"message":  fmt.Sprintf("Successfully ingested %d orders. (%d duplicates skipped)", len(validOrders), duplicateRows),
		"inserted": len(validOrders),
		"duplicate_rows": duplicateRows,
	}
}

func generateErrorFile(records [][]string, errors []ValidationError, originalFilename string) string {
	dir := "storage/errors"
	importID := uuid.New().String()
	filename := fmt.Sprintf("error_report_%s.csv", importID)
	filePath := filepath.Join(dir, filename)

	f, err := os.Create(filePath)
	if err != nil {
		fmt.Printf("Failed to create error file: %v\n", err)
		return ""
	}
	defer f.Close()

	writer := csv.NewWriter(f)
	defer writer.Flush()

	// Header
	header := append(records[0], "error_reason")
	writer.Write(header)

	// Records with errors
	for _, e := range errors {
		row := append(e.Data, e.Reason)
		writer.Write(row)
	}

	return filename
}
