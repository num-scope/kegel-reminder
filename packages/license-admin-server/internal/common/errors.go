package common

import "errors"

var (
	ErrInvalidParam       = errors.New("参数不正确")
	ErrInvalidRequestBody = errors.New("请求内容不正确")
	ErrNotFound           = errors.New("记录不存在")
)
