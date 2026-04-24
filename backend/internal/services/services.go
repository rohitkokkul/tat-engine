package services

import (
	"tat-backend/internal/models"
	"strings"
	"time"
	"fmt"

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

func BuildQuery(db *gorm.DB, filters map[string]string) *gorm.DB {
	query := db.Model(&models.Order{})
	query = applyMultiFilter(query, "warehouse", filters["warehouse"])
	query = applyMultiFilter(query, "client", filters["client"])
	query = applyMultiFilter(query, "channel", filters["channel"])
	query = applyMultiFilter(query, "operation_type", filters["operation_type"])
	
	if df, ok := filters["date_from"]; ok && df != "" {
		query = query.Where("tat_date >= ?", df)
	}
	if dt, ok := filters["date_to"]; ok && dt != "" {
		query = query.Where("tat_date <= ?", dt+" 23:59:59")
	}

	query = applyMultiFilter(query, "status", filters["status"])
	return query
}

func FetchOrders(db *gorm.DB, filters map[string]string) []models.Order {
	var orders []models.Order
	query := BuildQuery(db, filters)
	query.Find(&orders)
	return orders
}

func InitPerformanceIndexes(db *gorm.DB) {
	// Strategic indexes for sub-second performance on 214k+ records
	db.Exec("CREATE INDEX IF NOT EXISTS idx_tat_date ON orders(tat_date)")
	db.Exec("CREATE INDEX IF NOT EXISTS idx_tat_perf ON orders(tat_date, status, client, warehouse, channel)")
	db.Exec("CREATE INDEX IF NOT EXISTS idx_tat_context ON orders(warehouse, channel, client, status)")
}

func FetchOverviewStats(db *gorm.DB, filters map[string]string) models.DashboardStats {
	var stats models.DashboardStats
	BuildQuery(db, filters).Table("orders").Select(`
		COUNT(*) as total_orders,
		SUM(units) as total_units,
		SUM(CASE WHEN sla_utilization < 1.0 THEN 1 ELSE 0 END) as in_tat_count,
		SUM(CASE WHEN sla_utilization >= 1.0 THEN 1 ELSE 0 END) as out_tat_count,
		SUM(CASE WHEN sla_utilization < 1.0 AND (sla_hours - tat_hours) > 0 THEN (sla_hours - tat_hours) ELSE 0 END) as total_buffer,
		AVG(sla_utilization) as avg_utilization,
		COUNT(DISTINCT warehouse) as warehouses,
		COUNT(DISTINCT channel) as channels,
		SUM(CASE WHEN sla_utilization < 0.4 THEN 1 ELSE 0 END) as hyper_fast_count,
		SUM(CASE WHEN sla_utilization >= 0.4 AND sla_utilization < 0.7 THEN 1 ELSE 0 END) as steady_count,
		SUM(CASE WHEN sla_utilization >= 0.7 AND sla_utilization < 1.0 THEN 1 ELSE 0 END) as buffer_thin_count
	`).Scan(&stats)

	return stats
}

func GetFilters(db *gorm.DB, filters map[string]string) map[string][]string {
	getDim := func(col string) []string {
		var res []string
		db.Model(&models.Order{}).Distinct().Pluck(col, &res)
		return res
	}

	return map[string][]string{
		"warehouse":      getDim("warehouse"),
		"client":         getDim("client"),
		"channel":        getDim("channel"),
		"operation_type": getDim("operation_type"),
		"status":         getDim("status"),
	}
}

func FetchDashboardSummary(db *gorm.DB, filters map[string]string) map[string]interface{} {
	// 1. Overview Stats (Already optimized)
	overview := FetchOverviewStats(db, filters)

	// 2. Trends (GROUP BY Date)
	trends := FetchTrends(db, filters, "date")

	// 3. Performance Charts
	type perfRow struct {
		Name string  `json:"name"`
		Rate float64 `json:"rate"`
	}
	whPerf := []perfRow{}
	chPerf := []perfRow{}
	clPerf := []perfRow{}
	
	baseQ := BuildQuery(db, filters)
	baseQ.Table("orders").Select("warehouse as name, (cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as rate").Group("warehouse").Order("rate desc").Scan(&whPerf)
	baseQ.Table("orders").Select("channel as name, (cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as rate").Group("channel").Order("rate desc").Scan(&chPerf)
	baseQ.Table("orders").Select("client as name, (cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as rate").Group("client").Order("rate desc").Scan(&clPerf)

	// 4. Heatmap
	type heatRow struct {
		Wh   string  `json:"wh"`
		Ch   string  `json:"ch"`
		Rate float64 `json:"rate"`
	}
	heatmap := []heatRow{}
	BuildQuery(db, filters).
		Table("orders").
		Select("warehouse as wh, channel as ch, (cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as rate").
		Group("wh, ch").
		Order("rate asc").
		Scan(&heatmap)

	// 5. Out TAT Contribution (Treemap)
	type treeRow struct {
		Name  string `json:"name"`
		Value int64  `json:"value"`
	}
	var outTatContrib []treeRow
	BuildQuery(db, filters).
		Where("is_in_tat = ?", false).
		Select("warehouse as name, count(*) as value").
		Group("name").
		Order("value desc").
		Scan(&outTatContrib)

	// 6. Low Perf Combos (Root Cause)
	type comboRow struct {
		Wh    string  `json:"wh"`
		Ch    string  `json:"ch"`
		Rate  float64 `json:"rate"`
		Total int64   `json:"total"`
	}
	var lowPerf []comboRow
	BuildQuery(db, filters).
		Select("warehouse as wh, channel as ch, count(*) as total, (cast(sum(case when is_in_tat = 1 then 1 else 0 end) as float) / count(*)) * 100 as rate").
		Group("wh, ch").
		Having("rate < 85").
		Order("rate asc").
		Limit(10).
		Scan(&lowPerf)

	return map[string]interface{}{
		"overview": overview,
		"trends":   trends,
		"charts": map[string]interface{}{
			"wh_perf":              whPerf,
			"ch_perf":              chPerf,
			"cl_perf":              clPerf,
			"heatmap":              heatmap,
			"out_tat_contribution": outTatContrib,
			"low_perf_combos":      lowPerf,
		},
	}
}

func FetchTrends(db *gorm.DB, filters map[string]string, groupBy string) []map[string]interface{} {
	result := []map[string]interface{}{}
	
	format := "%Y-%m-%d"
	if groupBy == "hour" {
		format = "%Y-%m-%d %H:00"
	}

	query := BuildQuery(db, filters).
		Table("orders").
		Select("strftime('"+format+"', tat_date) as period, " +
			"count(*) as total, " + 
			"sum(case when sla_utilization < 1.0 then 1 else 0 end) as in_tat, " +
			"sum(case when sla_utilization >= 1.0 then 1 else 0 end) as out_tat, " +
			"(cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as in_tat_percent, " +
			"(cast(sum(case when sla_utilization >= 1.0 then 1 else 0 end) as float) / count(*)) * 100 as out_tat_percent, " +
			"(cast(sum(case when sla_utilization < 0.5 then 1 else 0 end) as float) / count(*)) * 100 as safe_pct, " +
			"(cast(sum(case when sla_utilization >= 0.5 and sla_utilization < 0.9 then 1 else 0 end) as float) / count(*)) * 100 as risk_pct, " +
			"(cast(sum(case when sla_utilization >= 0.9 and sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as critical_pct, " +
			"(cast(sum(case when sla_utilization >= 1.0 and sla_utilization < 1.2 then 1 else 0 end) as float) / count(*)) * 100 as mild_delay_pct, " +
			"(cast(sum(case when sla_utilization >= 1.2 and sla_utilization < 2.0 then 1 else 0 end) as float) / count(*)) * 100 as severe_delay_pct, " +
			"(cast(sum(case when sla_utilization >= 2.0 then 1 else 0 end) as float) / count(*)) * 100 as extreme_delay_pct").
		Group("period").
		Order("period asc")

	query.Scan(&result)
	return result
}

func FetchWarehousePerformance(db *gorm.DB, filters map[string]string) []map[string]interface{} {
	results := []map[string]interface{}{}
	
	BuildQuery(db, filters).
		Table("orders").
		Select("warehouse, " +
			"count(*) as total_orders, " +
			"sum(case when sla_utilization < 1.0 then 1 else 0 end) as in_tat_count, " +
			"sum(case when sla_utilization >= 1.0 then 1 else 0 end) as out_tat_count, " +
			"(cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as in_tat_percent, " +
			"(cast(sum(case when sla_utilization >= 1.0 then 1 else 0 end) as float) / count(*)) * 100 as out_tat_percent, " +
			"sum(case when sla_utilization >= 0.9 and sla_utilization < 1.0 then 1 else 0 end) as critical_count, " +
			"(cast(sum(case when sla_utilization >= 0.9 and sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as critical_percent, " +
			"(cast(sum(case when sla_utilization >= 0.8 and sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as near_breach_percent, " +
			"(cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as efficiency_score, " +
			"(cast(count(*) as float) / (SELECT count(*) FROM orders)) as load_factor, " +
			"sum(case when sla_utilization < 0.5 then 1 else 0 end) as safe_count, " +
			"(cast(sum(case when sla_utilization < 0.5 then 1 else 0 end) as float) / count(*)) * 100 as safe_percent, " +
			"sum(case when sla_utilization >= 0.5 and sla_utilization < 0.9 then 1 else 0 end) as risk_count, " +
			"(cast(sum(case when sla_utilization >= 0.5 and sla_utilization < 0.9 then 1 else 0 end) as float) / count(*)) * 100 as risk_percent, " +
			"sum(case when sla_utilization >= 1.0 and sla_utilization < 1.2 then 1 else 0 end) as mild_delay_count, " +
			"(cast(sum(case when sla_utilization >= 1.0 and sla_utilization < 1.2 then 1 else 0 end) as float) / count(*)) * 100 as mild_delay_percent, " +
			"sum(case when sla_utilization >= 1.2 and sla_utilization < 2.0 then 1 else 0 end) as severe_delay_count, " +
			"(cast(sum(case when sla_utilization >= 1.2 and sla_utilization < 2.0 then 1 else 0 end) as float) / count(*)) * 100 as severe_delay_percent, " +
			"sum(case when sla_utilization >= 2.0 then 1 else 0 end) as extreme_delay_count, " +
			"(cast(sum(case when sla_utilization >= 2.0 then 1 else 0 end) as float) / count(*)) * 100 as extreme_delay_percent").
		Group("warehouse").
		Scan(&results)

	return results
}

func FetchClientPerformance(db *gorm.DB, filters map[string]string) []map[string]interface{} {
	results := []map[string]interface{}{}
	
	BuildQuery(db, filters).
		Table("orders").
		Select("client, " +
			"count(*) as total_orders, " +
			"sum(units) as total_units, " +
			"(cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as in_tat_percent").
		Group("client").
		Order("total_orders desc").
		Limit(20).
		Scan(&results)

	// Fetch trends for each of these clients
	for i, c := range results {
		clientName, ok := c["client"].(string)
		if !ok || clientName == "" {
			results[i]["trend"] = []map[string]interface{}{}
			continue
		}
		trend := []map[string]interface{}{}
		BuildQuery(db, filters).
			Table("orders").
			Where("client = ?", clientName).
			Select("strftime('%Y-%m-%d', tat_date) as date, " +
				"(cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as pct").
			Group("date").
			Order("date asc").
			Scan(&trend)
		
		results[i]["trend"] = trend
	}

	return results
}

func FetchDistributionStats(db *gorm.DB, filters map[string]string) map[string]interface{} {
	// 1. SLA Histogram (0-200% in 10% steps)
	slaHistogram := []map[string]interface{}{}
	BuildQuery(db, filters).
		Table("orders").
		Select(`
			CASE 
				WHEN sla_utilization < 0.1 THEN '0%'
				WHEN sla_utilization < 0.2 THEN '10%'
				WHEN sla_utilization < 0.3 THEN '20%'
				WHEN sla_utilization < 0.4 THEN '30%'
				WHEN sla_utilization < 0.5 THEN '40%'
				WHEN sla_utilization < 0.6 THEN '50%'
				WHEN sla_utilization < 0.7 THEN '60%'
				WHEN sla_utilization < 0.8 THEN '70%'
				WHEN sla_utilization < 0.9 THEN '80%'
				WHEN sla_utilization < 1.0 THEN '90%'
				WHEN sla_utilization < 1.1 THEN '100%'
				WHEN sla_utilization < 1.2 THEN '110%'
				WHEN sla_utilization < 1.3 THEN '120%'
				WHEN sla_utilization < 1.4 THEN '130%'
				WHEN sla_utilization < 1.5 THEN '140%'
				WHEN sla_utilization < 1.6 THEN '150%'
				WHEN sla_utilization < 1.7 THEN '160%'
				WHEN sla_utilization < 1.8 THEN '170%'
				WHEN sla_utilization < 1.9 THEN '180%'
				WHEN sla_utilization < 2.0 THEN '190%'
				ELSE '200%+' 
			END as label,
			count(*) as count,
			CASE 
				WHEN sla_utilization < 0.5 THEN 'SAFE'
				WHEN sla_utilization < 0.9 THEN 'RISK'
				WHEN sla_utilization < 1.0 THEN 'CRITICAL'
				WHEN sla_utilization < 1.2 THEN 'MILD_DELAY'
				WHEN sla_utilization < 2.0 THEN 'SEVERE_DELAY'
				ELSE 'EXTREME_DELAY' 
			END as zone,
			CAST(sla_utilization * 10 AS INT) as bin_idx
		`).
		Group("label, zone, bin_idx").
		Order("bin_idx asc").
		Scan(&slaHistogram)

	// 2. Delay Histogram
	delayHistogram := []map[string]interface{}{}
	BuildQuery(db, filters).
		Table("orders").
		Where("sla_utilization >= 1.0").
		Select(`
			CASE 
				WHEN delay_hours <= 2 THEN '0-2h'
				WHEN delay_hours <= 6 THEN '2-6h'
				WHEN delay_hours <= 12 THEN '6-12h'
				WHEN delay_hours <= 24 THEN '12-24h'
				WHEN delay_hours <= 48 THEN '24-48h'
				ELSE '48h+'
			END as label,
			count(*) as count,
			CASE 
				WHEN delay_hours <= 2 THEN 1
				WHEN delay_hours <= 6 THEN 2
				WHEN delay_hours <= 12 THEN 3
				WHEN delay_hours <= 24 THEN 4
				WHEN delay_hours <= 48 THEN 5
				ELSE 6
			END as sort_idx
		`).
		Group("label, sort_idx").
		Order("sort_idx asc").
		Scan(&delayHistogram)

	// 3. Aging Buckets
	agingBuckets := []map[string]interface{}{}
	BuildQuery(db, filters).
		Table("orders").
		Where("processed_at IS NULL").
		Select(`
			CASE 
				WHEN aging_hours <= 6 THEN '0-6h'
				WHEN aging_hours <= 12 THEN '6-12h'
				WHEN aging_hours <= 24 THEN '12-24h'
				WHEN aging_hours <= 48 THEN '24-48h'
				WHEN aging_hours <= 72 THEN '48-72h'
				ELSE '72h+'
			END as label,
			count(*) as count,
			CASE 
				WHEN aging_hours <= 6 THEN 1
				WHEN aging_hours <= 12 THEN 2
				WHEN aging_hours <= 24 THEN 3
				WHEN aging_hours <= 48 THEN 4
				WHEN aging_hours <= 72 THEN 5
				ELSE 6
			END as sort_idx
		`).
		Group("label, sort_idx").
		Order("sort_idx asc").
		Scan(&agingBuckets)

	zoneStats := []map[string]interface{}{}
	BuildQuery(db, filters).
		Table("orders").
		Select(`
			CASE 
				WHEN sla_utilization < 0.5 THEN 'SAFE'
				WHEN sla_utilization < 0.9 THEN 'RISK'
				WHEN sla_utilization < 1.0 THEN 'CRITICAL'
				WHEN sla_utilization < 1.2 THEN 'MILD_DELAY'
				WHEN sla_utilization < 2.0 THEN 'SEVERE_DELAY'
				ELSE 'EXTREME_DELAY' 
			END as name,
			count(*) as value
		`).
		Group("name").
		Scan(&zoneStats)

	return map[string]interface{}{
		"sla_histogram":   slaHistogram,
		"delay_histogram": delayHistogram,
		"aging_buckets":   agingBuckets,
		"zones":           zoneStats,
	}
}

func FetchReportcard(db *gorm.DB, dateStr string) map[string]interface{} {
	// 1. Calculate MTD range
	t, err := time.Parse("2006-01-02", dateStr)
	if err != nil {
		t = time.Now()
		dateStr = t.Format("2006-01-02")
	}
	mtdStart := time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, t.Location()).Format("2006-01-02")

	// 2. Fetch User Mapping
	type UserMap struct {
		Username          string `json:"username"`
		AssignedWarehouse string `json:"assigned_warehouse"`
	}
	var users []UserMap
	db.Table("users").Select("username, assigned_warehouse").Scan(&users)
	whToUser := make(map[string]string)
	for _, u := range users {
		if u.AssignedWarehouse != "" {
			whToUser[u.AssignedWarehouse] = u.Username
		}
	}

	// 3. Fetch Daily Stats by Warehouse & OpType
	type row struct {
		Warehouse string  `json:"warehouse"`
		OpType    string  `json:"operation_type"`
		Received  int     `json:"received"`
		InTat     int     `json:"in_tat"`
		Processed int     `json:"processed"` // Orders processed today (Status IN/OUT TAT)
		InTatPct  float64 `json:"in_tat_pct"`
	}
	dailyRows := []row{}
	db.Table("orders").
		Where("date(tat_date) = ?", dateStr).
		Select("warehouse, operation_type as op_type, " +
			"count(*) as received, " +
			"sum(case when sla_utilization < 1.0 then 1 else 0 end) as in_tat, " +
			"count(*) as processed, " + // Assuming all rows for the day are 'processed'
			"(cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as in_tat_pct").
		Group("warehouse, operation_type").
		Scan(&dailyRows)

	// 4. Fetch MTD Stats (Global)
	var mtdGlobal struct {
		InTatPct float64 `json:"in_tat_pct"`
	}
	db.Table("orders").
		Where("date(tat_date) >= ? AND date(tat_date) <= ?", mtdStart, dateStr).
		Select("(cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as in_tat_pct").
		Scan(&mtdGlobal)

	// 5. Fetch Daily Stats (Overall for day)
	var dailyOverall struct {
		InTatPct float64 `json:"in_tat_pct"`
	}
	db.Table("orders").
		Where("date(tat_date) = ?", dateStr).
		Select("(cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as in_tat_pct").
		Scan(&dailyOverall)

	// 6. Fetch Warehouse-specific Daily Overall %
	type whOverall struct {
		Warehouse string  `json:"warehouse"`
		InTatPct  float64 `json:"in_tat_pct"`
	}
	whOveralls := []whOverall{}
	db.Table("orders").
		Where("date(tat_date) = ?", dateStr).
		Select("warehouse, (cast(sum(case when sla_utilization < 1.0 then 1 else 0 end) as float) / count(*)) * 100 as in_tat_pct").
		Group("warehouse").
		Scan(&whOveralls)

	return map[string]interface{}{
		"date":          dateStr,
		"mtd_global":    mtdGlobal.InTatPct,
		"daily_overall": dailyOverall.InTatPct,
		"daily_rows":    dailyRows,
		"wh_overalls":   whOveralls,
		"user_mapping":  whToUser,
	}
}

// ─── KAM BOARD SERVICES ──────────────────────────────────────────────────────

type KamAlert struct {
	Priority string `json:"priority"` // P1, P2, P3
	Message  string `json:"message"`
	Impact   int64  `json:"impact"`
	Action   string `json:"action"`
}

func FetchKamDashboard(db *gorm.DB, f map[string]string) map[string]interface{} {
	// 1. Determine Range
	start := f["start_date"]
	end := f["end_date"]
	if end == "" {
		db.Table("orders").Order("tat_date desc").Limit(1).Pluck("tat_date", &end)
	}

	// Filter builder helper
	applyKamFilters := func(q *gorm.DB) *gorm.DB {
		if start != "" { q = q.Where("tat_date >= ?", start) }
		if end != "" { 
			// Handle both 'YYYY-MM-DD' and 'YYYY-MM-DD HH:MM:SS'
			if len(end) == 10 {
				q = q.Where("tat_date <= ?", end+" 23:59:59")
			} else {
				q = q.Where("tat_date <= ?", end)
			}
		}
		if f["warehouse"] != "" { q = applyMultiFilter(q, "warehouse", f["warehouse"]) }
		if f["channel"] != "" { q = applyMultiFilter(q, "channel", f["channel"]) }
		if f["client"] != "" { q = applyMultiFilter(q, "client", f["client"]) }
		return q
	}

	// Get Yesterday for trend alerts (relative to 'end')
	yesterday := ""
	db.Table("orders").Where("tat_date < ?", end).Order("tat_date desc").Limit(1).Pluck("date(tat_date)", &yesterday)

	// 2. KPI Header (Summed over range)
	var kpi struct {
		TotalOrders  int64   `json:"total_orders"`
		InTatPercent float64 `json:"in_tat_percent"`
	}
	applyKamFilters(db.Table("orders")).
		Select("count(*) as total_orders, (cast(sum(case when status='IN TAT' then 1 else 0 end) as float)/nullif(count(*),0))*100 as in_tat_percent").
		Scan(&kpi)

	// 3. Client Health Table (Aggregated over range)
	clientHealth := []map[string]interface{}{}
	applyKamFilters(db.Table("orders")).
		Select(`
			client,
			COUNT(*) AS total_orders,
			SUM(CASE WHEN status='IN TAT' THEN 1 ELSE 0 END)*100.0/COUNT(*) AS in_tat_pct,
			CASE 
				WHEN SUM(CASE WHEN status='IN TAT' THEN 1 ELSE 0 END)*100.0/COUNT(*) >= 90 THEN 'GREEN'
				WHEN SUM(CASE WHEN status='IN TAT' THEN 1 ELSE 0 END)*100.0/COUNT(*) >= 80 THEN 'AMBER'
				ELSE 'RED'
			END AS risk_level`).
		Group("client").Order("in_tat_pct ASC").Scan(&clientHealth)

	// 4. Risk Orders (Using weighted logic on current active orders in range)
	atRiskOrders := []map[string]interface{}{}
	
	// Dynamically build WHERE clause for filters to inject into Raw SQL
	filterWhere := "1=1"
	params := []interface{}{end + "%"} // for targetDayPattern
	
	if f["warehouse"] != "" {
		whs := strings.Split(f["warehouse"], ",")
		filterWhere += " AND warehouse IN ?"
		params = append(params, whs)
	}
	if f["channel"] != "" {
		chs := strings.Split(f["channel"], ",")
		filterWhere += " AND channel IN ?"
		params = append(params, chs)
	}
	if f["client"] != "" {
		cls := strings.Split(f["client"], ",")
		filterWhere += " AND client IN ?"
		params = append(params, cls)
	}

	// Risk factor params (all use 'end')
	riskParam := end + " 23:59:59"
	params = append(params, riskParam, riskParam, riskParam, riskParam)

	db.Raw(`
		WITH 
		target_orders AS (
			SELECT order_code, client, channel, warehouse, tat_date
			FROM orders 
			WHERE tat_date LIKE ? AND status = 'IN TAT' AND ` + filterWhere + `
		),
		client_risk AS (
			SELECT client, SUM(CASE WHEN status='OUT TAT' THEN 1 ELSE 0 END)*100.0/COUNT(*) AS client_risk
			FROM orders WHERE tat_date <= ? GROUP BY client
		),
		warehouse_risk AS (
			SELECT warehouse, SUM(CASE WHEN status='OUT TAT' THEN 1 ELSE 0 END)*100.0/COUNT(*) AS wh_risk
			FROM orders WHERE tat_date <= ? GROUP BY warehouse
		),
		channel_risk AS (
			SELECT channel, SUM(CASE WHEN status='OUT TAT' THEN 1 ELSE 0 END)*100.0/COUNT(*) AS ch_risk
			FROM orders WHERE tat_date <= ? GROUP BY channel
		),
		combo_risk AS (
			SELECT client, channel, warehouse, SUM(CASE WHEN status='OUT TAT' THEN 1 ELSE 0 END)*100.0/COUNT(*) AS combo_risk
			FROM orders WHERE tat_date <= ? GROUP BY client, channel, warehouse
		)
		SELECT 
			o.order_code, o.client, o.channel, o.warehouse,
			(0.5 * cr.combo_risk + 0.2 * c.client_risk + 0.2 * w.wh_risk + 0.1 * ch.ch_risk) AS risk_score,
			CASE 
				WHEN (0.5 * cr.combo_risk + 0.2 * c.client_risk + 0.2 * w.wh_risk + 0.1 * ch.ch_risk) > 25 THEN '🔴 AT RISK'
				WHEN (0.5 * cr.combo_risk + 0.2 * c.client_risk + 0.2 * w.wh_risk + 0.1 * ch.ch_risk) > 15 THEN '🟡 WATCH'
				ELSE '🟢 SAFE'
			END as predicted_status
		FROM target_orders o
		JOIN combo_risk cr ON o.client=cr.client AND o.channel=cr.channel AND o.warehouse=cr.warehouse
		JOIN client_risk c ON o.client=c.client
		JOIN warehouse_risk w ON o.warehouse=w.warehouse
		JOIN channel_risk ch ON o.channel=ch.channel
		ORDER BY risk_score DESC LIMIT 100`, params...).Scan(&atRiskOrders)

	// 5. Alert Engine Logic (Compare 'end' date vs 'yesterday')
	alerts := []KamAlert{}

	// P1: IN TAT < 80% AND orders > 50 (on end date)
	var latestHealth []map[string]interface{}
	applyKamFilters(db.Table("orders")).
		Where("tat_date LIKE ?", end+"%").
		Select("client, count(*) as count, sum(case when status='IN TAT' then 1 else 0 end)*100.0/count(*) as pct").
		Group("client").Scan(&latestHealth)

	for _, ch := range latestHealth {
		pct := ch["pct"].(float64)
		count := ch["count"].(int64)
		if pct < 80 && count > 50 {
			alerts = append(alerts, KamAlert{
				Priority: "P1",
				Message:  fmt.Sprintf("CRITICAL: Client %s performance dropped to %.1f%% on %s.", ch["client"], pct, end),
				Impact:   count,
				Action:   "Prioritize these orders & Escalate to ops",
			})
		}
	}

	// P1: Daily Drop > 5% (End vs Yesterday)
	if yesterday != "" {
		type trend struct { Client string; Pct float64 }
		var tEnd, tYest []trend
		
		applyKamFilters(db.Table("orders")).Where("tat_date LIKE ?", end+"%").
			Select("client, SUM(CASE WHEN status='IN TAT' THEN 1 ELSE 0 END)*100.0/COUNT(*) as pct").
			Group("client").Scan(&tEnd)
			
		applyKamFilters(db.Table("orders")).Where("tat_date LIKE ?", yesterday+"%").
			Select("client, SUM(CASE WHEN status='IN TAT' THEN 1 ELSE 0 END)*100.0/COUNT(*) as pct").
			Group("client").Scan(&tYest)
		
		yMap := make(map[string]float64)
		for _, v := range tYest { yMap[v.Client] = v.Pct }
		for _, v := range tEnd {
			if yPct, ok := yMap[v.Client]; ok {
				if yPct - v.Pct > 5 {
					alerts = append(alerts, KamAlert{
						Priority: "P1",
						Message:  fmt.Sprintf("CRITICAL: Client %s dropped from %.1f%% (%s) to %.1f%% (%s) IN TAT.", v.Client, yPct, yesterday, v.Pct, end),
						Impact:   0,
						Action:   "Immediate Root Cause Analysis required.",
					})
				}
			}
		}
	}

	// P2: Warehouse OUT TAT > 20% affecting >= 3 clients
	type whIssue struct { Warehouse string; OutTat float64; Clients int64 }
	var whIssues []whIssue
	
	applyKamFilters(db.Table("orders")).Where("tat_date LIKE ?", end+"%").
		Select("warehouse, SUM(CASE WHEN status='OUT TAT' THEN 1 ELSE 0 END)*100.0/COUNT(*) as out_tat, COUNT(DISTINCT client) as clients").
		Group("warehouse").Having("out_tat > 20 AND clients >= 3").Scan(&whIssues)
	for _, w := range whIssues {
		alerts = append(alerts, KamAlert{
			Priority: "P2",
			Message:  fmt.Sprintf("WARNING: Warehouse %s failure rate %.1f%% affecting %d clients.", w.Warehouse, w.OutTat, w.Clients),
			Action:   "Check warehouse bottleneck & reallocate load.",
		})
	}

	// 6. Summary Calculation
	criticalClients := 0
	for _, ch := range clientHealth {
		if ch["risk_level"] == "RED" { criticalClients++ }
	}

	return map[string]interface{}{
		"kpi": map[string]interface{}{
			"total_orders":      kpi.TotalOrders,
			"in_tat_percent":    kpi.InTatPercent,
			"critical_clients":  criticalClients,
			"at_risk_count":     len(atRiskOrders),
		},
		"alerts":        alerts,
		"client_health": clientHealth,
		"at_risk_orders": atRiskOrders,
		"today":         end,
	}
}
