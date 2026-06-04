package utils

import (
	"fmt"
	"strings"
	"time"
)

func NowUnix() int64 {
	return time.Now().Unix()
}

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

func MonthStartUnix() int64 {
	now := time.Now()
	return time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.Local).Unix()
}
