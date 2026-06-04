import { useCallback, useEffect, useState } from "react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "../components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { api } from "../lib/api";
import { cn } from "../lib/cn";
import { formatUnix } from "../lib/format";
import type { LicenseRecord, RecordsPage } from "../lib/types";

const pageSize = 20;

type RecordsPayload = Partial<RecordsPage> & {
  records?: LicenseRecord[];
};

/** 判断授权记录在当前时间是否仍然有效 */
function recordActive(record: LicenseRecord) {
  return !record.expiresAt || record.expiresAt * 1000 > Date.now();
}

/** 授权记录列表，负责分页查询、搜索和复制 License Key */
export function Records() {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<RecordsPage>({
    records: [],
    total: 0,
    page: 1,
    pageSize,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState("");

  /** 按当前搜索词和页码加载记录，兼容旧接口返回 records 数组 */
  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      if (query.trim()) params.set("q", query.trim());
      const nextData = await api<RecordsPayload>(`/api/records?${params.toString()}`);
      const records = nextData.records || [];
      const total = nextData.total ?? records.length;
      const nextPageSize = nextData.pageSize ?? pageSize;
      setData({
        records,
        total,
        page: nextData.page ?? page,
        pageSize: nextPageSize,
        totalPages: nextData.totalPages ?? Math.ceil(total / nextPageSize),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [page, query]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  /** 搜索词变化后回到第一页，避免空页 */
  const search = (value: string) => {
    setQuery(value);
    setPage(1);
  };

  /** 复制授权码并短暂显示复制状态 */
  const copyKey = async (record: LicenseRecord) => {
    await navigator.clipboard.writeText(record.licenseKey);
    setCopiedId(record.id);
    window.setTimeout(() => setCopiedId(""), 1600);
  };

  const start = data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const end = Math.min(data.page * data.pageSize, data.total);

  return (
    <Card className="min-h-0 overflow-hidden rounded-2xl shadow-none">
      <CardHeader className="flex-row items-start justify-between border-b py-4">
        <div>
          <CardTitle>授权记录列表</CardTitle>
          <CardDescription>通过邮箱、机器码、授权编号、密钥编号或备注快速定位记录</CardDescription>
        </div>
        <Badge variant="outline">共 {data.total} 条记录</Badge>
      </CardHeader>
      <CardContent className="grid gap-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Input
            className="max-w-xl"
            value={query}
            placeholder="搜索授权记录"
            onChange={(event) => search(event.target.value)}
          />
          <div className="text-sm text-muted-foreground">
            {loading ? "加载中" : `第 ${data.page || 1} / ${Math.max(data.totalPages, 1)} 页`}
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border bg-card/80">
          {data.records.length === 0 ? (
            <div className="bg-background/40 p-12 text-center">
              <div className="text-lg font-bold">暂无授权记录</div>
              <div className="mt-2 text-sm text-muted-foreground">签发授权后会在这里出现</div>
            </div>
          ) : (
            <Table>
              <TableHeader className="bg-primary/[0.055]">
                <TableRow>
                  <TableHead className="min-w-[260px]">客户</TableHead>
                  <TableHead className="min-w-[170px]">授权期限</TableHead>
                  <TableHead className="min-w-[150px]">签名密钥</TableHead>
                  <TableHead className="min-w-[220px]">机器码</TableHead>
                  <TableHead className="min-w-[110px]">状态</TableHead>
                  <TableHead className="min-w-[100px] text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.records.map((record) => {
                  const active = recordActive(record);
                  return (
                    <TableRow key={`${record.id}-${record.createdAt}`}>
                      <TableCell className="min-w-[260px]">
                        <div className="max-w-[360px] truncate font-bold">
                          {record.email || "未填写邮箱"}
                        </div>
                        <code className="mt-1 block max-w-[360px] truncate text-xs text-muted-foreground">
                          {record.licenseId}
                        </code>
                        {record.note && (
                          <div className="mt-2 max-w-[360px] truncate text-xs text-muted-foreground">
                            {record.note}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatUnix(record.expiresAt)}
                      </TableCell>
                      <TableCell className="font-semibold">{record.keyId || "legacy"}</TableCell>
                      <TableCell>
                        <code className="block max-w-[220px] truncate text-xs font-semibold text-muted-foreground">
                          {record.machineCode}
                        </code>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="w-max gap-1.5 rounded-full">
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              active ? "bg-emerald-600" : "bg-red-600",
                            )}
                          />
                          {active ? "有效" : "过期"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          onClick={() => copyKey(record)}
                        >
                          {copiedId === record.id ? "已复制" : "复制 Key"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>

        <div className="flex flex-col gap-3 border-t pt-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <div>
            {data.total === 0
              ? "暂无记录"
              : `显示 ${start} - ${end} 条，共 ${data.total} 条，每页 ${data.pageSize} 条`}
          </div>
          <Pagination className="mx-0 w-auto justify-start sm:justify-end">
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  disabled={loading || data.page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                />
              </PaginationItem>
              <PaginationItem>
                <span className="flex h-8 min-w-20 items-center justify-center rounded-md border bg-card px-3 text-xs font-semibold text-muted-foreground">
                  {data.page || 1} / {Math.max(data.totalPages, 1)}
                </span>
              </PaginationItem>
              <PaginationItem>
                <PaginationNext
                  disabled={loading || data.totalPages === 0 || data.page >= data.totalPages}
                  onClick={() => setPage((current) => current + 1)}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      </CardContent>
    </Card>
  );
}
