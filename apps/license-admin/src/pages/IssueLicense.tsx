import { useEffect, useState } from "react";
import { CalendarIcon } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Calendar } from "../components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Textarea } from "../components/ui/textarea";
import { api } from "../lib/api";
import type { GenerateResult, IssueForm, KeyFile } from "../lib/types";

function padDatePart(value: number) {
  return String(value).padStart(2, "0");
}

function toDateTimeLocalValue(date: Date) {
  const day = `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`;
  const time = `${padDatePart(date.getHours())}:${padDatePart(date.getMinutes())}:${padDatePart(date.getSeconds())}`;
  return `${day}T${time}`;
}

function parseDateTimeLocalValue(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return undefined;
  const [, year, month, day, hour, minute, second = "0"] = match;
  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  );
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function formatExpiresAt(value: string) {
  const date = parseDateTimeLocalValue(value);
  if (!date) return "选择到期时间";
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function updateDatePart(value: string, day: Date) {
  const current = parseDateTimeLocalValue(value) || new Date();
  const next = new Date(day);
  next.setHours(current.getHours(), current.getMinutes(), current.getSeconds(), 0);
  return toDateTimeLocalValue(next);
}

function updateTimePart(value: string, part: "hour" | "minute" | "second", raw: string) {
  const current = parseDateTimeLocalValue(value) || new Date();
  const max = part === "hour" ? 23 : 59;
  const nextValue = Math.min(Math.max(Number(raw || 0), 0), max);
  if (part === "hour") current.setHours(nextValue);
  if (part === "minute") current.setMinutes(nextValue);
  if (part === "second") current.setSeconds(nextValue);
  return toDateTimeLocalValue(current);
}

function getTimePart(value: string, part: "hour" | "minute" | "second") {
  const date = parseDateTimeLocalValue(value);
  if (!date) return "";
  if (part === "hour") return padDatePart(date.getHours());
  if (part === "minute") return padDatePart(date.getMinutes());
  return padDatePart(date.getSeconds());
}

function oneYearFromNow() {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 1);
  return toDateTimeLocalValue(date);
}

/** 签发授权页面，收集客户信息并生成可发放的授权码*/
export function IssueLicense(props: {
  defaults: { licenseId: string; keyId: string };
  keyFiles: KeyFile[];
  onIssued: () => Promise<void>;
}) {
  const [form, setForm] = useState<IssueForm>({
    email: "",
    machineCode: "",
    expiresAt: "",
    note: "",
  });
  const [selectedKeyId, setSelectedKeyId] = useState(props.defaults.keyId);
  const [previewLicenseId, setPreviewLicenseId] = useState(props.defaults.licenseId);
  const [licenseKey, setLicenseKey] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [durationShortcut, setDurationShortcut] = useState<string | undefined>();

  /** 更新单个表单字段，保持字段类型和 IssueForm 一致 */
  const update = <K extends keyof IssueForm>(key: K, value: IssueForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const applyDurationShortcut = (value: string) => {
    setDurationShortcut(value);
    if (value === "1y") update("expiresAt", oneYearFromNow());
  };

  useEffect(() => setPreviewLicenseId(props.defaults.licenseId), [props.defaults.licenseId]);

  useEffect(() => {
    const selectedExists = props.keyFiles.some((item) => item.keyId === selectedKeyId);
    if (selectedExists) return;
    const defaultKey = props.keyFiles.find((item) => item.keyId === props.defaults.keyId);
    setSelectedKeyId(defaultKey?.keyId || props.keyFiles[0]?.keyId || "");
  }, [props.defaults.keyId, props.keyFiles, selectedKeyId]);

  const selectedKey = props.keyFiles.find((item) => item.keyId === selectedKeyId);

  /** 调用后端签发授权，成功后刷新统计和下一份授权编号 */
  const issue = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      const result = await api<GenerateResult>("/api/licenses", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          keyId: selectedKey?.keyId || "",
          licenseId: previewLicenseId,
          plan: "lifetime",
        }),
      });
      setLicenseKey(result.key);
      setCopied(false);
      await props.onIssued();
      const defaults = await api<{ licenseId: string; keyId: string }>("/api/defaults");
      setPreviewLicenseId(defaults.licenseId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  /** 复制生成结果，避免用户手动选中长文本 */
  const copyLicenseKey = async () => {
    if (!licenseKey) return;
    await navigator.clipboard.writeText(licenseKey);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card className="overflow-hidden rounded-2xl shadow-none">
        <CardHeader className="flex-row items-start justify-between border-b py-4">
          <div>
            <CardTitle>客户授权信息</CardTitle>
            <CardDescription>按客户邮箱、机器码、期限和签名密钥生成一份可发放授权</CardDescription>
          </div>
          <Badge variant="outline">编号自动生成</Badge>
        </CardHeader>
        <CardContent className="p-4">
          <form className="grid gap-4" onSubmit={issue}>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="license-email">客户邮箱</Label>
                <Input
                  id="license-email"
                  required
                  type="email"
                  placeholder="填写付款用户邮箱"
                  value={form.email}
                  onChange={(event) => update("email", event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="license-expires">到期时间</Label>
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_118px]">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        id="license-expires"
                        variant="outline"
                        className="h-11 justify-start rounded-lg border-input bg-card px-3 text-left font-normal shadow-sm hover:bg-card"
                        type="button"
                      >
                        <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                        <span className={form.expiresAt ? "" : "text-muted-foreground"}>
                          {formatExpiresAt(form.expiresAt)}
                        </span>
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[328px] p-0">
                      <Calendar
                        mode="single"
                        selected={parseDateTimeLocalValue(form.expiresAt)}
                        onSelect={(date) => {
                          if (!date) return;
                          setDurationShortcut(undefined);
                          update("expiresAt", updateDatePart(form.expiresAt, date));
                        }}
                      />
                      <div className="border-t bg-popover p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <div className="text-xs font-bold text-foreground">到期时间</div>
                          <Button
                            className="h-7 px-2 text-xs"
                            variant="ghost"
                            type="button"
                            onClick={() => {
                              setDurationShortcut(undefined);
                              update("expiresAt", "");
                            }}
                          >
                            清空
                          </Button>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {(["hour", "minute", "second"] as const).map((part) => (
                            <label key={part} className="grid gap-1">
                              <span className="text-center text-[11px] font-semibold text-muted-foreground">
                                {part === "hour" ? "时" : part === "minute" ? "分" : "秒"}
                              </span>
                              <Input
                                aria-label={
                                  part === "hour" ? "小时" : part === "minute" ? "分钟" : "秒"
                                }
                                className="h-9 rounded-xl bg-card text-center shadow-none"
                                max={part === "hour" ? 23 : 59}
                                min={0}
                                placeholder="00"
                                type="number"
                                value={getTimePart(form.expiresAt, part)}
                                onChange={(event) => {
                                  setDurationShortcut(undefined);
                                  update(
                                    "expiresAt",
                                    updateTimePart(form.expiresAt, part, event.target.value),
                                  );
                                }}
                              />
                            </label>
                          ))}
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>
                  <Select value={durationShortcut} onValueChange={applyDurationShortcut}>
                    <SelectTrigger aria-label="快捷期限">
                      <SelectValue placeholder="快捷期限" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1y">1 年</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div className="grid gap-2">
              <Label>授权编码</Label>
              <div className="truncate rounded-lg border bg-card/80 px-3 py-2.5 font-mono text-sm font-semibold">
                {previewLicenseId}
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="license-machine">机器码</Label>
              <Input
                id="license-machine"
                required
                placeholder="KGL-8F42-7C19-BD63-21A0"
                value={form.machineCode}
                onChange={(event) => update("machineCode", event.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="license-note">备注</Label>
              <Textarea
                id="license-note"
                className="min-h-24 resize-none"
                placeholder="订单号、渠道或售后备注"
                value={form.note}
                onChange={(event) => update("note", event.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <Label>当前签名</Label>
              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <Select
                  value={selectedKeyId}
                  onValueChange={setSelectedKeyId}
                  disabled={props.keyFiles.length === 0}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="请选择签名密钥" />
                  </SelectTrigger>
                  <SelectContent>
                    {props.keyFiles.map((item) => (
                      <SelectItem key={item.id} value={item.keyId}>
                        {item.keyId}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Badge
                  variant={selectedKey?.active ? "default" : "secondary"}
                  className="justify-center rounded-lg px-4 py-2 text-sm"
                >
                  {selectedKey?.active ? "可用" : "不可用"}
                </Badge>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {error}
              </div>
            )}

            <Button className="h-11 rounded-xl" type="submit" disabled={!selectedKey}>
              生成授权码
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid content-start gap-4">
        <Card className="overflow-hidden rounded-2xl shadow-none">
          <CardHeader className="flex-row items-center justify-between border-b py-4">
            <div>
              <CardTitle>授权码</CardTitle>
              <CardDescription>复制后直接发给客户</CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              type="button"
              disabled={!licenseKey}
              onClick={copyLicenseKey}
            >
              {copied ? "已复制" : "复制"}
            </Button>
          </CardHeader>
          <CardContent className="p-4">
            <Textarea
              className="min-h-[270px] resize-none rounded-2xl border-0 bg-stone-950 font-mono text-xs leading-relaxed text-stone-100 placeholder:text-stone-500 focus-visible:ring-0"
              readOnly
              value={licenseKey}
              placeholder="生成后显示授权码"
            />
          </CardContent>
        </Card>

        <Card className="overflow-hidden rounded-2xl shadow-none">
          <CardHeader className="flex-row items-center justify-between border-b py-4">
            <div>
              <CardTitle>授权信息确认</CardTitle>
              <CardDescription>发送给客户前请确认关键信息</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-4 text-sm leading-6 text-muted-foreground">
            确认客户邮箱、授权期限、机器码和备注信息后，再将授权码发给用户
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
