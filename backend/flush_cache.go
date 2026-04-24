package main

import (
	"tat-backend/internal/services"
)

func main() {
	services.InvalidateCache("*")
}
