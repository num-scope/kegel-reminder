package config

import "path/filepath"

type Paths struct {
	Root               string `json:"root"`
	LicenseDir         string `json:"keyDir"`
	KeyStoreDir        string `json:"keyStoreDir"`
	DatabasePath       string `json:"databasePath"`
	DefaultPrivatePath string `json:"defaultPrivatePath"`
	DefaultPublicPath  string `json:"defaultPublicPath"`
	AppLicenseSource   string `json:"appLicenseSource"`
	FrontendDist       string `json:"frontendDist"`
}

// ResolvePaths 根据仓库根目录推导数据库、密钥和前端产物路径
func ResolvePaths(root string) Paths {
	licenseDir := filepath.Join(root, ".license")
	return Paths{
		Root:               root,
		LicenseDir:         licenseDir,
		KeyStoreDir:        filepath.Join(licenseDir, "keys"),
		DatabasePath:       filepath.Join(licenseDir, "license-admin.sqlite"),
		DefaultPrivatePath: filepath.Join(licenseDir, "keys", "main.private.pem"),
		DefaultPublicPath:  filepath.Join(licenseDir, "keys", "main.public.pem"),
		AppLicenseSource:   filepath.Join(root, "src-tauri", "src", "license.rs"),
		FrontendDist:       filepath.Join(root, "dist-license-admin"),
	}
}
