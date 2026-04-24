package handlers

import (
	"encoding/csv"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"tat-backend/internal/engine"
	"tat-backend/internal/models"
	"tat-backend/internal/services"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"gorm.io/gorm"
)

var jwtKey = []byte("tat_secret_key")

type Claims struct {
	Username          string `json:"username"`
	Role              string `json:"role"`
	AssignedWarehouse string `json:"assigned_warehouse"`
	AllowedPages      string `json:"allowed_pages"`
	jwt.RegisteredClaims
}

func SetupRoutes(r *gin.Engine) {
	r.Use(CORSMiddleware())
	
	r.POST("/api/login", loginHandler)
	
	api := r.Group("/api")
	api.Use(AuthMiddleware())
	{
		api.POST("/upload", uploadHandler)
		api.GET("/upload/history", getUploadHistory)
		api.GET("/dashboard/summary", dashboardSummaryHandler)
		api.GET("/metrics/overview", metricsOverview)
		api.GET("/metrics/warehouse", warehouseMetrics)
		api.GET("/metrics/distribution", distributionMetrics)
		api.GET("/metrics/trends", trendsMetrics)
		api.GET("/metrics/reportcard", reportcardHandler)
		api.GET("/health", health)
		api.GET("/filters", filtersHandler)
		api.GET("/risk/orders", riskOrdersHandler)
		api.GET("/metrics/root-cause", rootCauseHandler)
		api.GET("/metrics/client", clientMetrics)
		api.GET("/metrics/executive", executiveMetrics)
		api.GET("/kam/dashboard", kamDashboardHandler)
		api.GET("/export", exportHandler)
		api.GET("/download/error/:filename", downloadErrorFileHandler)
		api.DELETE("/data/wipe", wipeDataHandler)

		// Admin - User Management
		admin := api.Group("/admin")
		admin.Use(AdminOnlyMiddleware())
		{
			admin.GET("/users", listUsersHandler)
			admin.POST("/users", registerUserHandler)
			admin.PUT("/users/:id", updateUserHandler)
			admin.DELETE("/users/:id", deleteUserHandler)
			admin.GET("/warehouses", getUniqueWarehousesHandler)
		}
	}
}

func loginHandler(c *gin.Context) {
	var input struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid input"})
		return
	}

	var user models.User
	if err := DB.Where("username = ?", input.Username).First(&user).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid credentials"})
		return
	}

	// Simple plain text check for now (or compare using bcrypt if we migrate)
	if user.Password != input.Password {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid credentials"})
		return
	}

	expirationTime := time.Now().Add(24 * time.Hour)
	claims := &Claims{
		Username:          user.Username,
		Role:              user.Role,
		AssignedWarehouse: user.AssignedWarehouse,
		AllowedPages:      user.AllowedPages,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(expirationTime),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	tokenString, err := token.SignedString(jwtKey)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not create token"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"token": tokenString,
		"user": gin.H{
			"username":           user.Username,
			"role":               user.Role,
			"assigned_warehouse": user.AssignedWarehouse,
			"allowed_pages":      user.AllowedPages,
		},
	})
}

func AuthMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		tokenString := c.GetHeader("Authorization")
		if tokenString == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Authorization header required"})
			c.Abort()
			return
		}

		claims := &Claims{}
		token, err := jwt.ParseWithClaims(tokenString, claims, func(token *jwt.Token) (interface{}, error) {
			return jwtKey, nil
		})

		if err != nil || !token.Valid {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid token"})
			c.Abort()
			return
		}

		c.Set("username", claims.Username)
		c.Set("role", claims.Role)
		c.Set("assigned_warehouse", claims.AssignedWarehouse)
		c.Set("allowed_pages", claims.AllowedPages)
		c.Next()
	}
}

func AdminOnlyMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		role := c.GetString("role")
		if role != "ADMIN" {
			c.JSON(http.StatusForbidden, gin.H{"error": "Admin access required"})
			c.Abort()
			return
		}
		c.Next()
	}
}

func CORSMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Content-Type, Authorization")
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}
		c.Next()
	}
}

var DB *gorm.DB

func InitDB() {
	DB = services.ConnectDB()
	DB.AutoMigrate(&models.Order{}, &models.UploadLog{}, &models.WarehouseRiskFlag{}, &models.User{})
	
	// Create strategic performance indexes
	services.InitPerformanceIndexes(DB)

	// Ensure storage directory exists
	os.MkdirAll("storage/errors", 0755)
	
	seedUsers()
}

func seedUsers() {
	var count int64
	DB.Model(&models.User{}).Count(&count)
	if count == 0 {
		users := []models.User{
			{Username: "admin", Password: "password123", Role: "ADMIN"},
			{Username: "kam", Password: "password123", Role: "KAM"},
			{Username: "wh_mumbai", Password: "password123", Role: "WH_USER", AssignedWarehouse: "MUMBAI-WH1"},
		}
		for _, u := range users {
			DB.Create(&u)
		}
	}
}

func uploadHandler(c *gin.Context) {
	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	f, err := file.Open()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	defer f.Close()

	dryRun := c.Query("dry_run") == "true"
	username := c.GetString("username")
	if username == "" {
		username = "System"
	}
	result := services.IngestFile(f, file.Filename, dryRun, username)
	
	if !dryRun && result["status"] == "SUCCESS" {
		services.InvalidateCache("metrics:*")
	}

	c.JSON(http.StatusOK, result)
}

func getUploadHistory(c *gin.Context) {
	var history []models.UploadLog
	DB.Order("timestamp desc").Limit(20).Find(&history)
	c.JSON(http.StatusOK, gin.H{"history": history})
}

func metricsOverview(c *gin.Context) {
	filters := parseFilters(c)
	cacheKey := services.GenerateCacheKey("metrics:overview", filters)
	
	var overview map[string]interface{}
	if services.GetCache(cacheKey, &overview) {
		c.JSON(http.StatusOK, overview)
		return
	}

	stats := services.FetchOverviewStats(DB, filters)
	overview = engine.FormatOverview(stats)
	services.SetCache(cacheKey, overview, 24*time.Hour)
	c.JSON(http.StatusOK, overview)
}

func health(c *gin.Context) {
	var count int64
	DB.Model(&models.Order{}).Count(&count)
	c.JSON(http.StatusOK, gin.H{"status": "ok", "total_orders": count})
}

func filtersHandler(c *gin.Context) {
	filters := parseFilters(c)
	result := services.GetFilters(DB, filters)
	c.JSON(http.StatusOK, result)
}

func riskOrdersHandler(c *gin.Context) {
	filters := parseFilters(c)
	limit := 30
	if l := c.Query("limit"); l != "" {
		if ll, err := strconv.Atoi(l); err == nil {
			limit = ll
		}
	}
	orders := services.GetRiskOrders(DB, limit, filters)
	c.JSON(http.StatusOK, gin.H{"orders": orders})
}

func rootCauseHandler(c *gin.Context) {
	filters := parseFilters(c)
	groupBy := c.DefaultQuery("group_by", "warehouse")
	
	var results []map[string]interface{}
	services.BuildQuery(DB, filters).
		Select(fmt.Sprintf("%s as segment, "+
			"count(*) as total, "+
			"(cast(sum(case when is_in_tat = 1 then 1 else 0 end) as float) / count(*)) * 100 as in_tat_percent, "+
			"(cast(sum(case when is_in_tat = 0 then 1 else 0 end) as float) / count(*)) * 100 as out_tat_percent, "+
			"(cast(sum(case when zone = 'CRITICAL' then 1 else 0 end) as float) / count(*)) * 100 as critical_percent, "+
			"(cast(sum(case when sla_utilization > 0.7 then 1 else 0 end) as float) / count(*)) * 100 as near_breach_percent, "+
			"avg(sla_utilization) * 100 as efficiency_score", groupBy)).
		Group(groupBy).
		Order("out_tat_percent desc").
		Scan(&results)

	c.JSON(http.StatusOK, gin.H{"segments": results})
}

func warehouseMetrics(c *gin.Context) {
	filters := parseFilters(c)
	cacheKey := services.GenerateCacheKey("metrics:warehouse", filters)

	var result []map[string]interface{}
	if services.GetCache(cacheKey, &result) {
		c.JSON(http.StatusOK, gin.H{"warehouses": result})
		return
	}

	result = services.FetchWarehousePerformance(DB, filters)
	services.SetCache(cacheKey, result, 24*time.Hour)
	c.JSON(http.StatusOK, gin.H{"warehouses": result})
}

func dashboardSummaryHandler(c *gin.Context) {
	filters := parseFilters(c)
	cacheKey := services.GenerateCacheKey("metrics:summary", filters)
	
	var result map[string]interface{}
	if services.GetCache(cacheKey, &result) {
		c.JSON(http.StatusOK, result)
		return
	}

	summary := services.FetchDashboardSummary(DB, filters)
	
	// Format the overview part using our high-speed engine
	if ov, ok := summary["overview"].(models.DashboardStats); ok {
		summary["overview"] = gin.H{
			"kpis":   engine.FormatOverview(ov),
			"charts": summary["charts"],
		}
	}

	services.SetCache(cacheKey, summary, 24*time.Hour)
	c.JSON(http.StatusOK, summary)
}

func distributionMetrics(c *gin.Context) {
	filters := parseFilters(c)
	cacheKey := services.GenerateCacheKey("metrics:distribution", filters)

	var result map[string]interface{}
	if services.GetCache(cacheKey, &result) {
		c.JSON(http.StatusOK, result)
		return
	}

	result = services.FetchDistributionStats(DB, filters)
	services.SetCache(cacheKey, result, 24*time.Hour)
	c.JSON(http.StatusOK, result)
}

func reportcardHandler(c *gin.Context) {
	date := c.Query("date")
	if date == "" {
		date = time.Now().Format("2006-01-02")
	}
	
	result := services.FetchReportcard(DB, date)
	c.JSON(http.StatusOK, result)
}

func kamDashboardHandler(c *gin.Context) {
	filters := parseFilters(c)
	result := services.FetchKamDashboard(DB, filters)
	c.JSON(http.StatusOK, result)
}

func trendsMetrics(c *gin.Context) {
	filters := parseFilters(c)
	groupBy := c.DefaultQuery("group_by", "date")
	cacheKey := services.GenerateCacheKey("metrics:trends:"+groupBy, filters)

	var result []map[string]interface{}
	if services.GetCache(cacheKey, &result) {
		c.JSON(http.StatusOK, gin.H{"trends": result})
		return
	}

	result = services.FetchTrends(DB, filters, groupBy)
	services.SetCache(cacheKey, result, 24*time.Hour)
	c.JSON(http.StatusOK, gin.H{"trends": result})
}


func clientMetrics(c *gin.Context) {
	filters := parseFilters(c)
	result := services.FetchClientPerformance(DB, filters)
	c.JSON(http.StatusOK, gin.H{"clients": result})
}

func executiveMetrics(c *gin.Context) {
	filters := parseFilters(c)
	cacheKey := services.GenerateCacheKey("metrics:executive", filters)
	
	var result map[string]interface{}
	if services.GetCache(cacheKey, &result) {
		c.JSON(http.StatusOK, result)
		return
	}

	rows := services.FetchOrders(DB, filters)
	result = engine.ComputeExecutiveMetrics(rows)
	services.SetCache(cacheKey, result, 24*time.Hour)
	c.JSON(http.StatusOK, result)
}

func exportHandler(c *gin.Context) {
	filters := parseFilters(c)
	
	c.Header("Content-Type", "text/csv")
	c.Header("Content-Disposition", "attachment;filename=tat_full_audit_export.csv")

	writer := csv.NewWriter(c.Writer)
	defer writer.Flush()

	// Header row
	writer.Write([]string{"OrderID", "TatDate", "Warehouse", "Channel", "Client", "OperationType", "Status", "Units", "SlaUtilization", "Zone", "RiskScore", "Remarks"})

	// Use cursor to fetch ALL rows without OOM
	rows, err := services.BuildQuery(DB, filters).Rows()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Export failed"})
		return
	}
	defer rows.Close()

	for rows.Next() {
		var o models.Order
		DB.ScanRows(rows, &o)
		
		writer.Write([]string{
			o.OrderID,
			o.TatDate.Format("2006-01-02"),
			o.Warehouse,
			o.Channel,
			o.Client,
			o.OperationType,
			o.Status,
			strconv.Itoa(o.Units),
			fmt.Sprintf("%.2f", o.SlaUtilization),
			o.Zone,
			fmt.Sprintf("%.3f", o.RiskScore),
			o.Remarks,
		})
	}
}

func parseFilters(c *gin.Context) map[string]string {
	filters := make(map[string]string)
	
	// Role-Based Data Scoping
	role := c.GetString("role")
	assignedWH := c.GetString("assigned_warehouse")
	
	if role == "WH_USER" && assignedWH != "" {
		filters["warehouse"] = assignedWH
	} else if w := c.Query("warehouse"); w != "" {
		filters["warehouse"] = w
	}
	
	params := []string{"client", "channel", "operation_type", "status", "date_from", "date_to"}
	for _, p := range params {
		if val := c.Query(p); val != "" {
			filters[p] = val
		}
	}
	return filters
}

func wipeDataHandler(c *gin.Context) {
	role := c.GetString("role")
	if role != "ADMIN" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Only administrators can reset the engine"})
		return
	}

	tx := DB.Begin()
	tx.Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(&models.Order{})
	tx.Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(&models.UploadLog{})
	tx.Session(&gorm.Session{AllowGlobalUpdate: true}).Delete(&models.WarehouseRiskFlag{})
	
	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to wipe data: " + err.Error()})
		return
	}

	services.InvalidateCache("*")
	c.JSON(http.StatusOK, gin.H{"status": "SUCCESS", "message": "Engine reset complete. All transaction data cleared."})
}

func downloadErrorFileHandler(c *gin.Context) {
	filename := c.Param("filename")
	filePath := filepath.Join("storage", "errors", filename)
	c.FileAttachment(filePath, filename)
}

func listUsersHandler(c *gin.Context) {
	var users []models.User
	DB.Find(&users)
	c.JSON(http.StatusOK, users)
}

func registerUserHandler(c *gin.Context) {
	var input struct {
		Username          string `json:"username"`
		Password          string `json:"password"`
		Role              string `json:"role"`
		AssignedWarehouse string `json:"assigned_warehouse"`
		AllowedPages      string `json:"allowed_pages"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	user := models.User{
		Username:          input.Username,
		Password:          input.Password, // keeping it simple for now, can add bcrypt later if needed
		Role:              input.Role,
		AssignedWarehouse: input.AssignedWarehouse,
		AllowedPages:      input.AllowedPages,
	}

	if err := DB.Create(&user).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Could not create user: " + err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "User registered successfully"})
}

func updateUserHandler(c *gin.Context) {
	id := c.Param("id")
	var input struct {
		Role              string `json:"role"`
		AssignedWarehouse string `json:"assigned_warehouse"`
		AllowedPages      string `json:"allowed_pages"`
		Password          string `json:"password"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var user models.User
	if err := DB.First(&user, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
		return
	}

	user.Role = input.Role
	user.AssignedWarehouse = input.AssignedWarehouse
	user.AllowedPages = input.AllowedPages
	if input.Password != "" {
		user.Password = input.Password
	}

	DB.Save(&user)
	c.JSON(http.StatusOK, user)
}

func deleteUserHandler(c *gin.Context) {
	id := c.Param("id")
	DB.Delete(&models.User{}, id)
	c.JSON(http.StatusOK, gin.H{"message": "User deleted"})
}

func getUniqueWarehousesHandler(c *gin.Context) {
	var warehouses []string
	DB.Model(&models.Order{}).Distinct().Pluck("warehouse", &warehouses)
	c.JSON(http.StatusOK, warehouses)
}
