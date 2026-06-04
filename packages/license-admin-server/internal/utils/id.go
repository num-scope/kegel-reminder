package utils

import "github.com/google/uuid"

func NewUUIDv7() string {
	value, err := uuid.NewV7()
	if err != nil {
		return uuid.NewString()
	}
	return value.String()
}
