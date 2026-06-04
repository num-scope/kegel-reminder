package dto

type AnalyticsSummary struct {
	Total            int64 `json:"total"`
	Lifetime         int64 `json:"lifetime"`
	Limited          int64 `json:"limited"`
	Expired          int64 `json:"expired"`
	ExpiringIn7Days  int64 `json:"expiringIn7Days"`
	ExpiringIn30Days int64 `json:"expiringIn30Days"`
	CreatedThisMonth int64 `json:"createdThisMonth"`
}

type TimelinePoint struct {
	Date  string `json:"date"`
	Count int64  `json:"count"`
}

type KeyUsage struct {
	KeyID string `json:"keyId"`
	Count int64  `json:"count"`
}

type AnalyticsResponse struct {
	Summary       AnalyticsSummary `json:"summary"`
	Timeline      []TimelinePoint  `json:"timeline"`
	KeyUsage      []KeyUsage       `json:"keyUsage"`
	Expiring      []RecordResponse `json:"expiring"`
	RecentRecords []RecordResponse `json:"recentRecords"`
}
