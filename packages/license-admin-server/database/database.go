package database

import (
	"fmt"
	"os"
	"path/filepath"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

var DB *gorm.DB

// Init 打开 SQLite 数据库并设置全局 GORM 连接
func Init(path string, logLevel string) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return fmt.Errorf("授权服务初始化失败: %w", err)
	}
	db, err := gorm.Open(sqlite.Open(path), &gorm.Config{Logger: NewGormLogger(logLevel)})
	if err != nil {
		return fmt.Errorf("授权服务初始化失败: %w", err)
	}
	DB = db
	return nil
}
