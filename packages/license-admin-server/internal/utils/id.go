package utils

import "github.com/google/uuid"

// NewUUIDv7 生成按时间排序的授权或数据记录编号
func NewUUIDv7() string {
	value, err := uuid.NewV7()
	if err != nil {
		return uuid.NewString()
	}
	return value.String()
}
