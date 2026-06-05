package logger

import (
	"strings"

	"go.uber.org/zap"
	"go.uber.org/zap/zapcore"
)

var global = zap.NewNop()

// Init 初始化全局 zap logger
func Init(level string) error {
	if strings.ToLower(strings.TrimSpace(level)) == "silent" {
		global = zap.NewNop()
		return nil
	}
	cfg := zap.NewProductionConfig()
	cfg.Level = zap.NewAtomicLevelAt(parseLevel(level))
	cfg.Encoding = "console"
	cfg.EncoderConfig.EncodeTime = zapcore.ISO8601TimeEncoder
	logger, err := cfg.Build()
	if err != nil {
		return err
	}
	global = logger
	return nil
}

// L 返回全局 logger，用于需要直接调用 zap 能力的少数场景
func L() *zap.Logger {
	return global
}

// With 返回带固定字段的 logger
func With(fields ...zap.Field) *zap.Logger {
	return global.With(fields...)
}

// Debug 记录 debug 日志
func Debug(message string, fields ...zap.Field) {
	global.Debug(message, fields...)
}

// Info 记录 info 日志
func Info(message string, fields ...zap.Field) {
	global.Info(message, fields...)
}

// Warn 记录 warn 日志
func Warn(message string, fields ...zap.Field) {
	global.Warn(message, fields...)
}

// Error 记录 error 日志
func Error(message string, fields ...zap.Field) {
	global.Error(message, fields...)
}

// Fatal 记录 fatal 日志并退出进程
func Fatal(message string, fields ...zap.Field) {
	global.Fatal(message, fields...)
}

// Sync 刷新日志缓冲区，进程退出前调用
func Sync() {
	_ = global.Sync()
}

// Sugared 返回 zap sugar logger，用于格式化日志
func Sugared() *zap.SugaredLogger {
	return global.Sugar()
}

// parseLevel 将配置字符串转换为 zap 日志级别
func parseLevel(value string) zapcore.Level {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "debug":
		return zapcore.DebugLevel
	case "warn":
		return zapcore.WarnLevel
	case "error":
		return zapcore.ErrorLevel
	default:
		return zapcore.InfoLevel
	}
}
