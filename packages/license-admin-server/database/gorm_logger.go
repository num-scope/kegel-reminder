package database

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"

	applogger "kegel-reminder/license-admin-server/pkg/logger"
)

const slowSQLThreshold = 200 * time.Millisecond

type zapGormLogger struct {
	level         gormlogger.LogLevel
	slowThreshold time.Duration
}

// NewGormLogger 创建使用 zap 输出的 GORM logger
func NewGormLogger(level string) gormlogger.Interface {
	return zapGormLogger{level: parseGormLogLevel(level), slowThreshold: slowSQLThreshold}
}

// LogMode 返回指定级别的新 logger，满足 GORM logger.Interface
func (l zapGormLogger) LogMode(level gormlogger.LogLevel) gormlogger.Interface {
	l.level = level
	return l
}

// Info 记录 GORM info 日志
func (l zapGormLogger) Info(ctx context.Context, msg string, args ...interface{}) {
	if l.level >= gormlogger.Info {
		applogger.Infof(msg, args...)
	}
}

// Warn 记录 GORM warn 日志
func (l zapGormLogger) Warn(ctx context.Context, msg string, args ...interface{}) {
	if l.level >= gormlogger.Warn {
		applogger.Warnf(msg, args...)
	}
}

// Error 记录 GORM error 日志
func (l zapGormLogger) Error(ctx context.Context, msg string, args ...interface{}) {
	if l.level >= gormlogger.Error {
		applogger.Errorf(msg, args...)
	}
}

// Trace 记录 SQL、耗时、影响行数和错误信息
func (l zapGormLogger) Trace(ctx context.Context, begin time.Time, fc func() (string, int64), err error) {
	if l.level == gormlogger.Silent {
		return
	}
	elapsed := time.Since(begin)
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) && l.level >= gormlogger.Error {
		sql, rows := fc()
		applogger.GormSQL("ERROR", "SQL ERROR", elapsed, rows, sql, err)
		return
	}
	if elapsed > l.slowThreshold && l.level >= gormlogger.Warn {
		sql, rows := fc()
		applogger.GormSQL("WARN", fmt.Sprintf("SLOW SQL >= %s", l.slowThreshold), elapsed, rows, sql, nil)
		return
	}
	if l.level >= gormlogger.Info {
		sql, rows := fc()
		applogger.GormSQL("INFO", "SQL", elapsed, rows, sql, nil)
	}
}

// parseGormLogLevel 将配置字符串转换为 GORM 日志级别
func parseGormLogLevel(value string) gormlogger.LogLevel {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "debug", "info":
		return gormlogger.Info
	case "warn":
		return gormlogger.Warn
	case "error":
		return gormlogger.Error
	case "silent":
		return gormlogger.Silent
	default:
		return gormlogger.Warn
	}
}
