import { useEffect, useState } from "react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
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

/** 签发授权页面，收集客户信息并生成可发放的 License Key */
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

  /** 更新单个表单字段，保持字段类型和 IssueForm 一致 */
  const update = <K extends keyof IssueForm>(key: K, value: IssueForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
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
            <CardDescription>按客户、机器码、期限和签名密钥生成一份可发放授权</CardDescription>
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
                  placeholder="customer@example.com"
                  value={form.email}
                  onChange={(event) => update("email", event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="license-expires">到期时间</Label>
                <Input
                  id="license-expires"
                  type="datetime-local"
                  step="1"
                  value={form.expiresAt}
                  onChange={(event) => update("expiresAt", event.target.value)}
                />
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
              生成 License Key
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid content-start gap-4">
        <Card className="overflow-hidden rounded-2xl shadow-none">
          <CardHeader className="flex-row items-center justify-between border-b py-4">
            <div>
              <CardTitle>License Key</CardTitle>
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
              placeholder="生成后显示 License Key"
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
            确认邮箱、授权期限、机器码和备注信息后，再将 License Key 发给用户
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
