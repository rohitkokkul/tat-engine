package main

import (
	"tat-backend/internal/handlers"
	"tat-backend/internal/services"

	"github.com/gin-gonic/gin"
)

func main() {
	handlers.InitDB()
	services.InitRedis()
	r := gin.Default()
	handlers.SetupRoutes(r)
	r.Run(":8000")
}
