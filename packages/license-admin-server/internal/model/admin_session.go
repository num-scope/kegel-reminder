package model

// AdminSession 保存后台登录会话，客户端只持有原始 token
type AdminSession struct {
	ID        string `gorm:"primaryKey" json:"id"`
	UserID    string `gorm:"index;not null" json:"userId"`
	TokenHash string `gorm:"uniqueIndex;not null" json:"-"`
	ExpiresAt int64  `gorm:"index;not null" json:"expiresAt"`
	CreatedAt int64  `gorm:"not null" json:"createdAt"`
}

// TableName 指定后台会话表名
func (AdminSession) TableName() string {
	return "admin_sessions"
}
