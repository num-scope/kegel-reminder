package database

import (
	"fmt"
	"path"
	"path/filepath"
	"strings"

	"kegel-reminder/license-admin-server/internal/model"
)

// Migrate 自动迁移授权后台数据库结构，并执行兼容旧版本的数据修正
func Migrate() error {
	if DB == nil {
		return fmt.Errorf("授权服务尚未准备好")
	}
	if err := DB.AutoMigrate(
		&model.LicenseRecord{},
		&model.KeyRecord{},
		&model.AdminUser{},
		&model.AdminSession{},
	); err != nil {
		return err
	}
	if err := migrateKeyRecordFiles(); err != nil {
		return err
	}
	if err := migrateAdminUserNameToUsername(); err != nil {
		return err
	}
	return DB.Exec("DROP TABLE IF EXISTS meta").Error
}

// migrateKeyRecordFiles 将旧版密钥绝对路径迁移为可跨机器移动的相对文件名
func migrateKeyRecordFiles() error {
	columns, err := tableColumns("key_records")
	if err != nil {
		return err
	}
	if !columns["private_path"] && !columns["public_path"] {
		return nil
	}
	selects := []string{"id", "key_id", "private_file", "public_file"}
	if columns["private_path"] {
		selects = append(selects, "private_path")
	} else {
		selects = append(selects, "'' AS private_path")
	}
	if columns["public_path"] {
		selects = append(selects, "public_path")
	} else {
		selects = append(selects, "'' AS public_path")
	}
	var rows []keyRecordFileMigration
	if err := DB.Raw("SELECT " + strings.Join(selects, ", ") + " FROM key_records").Scan(&rows).Error; err != nil {
		return err
	}
	for _, row := range rows {
		updates := map[string]any{}
		if strings.TrimSpace(row.PrivateFile) == "" {
			updates["private_file"] = portableKeyFile(row.PrivatePath, row.KeyID, true)
		}
		if strings.TrimSpace(row.PublicFile) == "" {
			updates["public_file"] = portableKeyFile(row.PublicPath, row.KeyID, false)
		}
		if len(updates) == 0 {
			continue
		}
		if err := DB.Model(&model.KeyRecord{}).Where("id = ?", row.ID).Updates(updates).Error; err != nil {
			return err
		}
	}
	if columns["private_path"] {
		if err := DB.Exec("ALTER TABLE key_records DROP COLUMN private_path").Error; err != nil {
			return err
		}
	}
	if columns["public_path"] {
		if err := DB.Exec("ALTER TABLE key_records DROP COLUMN public_path").Error; err != nil {
			return err
		}
	}
	return nil
}

type keyRecordFileMigration struct {
	ID          string `gorm:"column:id"`
	KeyID       string `gorm:"column:key_id"`
	PrivateFile string `gorm:"column:private_file"`
	PublicFile  string `gorm:"column:public_file"`
	PrivatePath string `gorm:"column:private_path"`
	PublicPath  string `gorm:"column:public_path"`
}

// migrateAdminUserNameToUsername 将旧字段 name 的值迁移到 username
func migrateAdminUserNameToUsername() error {
	columns, err := tableColumns("admin_users")
	if err != nil {
		return err
	}
	if !columns["name"] || !columns["username"] {
		return nil
	}
	return DB.Exec(`
		UPDATE admin_users
		SET username = name
		WHERE (username IS NULL OR username = '')
			AND name IS NOT NULL
			AND name <> ''
	`).Error
}

// tableColumns 读取 SQLite 表字段，用于判断是否需要兼容迁移
func tableColumns(table string) (map[string]bool, error) {
	var rows []struct {
		Name string `gorm:"column:name"`
	}
	if err := DB.Raw("PRAGMA table_info(" + table + ")").Scan(&rows).Error; err != nil {
		return nil, err
	}
	columns := make(map[string]bool, len(rows))
	for _, row := range rows {
		columns[row.Name] = true
	}
	return columns, nil
}

// portableKeyFile 将历史路径折算成当前 keys/*.pem 相对路径
func portableKeyFile(value string, keyID string, private bool) string {
	normalized := filepath.ToSlash(strings.TrimSpace(value))
	if normalized != "" {
		if idx := strings.LastIndex(normalized, "/keys/"); idx >= 0 {
			return "keys/" + strings.TrimPrefix(normalized[idx+len("/keys/"):], "/")
		}
		if keyID == "main" {
			if private {
				return "keys/main.private.pem"
			}
			return "keys/main.public.pem"
		}
		if base := path.Base(normalized); base != "" && base != "." && base != "/" {
			return base
		}
	}
	if keyID == "main" {
		if private {
			return "keys/main.private.pem"
		}
		return "keys/main.public.pem"
	}
	if private {
		return "keys/" + keyID + ".private.pem"
	}
	return "keys/" + keyID + ".public.pem"
}
