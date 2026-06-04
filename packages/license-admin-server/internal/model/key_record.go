package model

type KeyRecord struct {
	ID           string `gorm:"primaryKey" json:"id"`
	KeyID        string `gorm:"uniqueIndex;not null" json:"keyId"`
	PrivateFile  string `gorm:"not null;default:''" json:"privateFile"`
	PublicFile   string `gorm:"not null;default:''" json:"publicFile"`
	PublicKeyB64 string `gorm:"not null" json:"publicKeyB64"`
	Active       bool   `gorm:"not null;default:true" json:"active"`
	CreatedAt    int64  `gorm:"not null" json:"createdAt"`
	UpdatedAt    int64  `gorm:"not null" json:"updatedAt"`
}

func (KeyRecord) TableName() string {
	return "key_records"
}
