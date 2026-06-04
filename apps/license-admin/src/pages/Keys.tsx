import { useState } from "react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { api } from "../lib/api";
import { formatUnix, nextRotatingKeyId } from "../lib/format";
import type { KeyFile, PublicKey } from "../lib/types";

/** 密钥管理页面，负责创建签名密钥并展示应用可识别的公钥编号 */
export function Keys(props: {
  keyFiles: KeyFile[];
  publicKeys: PublicKey[];
  onChanged: () => Promise<void>;
}) {
  const [keyId, setKeyId] = useState(nextRotatingKeyId());
  const [error, setError] = useState("");

  /** 创建一组新的签名密钥，并同步刷新内置公钥列表 */
  const createKey = async () => {
    setError("");
    try {
      await api<KeyFile>("/api/keys", { method: "POST", body: JSON.stringify({ keyId }) });
      await props.onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
      <Card className="overflow-hidden rounded-2xl shadow-none xl:sticky xl:top-0 xl:self-start">
        <CardHeader className="border-b py-4">
          <CardTitle>创建签名密钥</CardTitle>
          <CardDescription>用于后续签发和识别授权来源</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 p-4">
          <div className="grid gap-2">
            <Label htmlFor="new-key-id">密钥编号</Label>
            <Input
              id="new-key-id"
              value={keyId}
              onChange={(event) => setKeyId(event.target.value)}
            />
          </div>
          <Button className="h-11 rounded-xl" type="button" onClick={createKey}>
            新建密钥
          </Button>
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {error}
            </div>
          )}
          <div className="rounded-xl border bg-background/40 p-4 text-sm leading-6 text-muted-foreground">
            日常使用一组默认密钥即可，需要切换签名策略时再创建新密钥
          </div>
        </CardContent>
      </Card>

      <div className="grid min-w-0 gap-4">
        <Card className="overflow-hidden rounded-2xl shadow-none">
          <CardHeader className="flex-row items-center justify-between border-b py-4">
            <div>
              <CardTitle>密钥库</CardTitle>
              <CardDescription>当前可用于签发授权的签名密钥</CardDescription>
            </div>
            <Badge variant="outline">{props.keyFiles.length} 组密钥</Badge>
          </CardHeader>
          <CardContent className="p-0">
            {props.keyFiles.length === 0 ? (
              <div className="m-4 rounded-xl border border-dashed bg-background/40 p-8 text-center text-sm text-muted-foreground">
                暂无签名密钥
              </div>
            ) : (
              <div className="min-w-full overflow-x-auto">
                <div className="grid min-w-[680px] grid-cols-[1.2fr_0.8fr_0.7fr_0.7fr] gap-4 border-b bg-primary/[0.055] px-4 py-3 text-xs font-bold text-muted-foreground">
                  <span>密钥编号</span>
                  <span>创建时间</span>
                  <span>状态</span>
                  <span>用途</span>
                </div>
                {props.keyFiles.map((item) => (
                  <div
                    key={item.id}
                    className="grid min-w-[680px] grid-cols-[1.2fr_0.8fr_0.7fr_0.7fr] items-center gap-4 border-b px-4 py-4 text-sm last:border-b-0"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold">{item.keyId}</div>
                      {item.builtIn && (
                        <div className="mt-1 text-xs text-muted-foreground">默认密钥</div>
                      )}
                    </div>
                    <div className="text-muted-foreground">{formatUnix(item.createdAt)}</div>
                    <Badge variant={item.active ? "default" : "secondary"} className="w-max">
                      {item.active ? "可用" : "不可用"}
                    </Badge>
                    <div className="text-muted-foreground">授权签发</div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden rounded-2xl shadow-none">
          <CardHeader className="flex-row items-center justify-between border-b py-4">
            <div>
              <CardTitle>验证覆盖</CardTitle>
              <CardDescription>应用当前可识别的签名编号</CardDescription>
            </div>
            <Badge variant="outline">{props.publicKeys.length} 个编号</Badge>
          </CardHeader>
          <CardContent className="p-4">
            {props.publicKeys.length === 0 ? (
              <div className="rounded-xl border border-dashed bg-background/40 p-8 text-center text-sm text-muted-foreground">
                暂无验证密钥
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {props.publicKeys.map((item) => (
                  <Badge key={item.id} variant="outline" className="rounded-lg px-3 py-1 text-sm">
                    {item.id}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
