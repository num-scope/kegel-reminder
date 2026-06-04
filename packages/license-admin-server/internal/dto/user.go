package dto

type AdminUserResponse struct {
	ID          string `json:"id"`
	Email       string `json:"email"`
	Username    string `json:"username"`
	Role        string `json:"role"`
	Active      bool   `json:"active"`
	LastLoginAt *int64 `json:"lastLoginAt"`
	CreatedAt   int64  `json:"createdAt"`
}

type CreateAdminUserRequest struct {
	Email    string `json:"email"`
	Username string `json:"username"`
	Password string `json:"password"`
}

type UpdateAdminUserRequest struct {
	Username string `json:"username"`
	Active   *bool  `json:"active"`
}

type ResetAdminUserPasswordRequest struct {
	Password string `json:"password"`
}
