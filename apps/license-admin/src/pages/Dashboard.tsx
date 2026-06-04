import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";
import { Badge } from "../components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { ChartContainer, ChartTooltipContent, type ChartConfig } from "../components/ui/chart";
import { cn } from "../lib/cn";
import { formatUnix } from "../lib/format";
import type { Analytics, Bootstrap, LicenseRecord } from "../lib/types";

const chartColors = {
  ink: "#17120c",
  brand: "#f5a623",
  red: "#b44b3d",
  green: "#2f7a4f",
};

const cardClass = "overflow-hidden rounded-2xl shadow-none";
const cardHeaderClass = "min-h-[74px] border-b py-4";

/** 判断授权记录在当前时间是否仍然有效 */
function recordActive(record: LicenseRecord) {
  return !record.expiresAt || record.expiresAt * 1000 > Date.now();
}

/** 计算整数百分比，避免总数为 0 时出现 NaN */
function percent(value: number, total: number) {
  if (total <= 0) return 0;
  return Math.round((value / total) * 100);
}

/** 图表无数据时的统一占位 */
function EmptyChart(props: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "grid min-h-[210px] place-items-center rounded-xl border border-dashed bg-background/40 text-sm text-muted-foreground",
        props.className,
      )}
    >
      {props.children}
    </div>
  );
}

/** 授权运营概览，聚合趋势、结构、密钥状态和即将到期记录 */
export function Dashboard(props: { boot: Bootstrap; analytics: Analytics | null }) {
  const summary = props.analytics?.summary;
  const timeline = props.analytics?.timeline || [];
  const keyUsage = props.analytics?.keyUsage || [];
  const expiring = props.analytics?.expiring || [];
  const recentRecords = props.analytics?.recentRecords || props.boot.records.slice(0, 5);
  const total = summary?.total ?? props.boot.records.length;
  const timelineTotal = timeline.reduce((sum, item) => sum + item.count, 0);
  const lifetime = summary?.lifetime ?? 0;
  const limited = summary?.limited ?? 0;
  const expired = summary?.expired ?? 0;
  const expiringIn7Days = summary?.expiringIn7Days ?? 0;
  const expiringIn30Days = summary?.expiringIn30Days ?? 0;
  const activeTotal = Math.max(total - expired, 0);
  const keyFiles = props.boot.keys.files;
  const activeKeys = keyFiles.filter((item) => item.active);
  const currentKey = keyFiles.find((item) => item.keyId === props.boot.defaults.keyId);
  const timelineData = timeline.map((item) => ({ date: item.date.slice(5), count: item.count }));
  const structureData = [
    { name: "永久授权", value: lifetime, color: chartColors.ink },
    { name: "限期授权", value: limited, color: chartColors.brand },
    { name: "已过期", value: expired, color: chartColors.red },
  ];
  const keyUsageData = keyUsage.map((item) => ({ name: item.keyId, count: item.count }));
  const riskData = [
    { name: "7 天内到期", value: expiringIn7Days, fill: chartColors.red },
    { name: "30 天内到期", value: expiringIn30Days, fill: chartColors.brand },
    { name: "当前有效", value: activeTotal, fill: chartColors.green },
  ];
  const metrics = [
    { label: "授权总数", value: total, hint: "累计签发" },
    { label: "本月新增", value: summary?.createdThisMonth ?? 0, hint: "自然月新增" },
    { label: "30 天内到期", value: expiringIn30Days, hint: "建议提前跟进" },
    { label: "已过期", value: expired, hint: "等待确认状态" },
  ];
  const trendConfig: ChartConfig = { count: { label: "签发数量", color: chartColors.ink } };
  const keyConfig: ChartConfig = { count: { label: "签发数量", color: chartColors.brand } };
  const riskConfig: ChartConfig = { value: { label: "授权数量", color: chartColors.brand } };
  const structureConfig: ChartConfig = { value: { label: "授权数量", color: chartColors.brand } };

  return (
    <div className="grid content-start gap-4">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((item) => (
          <Card key={item.label} className="min-h-[112px] rounded-2xl shadow-none">
            <CardContent className="p-4">
              <div className="text-xs font-bold text-muted-foreground">{item.label}</div>
              <div className="mt-3 text-4xl font-black leading-none tracking-[-0.055em]">
                {item.value}
              </div>
              <div className="mt-2 text-xs text-muted-foreground">{item.hint}</div>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-12">
        <Card className={cn(cardClass, "xl:col-span-8")}>
          <CardHeader className={cn(cardHeaderClass, "flex-row items-center justify-between")}>
            <div>
              <CardTitle>30 天签发趋势</CardTitle>
              <CardDescription>按创建日期统计</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-4">
            {timeline.length === 0 || timelineTotal === 0 ? (
              <EmptyChart className="min-h-[280px]">暂无趋势数据</EmptyChart>
            ) : (
              <ChartContainer config={trendConfig} className="h-[280px]">
                <BarChart data={timelineData} margin={{ top: 10, right: 12, left: -24, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="rgba(33,24,13,.1)" />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    tickMargin={10}
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={11}
                  />
                  <YAxis hide />
                  <Tooltip
                    cursor={{ fill: "rgba(245,166,35,.08)" }}
                    content={<ChartTooltipContent config={trendConfig} />}
                  />
                  <Bar dataKey="count" fill="var(--color-count)" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card className={cn(cardClass, "xl:col-span-4")}>
          <CardHeader className={cn(cardHeaderClass, "flex-row items-center justify-between")}>
            <div>
              <CardTitle>签名密钥状态</CardTitle>
              <CardDescription>当前可签发与可验证状态</CardDescription>
            </div>
            <Badge variant={activeKeys.length > 0 ? "default" : "destructive"}>
              {activeKeys.length > 0 ? "可用" : "不可用"}
            </Badge>
          </CardHeader>
          <CardContent className="grid gap-3 p-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border bg-background/40 p-4">
                <div className="text-xs font-bold text-muted-foreground">签名密钥</div>
                <div className="mt-3 text-4xl font-black leading-none tracking-[-0.055em]">
                  {keyFiles.length}
                </div>
              </div>
              <div className="rounded-xl border bg-background/40 p-4">
                <div className="text-xs font-bold text-muted-foreground">可用密钥</div>
                <div className="mt-3 text-4xl font-black leading-none tracking-[-0.055em]">
                  {activeKeys.length}
                </div>
              </div>
            </div>
            <div className="rounded-xl border bg-background/40 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-bold">当前默认签名</div>
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    currentKey?.active ? "bg-emerald-600" : "bg-red-600",
                  )}
                />
              </div>
              <div className="mt-2 truncate font-mono text-sm font-semibold">
                {props.boot.defaults.keyId || "未设置"}
              </div>
              <div className="mt-2 text-xs text-muted-foreground">
                {currentKey?.active ? "当前默认签名可用于签发" : "当前默认签名不可用"}
              </div>
            </div>
            <div className="rounded-xl border bg-background/40 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-bold">验证覆盖</div>
                <div className="font-black tracking-[-0.04em]">
                  {props.boot.keys.publicKeys.length}
                </div>
              </div>
              <div className="mt-2 text-xs text-muted-foreground">应用当前可识别的签名编号</div>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-12">
        <Card className={cn(cardClass, "xl:col-span-4")}>
          <CardHeader className={cardHeaderClass}>
            <CardTitle>授权结构</CardTitle>
            <CardDescription>永久、限期与过期授权占比</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 p-4">
            {total === 0 ? (
              <EmptyChart className="min-h-[240px]">暂无结构数据</EmptyChart>
            ) : (
              <>
                <ChartContainer config={structureConfig} className="h-[170px]">
                  <PieChart>
                    <Tooltip content={<ChartTooltipContent config={structureConfig} />} />
                    <Pie
                      data={structureData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={50}
                      outerRadius={76}
                      paddingAngle={3}
                      stroke="hsl(var(--card))"
                      strokeWidth={4}
                    >
                      {structureData.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ChartContainer>
                <div className="grid gap-2">
                  {structureData.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="flex items-center gap-2 font-bold">
                        <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
                        {item.name}
                      </div>
                      <span className="text-muted-foreground">
                        {item.value} · {percent(item.value, Math.max(total, 1))}%
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card className={cn(cardClass, "xl:col-span-4")}>
          <CardHeader className={cn(cardHeaderClass, "flex-row items-center justify-between")}>
            <div>
              <CardTitle>密钥使用分布</CardTitle>
              <CardDescription>不同签名密钥的签发数量</CardDescription>
            </div>
            <Badge variant="outline">{keyUsage.length} 个密钥</Badge>
          </CardHeader>
          <CardContent className="p-4">
            {keyUsageData.length === 0 ? (
              <EmptyChart className="min-h-[240px]">暂无密钥使用数据</EmptyChart>
            ) : (
              <ChartContainer config={keyConfig} className="h-[240px]">
                <BarChart
                  data={keyUsageData}
                  layout="vertical"
                  margin={{ top: 6, right: 20, left: 8, bottom: 6 }}
                >
                  <CartesianGrid horizontal={false} stroke="rgba(33,24,13,.1)" />
                  <XAxis type="number" hide />
                  <YAxis
                    dataKey="name"
                    type="category"
                    axisLine={false}
                    tickLine={false}
                    width={92}
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(245,166,35,.08)" }}
                    content={<ChartTooltipContent config={keyConfig} />}
                  />
                  <Bar
                    dataKey="count"
                    fill="var(--color-count)"
                    radius={[0, 8, 8, 0]}
                    barSize={18}
                  />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card className={cn(cardClass, "xl:col-span-4")}>
          <CardHeader className={cardHeaderClass}>
            <CardTitle>到期风险</CardTitle>
            <CardDescription>按处理优先级拆分</CardDescription>
          </CardHeader>
          <CardContent className="p-4">
            {total === 0 ? (
              <EmptyChart className="min-h-[240px]">暂无风险数据</EmptyChart>
            ) : (
              <ChartContainer config={riskConfig} className="h-[240px]">
                <BarChart
                  data={riskData}
                  layout="vertical"
                  margin={{ top: 8, right: 18, left: 4, bottom: 8 }}
                >
                  <CartesianGrid horizontal={false} stroke="rgba(33,24,13,.1)" />
                  <XAxis type="number" hide />
                  <YAxis
                    dataKey="name"
                    type="category"
                    axisLine={false}
                    tickLine={false}
                    width={92}
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(245,166,35,.08)" }}
                    content={<ChartTooltipContent config={riskConfig} />}
                  />
                  <Bar dataKey="value" radius={[0, 8, 8, 0]} barSize={18}>
                    {riskData.map((item) => (
                      <Cell key={item.name} fill={item.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-12">
        <Card className={cn(cardClass, "min-w-0 xl:col-span-8")}>
          <CardHeader className={cn(cardHeaderClass, "flex-row items-center justify-between")}>
            <div>
              <CardTitle>最近授权记录</CardTitle>
              <CardDescription>售后核对时使用</CardDescription>
            </div>
            <Badge variant="outline">{recentRecords.length} 条</Badge>
          </CardHeader>
          <CardContent className="p-0">
            {recentRecords.length === 0 ? (
              <div className="m-4 rounded-xl border border-dashed bg-background/40 p-8 text-center text-sm text-muted-foreground">
                暂无授权记录
              </div>
            ) : (
              <div className="min-w-full overflow-x-auto">
                <div className="grid min-w-[660px] grid-cols-[1.45fr_0.72fr_0.62fr_0.62fr] gap-3 border-b bg-primary/[0.055] px-4 py-3 text-xs font-bold text-muted-foreground">
                  <span>客户</span>
                  <span>期限</span>
                  <span>密钥</span>
                  <span>状态</span>
                </div>
                {recentRecords.map((record) => {
                  const active = recordActive(record);
                  return (
                    <div
                      key={record.id}
                      className="grid min-w-[660px] grid-cols-[1.45fr_0.72fr_0.62fr_0.62fr] items-center gap-3 border-b px-4 py-3 text-sm last:border-b-0"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{record.email || "未填写邮箱"}</div>
                        <code className="mt-1 block truncate text-xs text-muted-foreground">
                          {record.licenseId}
                        </code>
                      </div>
                      <div className="whitespace-nowrap">{formatUnix(record.expiresAt)}</div>
                      <div className="truncate">{record.keyId || "legacy"}</div>
                      <Badge variant="outline" className="w-max gap-1.5 rounded-full">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            active ? "bg-emerald-600" : "bg-red-600",
                          )}
                        />
                        {active ? "有效" : "过期"}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className={cn(cardClass, "min-w-0 xl:col-span-4")}>
          <CardHeader className={cn(cardHeaderClass, "flex-row items-center justify-between")}>
            <div>
              <CardTitle>即将到期</CardTitle>
              <CardDescription>优先跟进最近到期客户</CardDescription>
            </div>
            <Badge variant="outline">{expiring.length} 条</Badge>
          </CardHeader>
          <CardContent className="p-0">
            {expiring.length === 0 ? (
              <div className="m-4 rounded-xl border border-dashed bg-background/40 p-8 text-center text-sm text-muted-foreground">
                暂无即将到期授权
              </div>
            ) : (
              <div className="divide-y divide-border/70">
                {expiring.slice(0, 6).map((record) => (
                  <div key={record.id} className="grid gap-2 px-4 py-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 truncate font-semibold">
                        {record.email || "未填写邮箱"}
                      </div>
                      <Badge variant="outline" className="shrink-0 text-amber-800">
                        {formatUnix(record.expiresAt)}
                      </Badge>
                    </div>
                    <code className="block truncate text-xs text-muted-foreground">
                      {record.licenseId}
                    </code>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
