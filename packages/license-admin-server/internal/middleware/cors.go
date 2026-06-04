package middleware

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"
)

func CORS(frontendURL string) gin.HandlerFunc {
	allowedOrigins := resolveAllowedOrigins(frontendURL)
	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		if allowedOrigins[origin] {
			c.Header("Access-Control-Allow-Origin", origin)
			c.Header("Access-Control-Allow-Credentials", "true")
			c.Header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS")
			c.Header("Access-Control-Allow-Headers", "Content-Type,X-License-Admin-Token")
		}
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

func resolveAllowedOrigins(frontendURL string) map[string]bool {
	origins := map[string]bool{}
	if origin := normalizeOrigin(frontendURL); origin != "" {
		origins[origin] = true
		if strings.Contains(origin, "127.0.0.1") {
			origins[strings.Replace(origin, "127.0.0.1", "localhost", 1)] = true
		}
		if strings.Contains(origin, "localhost") {
			origins[strings.Replace(origin, "localhost", "127.0.0.1", 1)] = true
		}
	}
	return origins
}

func normalizeOrigin(raw string) string {
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Scheme == "" || parsed.Host == "" {
		return ""
	}
	return parsed.Scheme + "://" + parsed.Host
}
