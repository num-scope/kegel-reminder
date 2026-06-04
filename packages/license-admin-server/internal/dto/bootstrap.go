package dto

import "kegel-reminder/license-admin-server/config"

type BootstrapResponse struct {
	Defaults DefaultsResponse `json:"defaults"`
	Paths    config.Paths     `json:"paths"`
	Keys     KeysResponse     `json:"keys"`
	Records  []RecordResponse `json:"records"`
}
