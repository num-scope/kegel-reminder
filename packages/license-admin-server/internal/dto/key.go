package dto

type KeyCreateRequest struct {
	KeyID string `json:"keyId"`
}

type KeyResponse struct {
	ID           string `json:"id"`
	KeyID        string `json:"keyId"`
	PrivateFile  string `json:"privateFile"`
	PublicFile   string `json:"publicFile"`
	PublicKeyB64 string `json:"publicKeyB64"`
	Active       bool   `json:"active"`
	BuiltIn      bool   `json:"builtIn"`
	CreatedAt    int64  `json:"createdAt"`
}

type PublicKeyResponse struct {
	ID    string `json:"id"`
	Value string `json:"value"`
}

type KeysResponse struct {
	Files      []KeyResponse       `json:"files"`
	PublicKeys []PublicKeyResponse `json:"publicKeys"`
}
