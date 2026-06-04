package model

// AdminUser 保存可访问授权后台的本地用户
// 密码使用 bcrypt 哈希存储
type AdminUser struct {
	ID           string `gorm:"primaryKey" json:"id"`
	Email        string `gorm:"uniqueIndex;not null" json:"email"`
	Username     string `gorm:"not null;default:''" json:"username"`
	PasswordHash string `gorm:"not null" json:"-"`
	Role         string `gorm:"index;not null" json:"role"`
	Active       bool   `gorm:"not null;default:true" json:"active"`
	LastLoginAt  *int64 `json:"lastLoginAt"`
	CreatedAt    int64  `gorm:"not null" json:"createdAt"`
	UpdatedAt    int64  `gorm:"not null" json:"updatedAt"`
}

// TableName 指定后台用户表名
func (AdminUser) TableName() string {
	return "admin_users"
}
