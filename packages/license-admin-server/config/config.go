package config

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/spf13/viper"
)

type Config struct {
	APIBind      string
	APIPort      int
	WebHost      string
	WebPort      int
	WebOrigin    string
	LogLevel     string
	GormLogLevel string
	Paths        Paths
}

// Load 只读取根目录 .env 并生成运行配置
func Load() (Config, error) {
	root := resolveRoot()
	vp := viper.New()
	vp.SetConfigFile(filepath.Join(root, ".env"))
	vp.SetConfigType("env")
	if err := vp.ReadInConfig(); err != nil {
		return Config{}, fmt.Errorf("缺少根目录 .env，请先复制 .env.example 为 .env")
	}

	apiBind, err := requiredString(vp, "LICENSE_ADMIN_API_BIND")
	if err != nil {
		return Config{}, err
	}
	apiPort, err := requiredPositiveInt(vp, "LICENSE_ADMIN_API_PORT")
	if err != nil {
		return Config{}, err
	}
	webHost, err := requiredString(vp, "LICENSE_ADMIN_WEB_HOST")
	if err != nil {
		return Config{}, err
	}
	webPort, err := requiredPositiveInt(vp, "LICENSE_ADMIN_WEB_PORT")
	if err != nil {
		return Config{}, err
	}
	logLevel, err := requiredLogLevel(vp, "LICENSE_ADMIN_LOG_LEVEL")
	if err != nil {
		return Config{}, err
	}
	gormLogLevel, err := requiredLogLevel(vp, "LICENSE_ADMIN_GORM_LOG_LEVEL")
	if err != nil {
		return Config{}, err
	}

	return Config{
		APIBind:      apiBind,
		APIPort:      apiPort,
		WebHost:      webHost,
		WebPort:      webPort,
		WebOrigin:    origin(webHost, webPort),
		LogLevel:     logLevel,
		GormLogLevel: gormLogLevel,
		Paths:        ResolvePaths(root),
	}, nil
}

// resolveRoot 从当前目录向上找到仓库根目录
func resolveRoot() string {
	root, err := os.Getwd()
	if err != nil {
		return "."
	}
	for filepath.Base(root) == "license-admin-server" || filepath.Base(root) == "packages" {
		root = filepath.Dir(root)
	}
	return root
}

// requiredString 读取必填字符串配置
func requiredString(vp *viper.Viper, key string) (string, error) {
	value := strings.TrimSpace(vp.GetString(key))
	if value == "" {
		return "", fmt.Errorf("缺少配置项 %s", key)
	}
	return value, nil
}

// requiredPositiveInt 读取必填正整数配置
func requiredPositiveInt(vp *viper.Viper, key string) (int, error) {
	value := strings.TrimSpace(vp.GetString(key))
	if value == "" {
		return 0, fmt.Errorf("缺少配置项 %s", key)
	}
	parsed, err := strconv.Atoi(value)
	if err != nil || parsed <= 0 {
		return 0, fmt.Errorf("配置项 %s 必须是正整数", key)
	}
	return parsed, nil
}

// requiredLogLevel 读取必填日志级别配置
func requiredLogLevel(vp *viper.Viper, key string) (string, error) {
	value, err := requiredString(vp, key)
	if err != nil {
		return "", err
	}
	switch strings.ToLower(value) {
	case "debug", "info", "warn", "error", "silent":
		return strings.ToLower(value), nil
	default:
		return "", fmt.Errorf("配置项 %s 不支持日志级别 %s", key, value)
	}
}

// origin 生成前端访问源，用于后端 CORS 白名单
func origin(host string, port int) string {
	return "http://" + hostForURL(host) + ":" + strconv.Itoa(port)
}

// hostForURL 将监听所有网卡的地址转换为浏览器可访问的本地地址
func hostForURL(host string) string {
	if host == "" || host == "0.0.0.0" || host == "::" {
		return "127.0.0.1"
	}
	return host
}
