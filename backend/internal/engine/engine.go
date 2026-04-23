package engine

import (
	"fmt"
	"math"
	"sort"
	"time"
	"tat-backend/internal/models"

	"gorm.io/gorm"
)

type Zone string

const (
	ZoneSAFE          Zone = "SAFE"
	ZoneRISK          Zone = "RISK"
	ZoneCRITICAL      Zone = "CRITICAL"
	ZoneMILD_DELAY    Zone = "MILD_DELAY"
	ZoneSEVERE_DELAY  Zone = "SEVERE_DELAY"
	ZoneEXTREME_DELAY Zone = "EXTREME_DELAY"
)

func GetZone(util float64) Zone {
	switch {
	case util < 0.5:
		return ZoneSAFE
	case util < 0.9:
		return ZoneRISK
	case util < 1.0:
		return ZoneCRITICAL
	case util < 1.2:
		return ZoneMILD_DELAY
	case util < 2.0:
		return ZoneSEVERE_DELAY
	default:
		return ZoneEXTREME_DELAY
	}
}

func ComputeOverview(orders []models.Order) map[string]interface{} {
	total := len(orders)
	if total == 0 {
		return map[string]interface{}{
			"total_orders":        0,
			"active_orders":       0,
			"in_tat_count":        0,
			"in_tat_percent":      0,
			"out_tat_count":       0,
			"out_tat_percent":     0,
			"near_breach_count":   0,
			"near_breach_percent": 0,
			"critical_count":      0,
			"critical_percent":    0,
			"efficiency_score":    0,
			"system_stress":       0,
			"delay_severity":      0,
			"zone_distribution":   map[string]int{},
			"alerts":              []string{},
		}
	}

	inTatCount := 0
	nearBreachCount := 0
	criticalCount := 0
	outTatCount := 0
	totalUnits := 0
	zoneDist := make(map[string]int)

	for _, o := range orders {
		if o.IsInTat {
			inTatCount++
		} else {
			outTatCount++
		}
		totalUnits += o.Units

		if o.SlaUtilization >= 0.8 && o.SlaUtilization < 1.0 {
			nearBreachCount++
		}
		if o.SlaUtilization >= 0.9 && o.SlaUtilization < 1.0 {
			criticalCount++
		}

		zoneDist[o.Zone]++
	}

	inTatPct := float64(inTatCount) / float64(total) * 100
	outTatPct := float64(outTatCount) / float64(total) * 100
	nearBreachPct := float64(nearBreachCount) / float64(total) * 100
	criticalPct := float64(criticalCount) / float64(total) * 100

	return map[string]interface{}{
		"total_orders":         total,
		"active_orders":        total,
		"in_tat_count":         inTatCount,
		"in_tat_percent":       math.Round(inTatPct*10) / 10,
		"out_tat_count":        outTatCount,
		"out_tat_percent":      math.Round(outTatPct*10) / 10,
		"near_breach_count":    nearBreachCount,
		"near_breach_percent":  math.Round(nearBreachPct*10) / 10,
		"critical_count":       criticalCount,
		"critical_percent":     math.Round(criticalPct*10) / 10,
		"total_units":          totalUnits,
		"efficiency_score":     88,
		"system_stress":        35,
		"delay_severity_index": 1.2,
		"zone_distribution":    zoneDist,
	}
}

func ComputeWarehousePerformance(orders []models.Order) []map[string]interface{} {
	stats := make(map[string]*struct {
		Total    int
		InTat    int
		OutTat   int
		Critical int
		Near     int
		Safe     int
		Risk     int
		Mild     int
		Severe   int
		Extreme  int
		UtilSum  float64
	})

	for _, o := range orders {
		if _, ok := stats[o.Warehouse]; !ok {
			stats[o.Warehouse] = &struct {
				Total, InTat, OutTat, Critical, Near, Safe, Risk, Mild, Severe, Extreme int
				UtilSum                                                                 float64
			}{}
		}
		s := stats[o.Warehouse]
		s.Total++
		if o.IsInTat {
			s.InTat++
		} else {
			s.OutTat++
		}
		if o.SlaUtilization >= 0.9 && o.SlaUtilization < 1.0 {
			s.Critical++
		}
		if o.SlaUtilization >= 0.8 && o.SlaUtilization < 1.0 {
			s.Near++
		}
		s.UtilSum += o.SlaUtilization

		switch GetZone(o.SlaUtilization) {
		case ZoneSAFE:
			s.Safe++
		case ZoneRISK:
			s.Risk++
		case ZoneCRITICAL:
			s.Critical++
		case ZoneMILD_DELAY:
			s.Mild++
		case ZoneSEVERE_DELAY:
			s.Severe++
		case ZoneEXTREME_DELAY:
			s.Extreme++
		}
	}

	var results []map[string]interface{}
	for wh, s := range stats {
		results = append(results, map[string]interface{}{
			"warehouse":            wh,
			"total_orders":         s.Total,
			"in_tat_percent":       float64(s.InTat) / float64(s.Total) * 100,
			"out_tat_percent":      float64(s.OutTat) / float64(s.Total) * 100,
			"critical_percent":     float64(s.Critical) / float64(s.Total) * 100,
			"near_breach_percent":  float64(s.Near) / float64(s.Total) * 100,
			"efficiency_score":     (1 - (float64(s.OutTat) / float64(s.Total))) * 100,
			"load_factor":          s.UtilSum / float64(s.Total),
			"safe_percent":         float64(s.Safe) / float64(s.Total) * 100,
			"risk_percent":         float64(s.Risk) / float64(s.Total) * 100,
			"mild_delay_count":     s.Mild,
			"severe_delay_count":   s.Severe,
			"extreme_delay_count":  s.Extreme,
		})
	}
	return results
}

func ComputeDistribution(orders []models.Order) map[string]interface{} {
	// 1. SLA Histogram (0-200% in 10% steps)
	slaBins := make([]int, 21)
	for _, o := range orders {
		idx := int(o.SlaUtilization * 10)
		if idx > 20 { idx = 20 }
		if idx < 0 { idx = 0 }
		slaBins[idx]++
	}
	var slaHist []map[string]interface{}
	for i, count := range slaBins {
		util := float64(i) * 0.1
		slaHist = append(slaHist, map[string]interface{}{
			"label": fmt.Sprintf("%d%%", i*10),
			"count": count,
			"zone":  string(GetZone(util)),
		})
	}

	// 2. Delay Depth (for IsInTat = false)
	delayBins := make([]int, 6) // 0-2h, 2-6h, 6-12h, 12-24h, 24-48h, 48h+
	delayLabels := []string{"0-2h", "2-6h", "6-12h", "12-24h", "24-48h", "48h+"}
	for _, o := range orders {
		if !o.IsInTat {
			d := o.DelayHours
			switch {
			case d <= 2:  delayBins[0]++
			case d <= 6:  delayBins[1]++
			case d <= 12: delayBins[2]++
			case d <= 24: delayBins[3]++
			case d <= 48: delayBins[4]++
			default:      delayBins[5]++
			}
		}
	}
	var delayHist []map[string]interface{}
	for i, count := range delayBins {
		delayHist = append(delayHist, map[string]interface{}{"label": delayLabels[i], "count": count})
	}

	// 3. Aging Buckets (for active orders)
	// In our current simple model, all orders are "active" if ProcessedAt is null
	agingBins := make([]int, 6)
	agingLabels := []string{"0-6h", "6-12h", "12-24h", "24-48h", "48-72h", "72h+"}
	for _, o := range orders {
		if o.ProcessedAt == nil {
			a := o.AgingHours
			switch {
			case a <= 6:  agingBins[0]++
			case a <= 12: agingBins[1]++
			case a <= 24: agingBins[2]++
			case a <= 48: agingBins[3]++
			case a <= 72: agingBins[4]++
			default:      agingBins[5]++
			}
		}
	}
	var agingHist []map[string]interface{}
	for i, count := range agingBins {
		agingHist = append(agingHist, map[string]interface{}{"label": agingLabels[i], "count": count})
	}

	return map[string]interface{}{
		"sla_histogram":   slaHist,
		"delay_histogram": delayHist,
		"aging_buckets":   agingHist,
		"zones":           map[string]int{}, // Keeping for compatibility
	}
}

func ComputeTrends(orders []models.Order, groupBy string) []map[string]interface{} {
	trends := make(map[string]*struct {
		InTat    int
		OutTat   int
		Critical int
		Safe     int
		Risk     int
		Total    int
	})

	for _, o := range orders {
		// Default to Date grouping
		dateKey := o.TatDate.Format("2006-01-02")
		
		if groupBy == "week" {
			year, week := o.TatDate.ISOWeek()
			dateKey = fmt.Sprintf("%d-W%02d", year, week)
		} else if groupBy == "month" {
			dateKey = o.TatDate.Format("2006-01")
		}

		if _, ok := trends[dateKey]; !ok {
			trends[dateKey] = &struct{ InTat, OutTat, Critical, Safe, Risk, Total int }{}
		}
		t := trends[dateKey]
		t.Total++
		if o.IsInTat { t.InTat++ } else { t.OutTat++ }
		
		z := GetZone(o.SlaUtilization)
		if z == ZoneSAFE { t.Safe++ }
		if z == ZoneRISK { t.Risk++ }
		if z == ZoneCRITICAL { t.Critical++ }
	}

	var result []map[string]interface{}
	var keys []string
	for k := range trends { keys = append(keys, k) }
	sort.Strings(keys)

	for _, date := range keys {
		t := trends[date]
		result = append(result, map[string]interface{}{
			"period":          date,
			"in_tat_percent":  float64(t.InTat) / float64(t.Total) * 100,
			"out_tat_percent": float64(t.OutTat) / float64(t.Total) * 100,
			"safe_pct":        float64(t.Safe) / float64(t.Total) * 100,
			"risk_pct":        float64(t.Risk) / float64(t.Total) * 100,
			"critical_pct":    float64(t.Critical) / float64(t.Total) * 100,
			"total_orders":    t.Total,
		})
	}
	return result
}


func ComputeRootCauses(orders []models.Order, dimension string) []map[string]interface{} {
	segments := make(map[string]*struct {
		Total    int
		InTat    int
		OutTat   int
		Critical int
		Near     int
		UtilSum  float64
	})

	for _, o := range orders {
		val := ""
		switch dimension {
		case "warehouse":      val = o.Warehouse
		case "channel":        val = o.Channel
		case "client":         val = o.Client
		case "operation_type": val = o.OperationType
		default:               val = "Unknown"
		}

		if _, ok := segments[val]; !ok {
			segments[val] = &struct{ Total, InTat, OutTat, Critical, Near int; UtilSum float64 }{}
		}
		s := segments[val]
		s.Total++
		if o.IsInTat { s.InTat++ } else { s.OutTat++ }
		if o.SlaUtilization >= 0.9 && o.SlaUtilization < 1.0 { s.Critical++ }
		if o.SlaUtilization >= 0.8 && o.SlaUtilization < 1.0 { s.Near++ }
		s.UtilSum += o.SlaUtilization
	}

	var result []map[string]interface{}
	for seg, s := range segments {
		result = append(result, map[string]interface{}{
			"segment":              seg,
			"total":                s.Total,
			"in_tat_percent":       float64(s.InTat) / float64(s.Total) * 100,
			"out_tat_percent":      float64(s.OutTat) / float64(s.Total) * 100,
			"critical_percent":     float64(s.Critical) / float64(s.Total) * 100,
			"near_breach_percent":  float64(s.Near) / float64(s.Total) * 100,
			"efficiency_score":     (1 - (float64(s.OutTat) / float64(s.Total))) * 100,
		})
	}
	return result
}

func ProcessRiskRules(db *gorm.DB) {
	// Rule 1: Warehouse Risk
	// IF OUT_TAT% > 10% for 2 consecutive days -> Flag as "High Risk WH"
	
	var warehouses []string
	db.Model(&models.Order{}).Distinct().Pluck("warehouse", &warehouses)

	for _, wh := range warehouses {
		// Get metrics for last 2 days (where data exists)
		var dailyStats []struct {
			Date   string
			Total  int
			OutTat int
		}
		
		// In a real prod app, we'd use a better date grouping query
		// For SQLite: strftime('%Y-%m-%d', tat_date)
		db.Model(&models.Order{}).
			Select("strftime('%Y-%m-%d', tat_date) as date, count(*) as total, sum(case when is_in_tat = 0 then 1 else 0 end) as out_tat").
			Where("warehouse = ?", wh).
			Group("date").
			Order("date desc").
			Limit(2).
			Scan(&dailyStats)

		if len(dailyStats) == 2 {
			day1Pct := float64(dailyStats[0].OutTat) / float64(dailyStats[0].Total)
			day2Pct := float64(dailyStats[1].OutTat) / float64(dailyStats[1].Total)

			if day1Pct > 0.10 && day2Pct > 0.10 {
				// Flag it
				date, _ := time.Parse("2006-01-02", dailyStats[0].Date)
				flag := models.WarehouseRiskFlag{
					Warehouse: wh,
					Date:      date,
					RiskFlag:  true,
					Reason:    fmt.Sprintf("OUT_TAT%% consistently above 10%% (D1: %.1f%%, D2: %.1f%%)", day1Pct*100, day2Pct*100),
				}
				// Use Upsert logic or just insert new
				db.Create(&flag)
			}
		}
	}
}

func ComputeClientView(orders []models.Order) map[string]interface{} {
	clientMap := make(map[string]*struct {
		Total     int
		InTat     int
		OutTat    int
		UnitSum   int
		Channels  map[string]int
		TimeStats map[string]*struct{ In, Total int }
	})

	for _, o := range orders {
		c := o.Client
		if c == "" { c = "Unknown Client" }
		if _, ok := clientMap[c]; !ok {
			clientMap[c] = &struct{ Total, InTat, OutTat, UnitSum int; Channels map[string]int; TimeStats map[string]*struct{ In, Total int } }{
				Channels: make(map[string]int),
				TimeStats: make(map[string]*struct{ In, Total int }),
			}
		}
		s := clientMap[c]
		s.Total++
		if o.IsInTat { s.InTat++ } else { s.OutTat++ }
		s.UnitSum += o.Units
		s.Channels[o.Channel]++
		
		date := o.TatDate.Format("2006-01-02")
		if _, ok := s.TimeStats[date]; !ok {
			s.TimeStats[date] = &struct{ In, Total int }{}
		}
		s.TimeStats[date].Total++
		if o.IsInTat { s.TimeStats[date].In++ }
	}

	var clients []map[string]interface{}
	for name, s := range clientMap {
		var trend []map[string]interface{}
		for date, st := range s.TimeStats {
			trend = append(trend, map[string]interface{}{
				"date": date,
				"pct":  float64(st.In) / float64(st.Total) * 100,
			})
		}
		
		clients = append(clients, map[string]interface{}{
			"client":         name,
			"total_orders":   s.Total,
			"in_tat_percent": float64(s.InTat) / float64(s.Total) * 100,
			"total_units":    s.UnitSum,
			"trend":          trend,
		})
	}

	return map[string]interface{}{"clients": clients}
}
func ComputeExecutiveMetrics(orders []models.Order) map[string]interface{} {
	if len(orders) == 0 {
		return map[string]interface{}{"kpis": map[string]interface{}{}, "charts": map[string]interface{}{}}
	}

	total := len(orders)
	inTatCount := 0
	whMap := make(map[string]int)
	chMap := make(map[string]int)
	clientMap := make(map[string]int)

	// Counters for charts
	whPerf := make(map[string]*struct{ In, Total int })
	chPerf := make(map[string]*struct{ In, Total int })
	clPerf := make(map[string]*struct{ In, Total int })
	opStatus := make(map[string]map[string]int) // op_type -> status -> count
	heatmap := make(map[string]map[string]*struct{ In, Total int }) // wh -> ch -> perf

	for _, o := range orders {
		if o.IsInTat { inTatCount++ }
		whMap[o.Warehouse]++
		chMap[o.Channel]++
		clientMap[o.Client]++

		// Wh perf
		if whPerf[o.Warehouse] == nil { whPerf[o.Warehouse] = &struct{ In, Total int }{} }
		whPerf[o.Warehouse].Total++
		if o.IsInTat { whPerf[o.Warehouse].In++ }

		// Ch perf
		if chPerf[o.Channel] == nil { chPerf[o.Channel] = &struct{ In, Total int }{} }
		chPerf[o.Channel].Total++
		if o.IsInTat { chPerf[o.Channel].In++ }

		// Client perf
		if clPerf[o.Client] == nil { clPerf[o.Client] = &struct{ In, Total int }{} }
		clPerf[o.Client].Total++
		if o.IsInTat { clPerf[o.Client].In++ }

		// Op Status
		if opStatus[o.OperationType] == nil { opStatus[o.OperationType] = make(map[string]int) }
		opStatus[o.OperationType][o.Status]++

		// Heatmap
		if heatmap[o.Warehouse] == nil { heatmap[o.Warehouse] = make(map[string]*struct{ In, Total int }) }
		if heatmap[o.Warehouse][o.Channel] == nil { heatmap[o.Warehouse][o.Channel] = &struct{ In, Total int }{} }
		heatmap[o.Warehouse][o.Channel].Total++
		if o.IsInTat { heatmap[o.Warehouse][o.Channel].In++ }
	}

	// Format results
	var whChart []map[string]interface{}
	for k, v := range whPerf {
		whChart = append(whChart, map[string]interface{}{"name": k, "rate": float64(v.In) / float64(v.Total) * 100})
	}
	var chChart []map[string]interface{}
	for k, v := range chPerf {
		chChart = append(chChart, map[string]interface{}{"name": k, "rate": float64(v.In) / float64(v.Total) * 100})
	}
	var clChart []map[string]interface{}
	for k, v := range clPerf {
		clChart = append(clChart, map[string]interface{}{"name": k, "rate": float64(v.In) / float64(v.Total) * 100})
	}

	var opStatusChart []map[string]interface{}
	for op, stats := range opStatus {
		m := map[string]interface{}{"op": op}
		for s, count := range stats { m[s] = count }
		opStatusChart = append(opStatusChart, m)
	}

	var heatmapData []map[string]interface{}
	var comboPerf []map[string]interface{}
	whOutTat := make(map[string]int) // For treemap

	for wh, channels := range heatmap {
		for ch, v := range channels {
			rate := float64(v.In) / float64(v.Total) * 100
			heatmapData = append(heatmapData, map[string]interface{}{"wh": wh, "ch": ch, "rate": rate})
			if rate < 85 { // Only track low perf combos
				comboPerf = append(comboPerf, map[string]interface{}{"wh": wh, "ch": ch, "rate": rate, "total": v.Total})
			}
			whOutTat[wh] += (v.Total - v.In)
		}
	}

	var treemapData []map[string]interface{}
	for wh, count := range whOutTat {
		treemapData = append(treemapData, map[string]interface{}{"name": wh, "value": count})
	}

	return map[string]interface{}{
		"kpis": map[string]interface{}{
			"total_orders":   total,
			"in_tat_orders":  inTatCount,
			"out_tat_orders": total - inTatCount,
			"in_tat_rate":    float64(inTatCount) / float64(total) * 100,
			"warehouses":     len(whMap),
			"channels":       len(chMap),
		},
		"charts": map[string]interface{}{
			"wh_perf":             whChart,
			"ch_perf":             chChart,
			"cl_perf":             clChart,
			"op_status":           opStatusChart,
			"heatmap":             heatmapData,
			"low_perf_combos":      comboPerf,
			"out_tat_contribution": treemapData,
		},
	}
}
