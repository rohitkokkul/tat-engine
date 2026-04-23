package handlers

import (
	"encoding/csv"
	"fmt"
	"net/http"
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
	jwt.RegisteredClaims
}

func SetupRoutes(r *gin.Engine) {
	r.Use(CORSMiddleware())
	
	r.POST("/api/login", loginHandler)
	
	api := r.Group("/api")
	api.Use(AuthMiddleware())
	{
		api.POST("/upload", uploadHandler)
		api.GET("/metrics/overview", metricsOverview)
		api.GET("/metrics/warehouse", warehouseMetrics)
		api.GET("/metrics/distribution", distributionMetrics)
		api.GET("/metrics/trends", trendsMetrics)
		api.GET("/health", health)
		api.GET("/filters", filtersHandler)
		api.GET("/risk/orders", riskOrdersHandler)
		api.GET("/metrics/root-cause", rootCauseHandler)
		api.GET("/metrics/client", clientMetrics)
		api.GET("/metrics/executive", executiveMetrics)
		api.GET("/export", exportHandler)
		api.DELETE("/data/wipe", wipeDataHandler)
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
	if err := DB.Where("username = ? AND password = ?", input.Username, input.Password).First(&user).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid credentials"})
		return
	}

	expirationTime := time.Now().Add(24 * time.Hour)
	claims := &Claims{
		Username:          user.Username,
		Role:              user.Role,
		AssignedWarehouse: user.AssignedWarehouse,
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
	result := services.IngestFile(f, file.Filename, dryRun)
	
	if !dryRun && result["status"] == "SUCCESS" {
		services.InvalidateCache("metrics:*")
	}

	c.JSON(http.StatusOK, result)
}

func metricsOverview(c *gin.Context) {
	filters := parseFilters(c)
	cacheKey := services.GenerateCacheKey("metrics:overview", filters)
	
	var overview map[string]interface{}
	if services.GetCache(cacheKey, &overview) {
		c.JSON(http.StatusOK, overview)
		return
	}

	rows := services.FetchOrders(DB, filters)
	overview = engine.ComputeOverview(rows)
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
	rows := services.FetchOrders(DB, filters)
	result := engine.ComputeRootCauses(rows, groupBy)
	c.JSON(http.StatusOK, gin.H{"segments": result})
}

func warehouseMetrics(c *gin.Context) {
	filters := parseFilters(c)
	cacheKey := services.GenerateCacheKey("metrics:warehouse", filters)

	var result []map[string]interface{}
	if services.GetCache(cacheKey, &result) {
		c.JSON(http.StatusOK, gin.H{"warehouses": result})
		return
	}

	rows := services.FetchOrders(DB, filters)
	result = engine.ComputeWarehousePerformance(rows)
	services.SetCache(cacheKey, result, 24*time.Hour)
	c.JSON(http.StatusOK, gin.H{"warehouses": result})
}

func distributionMetrics(c *gin.Context) {
	filters := parseFilters(c)
	cacheKey := services.GenerateCacheKey("metrics:distribution", filters)

	var result map[string]interface{}
	if services.GetCache(cacheKey, &result) {
		c.JSON(http.StatusOK, result)
		return
	}

	rows := services.FetchOrders(DB, filters)
	result = engine.ComputeDistribution(rows)
	services.SetCache(cacheKey, result, 24*time.Hour)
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

	rows := services.FetchOrders(DB, filters)
	result = engine.ComputeTrends(rows, groupBy)
	services.SetCache(cacheKey, result, 24*time.Hour)
	c.JSON(http.StatusOK, gin.H{"trends": result})
}


func clientMetrics(c *gin.Context) {
	filters := parseFilters(c)
	rows := services.FetchOrders(DB, filters)
	result := engine.ComputeClientView(rows)
	c.JSON(http.StatusOK, result)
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
	rows := services.FetchOrders(DB, filters)

	c.Header("Content-Type", "text/csv")
	c.Header("Content-Disposition", "attachment;filename=tat_export.csv")

	writer := csv.NewWriter(c.Writer)
	// Header row
	writer.Write([]string{"OrderID", "TatDate", "Warehouse", "Channel", "Client", "OperationType", "Status", "Units", "SlaUtilization", "Zone", "RiskScore", "Remarks"})

	for _, o := range rows {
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
	writer.Flush()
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
