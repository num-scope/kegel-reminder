package dto

type LicenseRequest struct {
	KeyID       string `json:"keyId"`
	LicenseID   string `json:"licenseId"`
	Email       string `json:"email"`
	MachineCode string `json:"machineCode"`
	Plan        string `json:"plan"`
	ExpiresAt   string `json:"expiresAt"`
	Note        string `json:"note"`
}

type LicensePayload struct {
	Product     string  `json:"product"`
	KeyID       string  `json:"keyId"`
	LicenseID   string  `json:"licenseId"`
	Email       *string `json:"email"`
	Plan        string  `json:"plan"`
	IssuedAt    int64   `json:"issuedAt"`
	ExpiresAt   *int64  `json:"expiresAt"`
	MachineCode string  `json:"machineCode"`
}

type LicenseResponse struct {
	Key     string         `json:"key"`
	Payload LicensePayload `json:"payload"`
	Record  RecordResponse `json:"record"`
}

type DefaultsResponse struct {
	LicenseID string `json:"licenseId"`
	KeyID     string `json:"keyId"`
}
