package logger

import (
	"fmt"
	"math"
	"strings"
	"time"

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
	cfg.DisableCaller = true
	cfg.DisableStacktrace = true
	cfg.EncoderConfig.TimeKey = ""
	cfg.EncoderConfig.LevelKey = ""
	cfg.EncoderConfig.CallerKey = ""
	cfg.EncoderConfig.MessageKey = "message"
	cfg.EncoderConfig.ConsoleSeparator = ""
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
	write(zapcore.DebugLevel, "DEBUG", message, fields...)
}

// Info 记录 info 日志
func Info(message string, fields ...zap.Field) {
	write(zapcore.InfoLevel, "INFO", message, fields...)
}

// Warn 记录 warn 日志
func Warn(message string, fields ...zap.Field) {
	write(zapcore.WarnLevel, "WARN", message, fields...)
}

// Error 记录 error 日志
func Error(message string, fields ...zap.Field) {
	write(zapcore.ErrorLevel, "ERROR", message, fields...)
}

// Fatal 记录 fatal 日志并退出进程
func Fatal(message string, fields ...zap.Field) {
	write(zapcore.FatalLevel, "FATAL", message, fields...)
}

// HTTPRequest 记录固定列格式的 HTTP 请求日志
func HTTPRequest(clientIP string, method string, status int, path string, latency time.Duration, errors string) {
	level := "INFO"
	zapLevel := zapcore.InfoLevel
	if status >= 500 {
		level = "ERROR"
		zapLevel = zapcore.ErrorLevel
	} else if status >= 400 {
		level = "WARN"
		zapLevel = zapcore.WarnLevel
	}
	parts := []string{
		nowText(),
		fmt.Sprintf("%-8s", level),
		fmt.Sprintf("%-15s", clientIP),
		fmt.Sprintf("%-8s", method),
		fmt.Sprintf("%-6d", status),
		path,
		formatLatency(latency),
	}
	if strings.TrimSpace(errors) != "" {
		parts = append(parts, "errors="+quoteIfNeeded(errors))
	}
	logLine(zapLevel, strings.Join(parts, " | "))
}

// GormSQL 记录单行固定列格式的 GORM SQL 日志
func GormSQL(level string, event string, elapsed time.Duration, rows int64, sql string, err error) {
	label := strings.ToUpper(strings.TrimSpace(level))
	if label == "" {
		label = "INFO"
	}
	parts := []string{
		nowText(),
		fmt.Sprintf("%-8s", label),
		fmt.Sprintf("%-8s", "GORM"),
		event,
		formatLatency(elapsed),
		fmt.Sprintf("rows=%d", rows),
		normalizeSQL(sql),
	}
	if err != nil {
		parts = append(parts[:6], append([]string{"err=" + quoteIfNeeded(err.Error())}, parts[6:]...)...)
	}
	logLine(parseLevel(label), strings.Join(parts, " | "))
}

// Sync 刷新日志缓冲区，进程退出前调用
func Sync() {
	_ = global.Sync()
}

// Sugared 返回 zap sugar logger，用于格式化日志
func Sugared() *zap.SugaredLogger {
	return global.Sugar()
}

// Infof 记录格式化 info 日志
func Infof(format string, args ...interface{}) {
	Info(fmt.Sprintf(format, args...))
}

// Warnf 记录格式化 warn 日志
func Warnf(format string, args ...interface{}) {
	Warn(fmt.Sprintf(format, args...))
}

// Errorf 记录格式化 error 日志
func Errorf(format string, args ...interface{}) {
	Error(fmt.Sprintf(format, args...))
}

// write 将普通日志格式化为固定前缀和 key=value 字段
func write(level zapcore.Level, label string, message string, fields ...zap.Field) {
	parts := []string{nowText(), fmt.Sprintf("%-8s", label), message}
	for _, field := range fields {
		if value := formatField(field); value != "" {
			parts = append(parts, field.Key+"="+value)
		}
	}
	logLine(level, strings.Join(parts, " | "))
}

// logLine 使用 zap 底层输出完整行
func logLine(level zapcore.Level, line string) {
	switch level {
	case zapcore.DebugLevel:
		global.Debug(line)
	case zapcore.WarnLevel:
		global.Warn(line)
	case zapcore.ErrorLevel:
		global.Error(line)
	case zapcore.FatalLevel:
		global.Fatal(line)
	default:
		global.Info(line)
	}
}

// formatField 将常用 zap 字段类型转换为紧凑文本
func formatField(field zap.Field) string {
	switch field.Type {
	case zapcore.StringType:
		return quoteIfNeeded(field.String)
	case zapcore.Int64Type, zapcore.Int32Type, zapcore.Int16Type, zapcore.Int8Type:
		return fmt.Sprintf("%d", field.Integer)
	case zapcore.Uint64Type, zapcore.Uint32Type, zapcore.Uint16Type, zapcore.Uint8Type, zapcore.UintptrType:
		return fmt.Sprintf("%d", field.Integer)
	case zapcore.BoolType:
		return fmt.Sprintf("%t", field.Integer == 1)
	case zapcore.DurationType:
		return formatLatency(time.Duration(field.Integer))
	case zapcore.Float64Type:
		return fmt.Sprintf("%g", math.Float64frombits(uint64(field.Integer)))
	case zapcore.Float32Type:
		return fmt.Sprintf("%g", math.Float32frombits(uint32(field.Integer)))
	case zapcore.ErrorType:
		return quoteIfNeeded(fmt.Sprint(field.Interface))
	case zapcore.ReflectType:
		return quoteIfNeeded(fmt.Sprint(field.Interface))
	default:
		if field.String != "" {
			return quoteIfNeeded(field.String)
		}
		if field.Interface != nil {
			return quoteIfNeeded(fmt.Sprint(field.Interface))
		}
		return fmt.Sprintf("%d", field.Integer)
	}
}

// quoteIfNeeded 只在有空白字符时加引号，保持日志易扫读
func quoteIfNeeded(value string) string {
	if value == "" {
		return "\"\""
	}
	if strings.ContainsAny(value, " \t\n\r") {
		return fmt.Sprintf("%q", value)
	}
	return value
}

// nowText 输出毫秒级本地时间
func nowText() string {
	return time.Now().Format("2006-01-02 15:04:05.000")
}

// formatLatency 统一用毫秒展示耗时，贴近 Gin 请求日志的扫读习惯
func formatLatency(value time.Duration) string {
	return fmt.Sprintf("%.3fms", float64(value)/float64(time.Millisecond))
}

// normalizeSQL 压平成单行 SQL，避免控制台日志被 SQL 换行打散
func normalizeSQL(value string) string {
	return strings.Join(strings.Fields(value), " ")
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
