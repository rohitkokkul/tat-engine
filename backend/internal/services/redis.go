package services

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

var (
	RDB *redis.Client
	Ctx = context.Background()
)

func InitRedis() {
	RDB = redis.NewClient(&redis.Options{
		Addr:     "localhost:6379",
		Password: "", // no password set
		DB:       0,  // use default DB
	})

	// Test connection
	_, err := RDB.Ping(Ctx).Result()
	if err != nil {
		fmt.Printf("Warning: Redis not connected (%v). Caching will be disabled.\n", err)
		RDB = nil
	} else {
		fmt.Println("Connected to Redis")
	}
}

func GetCache(key string, dest interface{}) bool {
	if RDB == nil {
		return false
	}
	val, err := RDB.Get(Ctx, key).Result()
	if err != nil {
		return false
	}
	err = json.Unmarshal([]byte(val), dest)
	return err == nil
}

func SetCache(key string, value interface{}, expiration time.Duration) {
	if RDB == nil {
		return
	}
	data, err := json.Marshal(value)
	if err != nil {
		return
	}
	RDB.Set(Ctx, key, data, expiration)
}

func InvalidateCache(pattern string) {
	if RDB == nil {
		return
	}
	iter := RDB.Scan(Ctx, 0, pattern, 0).Iterator()
	for iter.Next(Ctx) {
		RDB.Del(Ctx, iter.Val())
	}
}

func GenerateCacheKey(prefix string, params map[string]string) string {
	// Simple key generation from map
	key := prefix
	for k, v := range params {
		if v != "" {
			key += fmt.Sprintf(":%s=%s", k, v)
		}
	}
	return key
}
