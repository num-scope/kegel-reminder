package model

// AdminUser stores local operators who can access the license center
// Password is stored as a bcrypt hash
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

func (AdminUser) TableName() string {
	return "admin_users"
}
