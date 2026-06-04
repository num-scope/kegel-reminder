package dto

type RecordQuery struct {
	Q        string `form:"q"`
	Page     int    `form:"page"`
	PageSize int    `form:"pageSize"`
}

type RecordResponse struct {
	ID          string `json:"id"`
	LicenseID   string `json:"licenseId"`
	KeyID       string `json:"keyId"`
	Email       string `json:"email"`
	MachineCode string `json:"machineCode"`
	Plan        string `json:"plan"`
	IssuedAt    int64  `json:"issuedAt"`
	ExpiresAt   *int64 `json:"expiresAt"`
	LicenseKey  string `json:"licenseKey"`
	Note        string `json:"note"`
	CreatedAt   int64  `json:"createdAt"`
}

type RecordsResponse struct {
	Records    []RecordResponse `json:"records"`
	Total      int64            `json:"total"`
	Page       int              `json:"page"`
	PageSize   int              `json:"pageSize"`
	TotalPages int              `json:"totalPages"`
}
