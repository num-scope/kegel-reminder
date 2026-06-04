import { useEffect, useState } from "react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { api } from "../lib/api";
import { formatUnix } from "../lib/format";
import type { AdminUser } from "../lib/types";

const emptyForm = { email: "", username: "", password: "" };

/** 后台用户管理页面，负责创建、停用、重置密码和删除用户 */
export function Users() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [resetPassword, setResetPassword] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const canCreateUser = form.email.trim() && form.password.trim().length >= 6;

  /** 加载当前可登录授权后台的用户列表 */
  const loadUsers = async () => {
    setUsers(await api<AdminUser[]>("/api/users"));
  };

  useEffect(() => {
    loadUsers().catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  /** 创建后台用户，成功后清空表单并刷新列表 */
  const createUser = async () => {
    setError("");
    setLoading(true);
    try {
      await api<AdminUser>("/api/users", { method: "POST", body: JSON.stringify(form) });
      setForm(emptyForm);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  /** 启用或停用用户，后端会保护最后一个可用管理员 */
  const toggleUser = async (user: AdminUser) => {
    setError("");
    try {
      await api<AdminUser>(`/api/users/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !user.active }),
      });
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  /** 重置用户密码，成功后清空当前输入框 */
  const savePassword = async (user: AdminUser) => {
    const password = resetPassword[user.id] || "";
    setError("");
    try {
      await api<{ ok: boolean }>(`/api/users/${user.id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      setResetPassword((current) => ({ ...current, [user.id]: "" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  /** 删除用户，后端会同步清理该用户会话 */
  const deleteUser = async (user: AdminUser) => {
    setError("");
    try {
      await api<{ ok: boolean }>(`/api/users/${user.id}`, { method: "DELETE" });
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
      <Card className="overflow-hidden rounded-2xl shadow-none xl:sticky xl:top-0 xl:self-start">
        <CardHeader className="border-b py-4">
          <CardTitle>新建用户</CardTitle>
          <CardDescription>用于登录授权后台</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 p-4">
          <div className="grid gap-2">
            <Label htmlFor="admin-user-email">邮箱</Label>
            <Input
              id="admin-user-email"
              value={form.email}
              type="email"
              placeholder="name@example.com"
              onChange={(event) =>
                setForm((current) => ({ ...current, email: event.target.value }))
              }
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="admin-user-username">用户名</Label>
            <Input
              id="admin-user-username"
              value={form.username}
              placeholder="admin"
              onChange={(event) =>
                setForm((current) => ({ ...current, username: event.target.value }))
              }
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="admin-user-password">初始密码</Label>
            <Input
              id="admin-user-password"
              value={form.password}
              type="password"
              placeholder="至少 6 位"
              onChange={(event) =>
                setForm((current) => ({ ...current, password: event.target.value }))
              }
            />
          </div>
          <Button
            className="h-11 rounded-xl"
            type="button"
            disabled={loading || !canCreateUser}
            onClick={createUser}
          >
            创建用户
          </Button>
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden rounded-2xl shadow-none">
        <CardHeader className="flex-row items-center justify-between border-b py-4">
          <div>
            <CardTitle>用户列表</CardTitle>
            <CardDescription>管理可访问授权后台的账号</CardDescription>
          </div>
          <Badge variant="outline">{users.length} 个用户</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {users.length === 0 ? (
            <div className="m-4 rounded-xl border border-dashed bg-background/40 p-8 text-center text-sm text-muted-foreground">
              暂无用户
            </div>
          ) : (
            <Table>
              <TableHeader className="bg-primary/[0.055]">
                <TableRow>
                  <TableHead className="min-w-[260px]">用户</TableHead>
                  <TableHead className="min-w-[150px]">创建时间</TableHead>
                  <TableHead className="min-w-[120px]">状态</TableHead>
                  <TableHead className="min-w-[290px]">重置密码</TableHead>
                  <TableHead className="min-w-[180px] text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <div className="font-bold">{user.username || user.email}</div>
                      <div className="mt-1 text-xs text-muted-foreground">{user.email}</div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatUnix(user.createdAt)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.active ? "default" : "secondary"} className="w-max">
                        {user.active ? "可用" : "已停用"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Input
                          className="h-9"
                          type="password"
                          value={resetPassword[user.id] || ""}
                          placeholder="至少 6 位"
                          onChange={(event) =>
                            setResetPassword((current) => ({
                              ...current,
                              [user.id]: event.target.value,
                            }))
                          }
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={(resetPassword[user.id] || "").trim().length < 6}
                          onClick={() => savePassword(user)}
                        >
                          保存
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => toggleUser(user)}
                        >
                          {user.active ? "停用" : "启用"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => deleteUser(user)}
                        >
                          删除
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
