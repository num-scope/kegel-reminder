package dto

type AuthStatusResponse struct {
	SetupRequired bool               `json:"setupRequired"`
	Authenticated bool               `json:"authenticated"`
	User          *AdminUserResponse `json:"user,omitempty"`
}

type SetupAdminRequest struct {
	Email    string `json:"email"`
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string            `json:"token"`
	User  AdminUserResponse `json:"user"`
}
