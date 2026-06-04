package utils

import (
	"fmt"
	"strings"
	"time"
)

// NowUnix 返回当前 Unix 秒级时间
func NowUnix() int64 {
	return time.Now().Unix()
}

// ParseExpiresAt 解析前端到期时间，空值代表永久授权
func ParseExpiresAt(value string) (*int64, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return nil, nil
	}
	layouts := []string{"2006-01-02T15:04:05", "2006-01-02T15:04", "2006-01-02"}
	for _, layout := range layouts {
		parsed, err := time.ParseInLocation(layout, value, time.Local)
		if err == nil {
			if layout == "2006-01-02" {
				parsed = parsed.Add(24*time.Hour - time.Second)
			}
			seconds := parsed.Unix()
			return &seconds, nil
		}
	}
	return nil, fmt.Errorf("到期时间格式不正确")
}

// MonthStartUnix 返回当前自然月第一秒，用于本月新增统计
func MonthStartUnix() int64 {
	now := time.Now()
	return time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.Local).Unix()
}
