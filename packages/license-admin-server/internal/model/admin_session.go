package model

// AdminSession keeps login state server-side while clients only hold the raw token
type AdminSession struct {
	ID        string `gorm:"primaryKey" json:"id"`
	UserID    string `gorm:"index;not null" json:"userId"`
	TokenHash string `gorm:"uniqueIndex;not null" json:"-"`
	ExpiresAt int64  `gorm:"index;not null" json:"expiresAt"`
	CreatedAt int64  `gorm:"not null" json:"createdAt"`
}

func (AdminSession) TableName() string {
	return "admin_sessions"
}
