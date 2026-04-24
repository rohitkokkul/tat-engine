package main
import (
	"fmt"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)
func main() {
	db, err := gorm.Open(sqlite.Open("tat.db"), &gorm.Config{})
	if err != nil { panic(err) }
	var schema string
	db.Raw("SELECT sql FROM sqlite_master WHERE type='table' AND name='orders'").Scan(&schema)
	fmt.Println("Schema:", schema)
	
	var indices []struct{ Name string; SQL string }
	db.Raw("SELECT name, sql FROM sqlite_master WHERE type='index' AND tbl_name='orders'").Scan(&indices)
	for _, idx := range indices {
		fmt.Printf("Index %s: %s\n", idx.Name, idx.SQL)
	}
}
