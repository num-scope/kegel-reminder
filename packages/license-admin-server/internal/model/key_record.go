package model

// KeyRecord 保存签名密钥索引和公钥摘要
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

// TableName 指定密钥索引表名
func (KeyRecord) TableName() string {
	return "key_records"
}
