package model

// LicenseRecord 保存每次签发授权的业务信息和生成结果
type LicenseRecord struct {
	ID          string `gorm:"primaryKey" json:"id"`
	LicenseID   string `gorm:"uniqueIndex;not null" json:"licenseId"`
	KeyID       string `gorm:"index;not null" json:"keyId"`
	Email       string `gorm:"index" json:"email"`
	MachineCode string `gorm:"index;not null" json:"machineCode"`
	Plan        string `gorm:"not null" json:"plan"`
	IssuedAt    int64  `gorm:"not null" json:"issuedAt"`
	ExpiresAt   *int64 `gorm:"index" json:"expiresAt"`
	LicenseKey  string `gorm:"not null" json:"licenseKey"`
	Note        string `json:"note"`
	CreatedAt   int64  `gorm:"index;not null" json:"createdAt"`
	UpdatedAt   int64  `gorm:"not null" json:"updatedAt"`
}

// TableName 指定授权记录表名
func (LicenseRecord) TableName() string {
	return "license_records"
}
