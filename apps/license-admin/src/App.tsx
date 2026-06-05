import { lazy, Suspense, type FormEvent, useCallback, useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { AppShell, type PageKey } from "./components/AppShell";
import { Button } from "./components/ui/button";
import { Card, CardContent } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
import { api, clearAdminToken, setAdminToken } from "./lib/api";
import type { AdminUser, Analytics, AuthStatus, Bootstrap, LoginResult } from "./lib/types";

type AuthMode = "loading" | "setup" | "login" | "ready";

const emptyAuthForm = { email: "", username: "", password: "" };

const Dashboard = lazy(() =>
  import("./pages/Dashboard").then((mod) => ({ default: mod.Dashboard })),
);
const IssueLicense = lazy(() =>
  import("./pages/IssueLicense").then((mod) => ({ default: mod.IssueLicense })),
);
const Keys = lazy(() => import("./pages/Keys").then((mod) => ({ default: mod.Keys })));
const Records = lazy(() => import("./pages/Records").then((mod) => ({ default: mod.Records })));
const Users = lazy(() => import("./pages/Users").then((mod) => ({ default: mod.Users })));

/** 授权后台入口，负责登录态、初始化数据和页面切换 */
export default function App() {
  const [page, setPage] = useState<PageKey>("dashboard");
  const [mode, setMode] = useState<AuthMode>("loading");
  const [authForm, setAuthForm] = useState(emptyAuthForm);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [error, setError] = useState("");

  /** 检查后台是否已初始化，以及当前 token 是否仍然有效 */
  const loadAuthStatus = useCallback(async () => {
    setError("");
    const status = await api<AuthStatus>("/api/auth/status");
    if (status.setupRequired) {
      clearAdminToken();
      setUser(null);
      setMode("setup");
      return;
    }
    if (!status.authenticated || !status.user) {
      clearAdminToken();
      setUser(null);
      setMode("login");
      return;
    }
    setUser(status.user);
    setMode("ready");
  }, []);

  /** 刷新后台启动数据和概览统计，签发或密钥变化后复用 */
  const refresh = useCallback(async () => {
    const [bootstrap, analyticsData] = await Promise.all([
      api<Bootstrap>("/api/bootstrap"),
      api<Analytics>("/api/analytics"),
    ]);
    setBoot(bootstrap);
    setAnalytics(analyticsData);
  }, []);

  useEffect(() => {
    loadAuthStatus().catch((err) => {
      setError(err instanceof Error ? err.message : String(err));
      setMode("login");
    });
  }, [loadAuthStatus]);

  useEffect(() => {
    if (mode !== "ready") return;
    refresh().catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [mode, refresh]);

  /** 首次使用时创建管理员，并直接进入后台 */
  const submitSetup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    try {
      const result = await api<LoginResult>("/api/auth/setup", {
        method: "POST",
        body: JSON.stringify(authForm),
      });
      setAdminToken(result.token);
      setUser(result.user);
      setMode("ready");
      setAuthForm(emptyAuthForm);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  /** 使用邮箱和密码登录授权后台 */
  const submitLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    try {
      const result = await api<LoginResult>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: authForm.email, password: authForm.password }),
      });
      setAdminToken(result.token);
      setUser(result.user);
      setMode("ready");
      setAuthForm(emptyAuthForm);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  /** 退出后台并清空本地会话，接口失败时也优先完成本地退出 */
  const logout = async () => {
    try {
      await api<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
    } catch {
      // 本地退出优先，不阻塞清理会话
    }
    clearAdminToken();
    setUser(null);
    setBoot(null);
    setAnalytics(null);
    setMode("login");
    setPage("dashboard");
  };

  if (mode === "loading") {
    return <LoadingState />;
  }

  if (mode === "setup" || mode === "login") {
    return (
      <AuthPanel
        mode={mode}
        form={authForm}
        error={error}
        onFormChange={setAuthForm}
        onSubmit={mode === "setup" ? submitSetup : submitLogin}
      />
    );
  }

  if (error) {
    return (
      <main className="admin-surface admin-grid grid min-h-screen place-items-center p-6 text-foreground">
        <Card className="max-w-lg border-red-200 bg-red-50 text-red-800">
          <CardContent className="flex items-start gap-3 p-6">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <div className="font-bold">授权后台加载失败</div>
              <div className="mt-2 text-sm leading-6">{error}</div>
              <Button className="mt-4" type="button" variant="outline" onClick={logout}>
                重新登录
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (!boot) {
    return <LoadingState />;
  }

  return (
    <AppShell page={page} onPageChange={setPage} user={user} onLogout={logout}>
      <Suspense fallback={<PageLoadingState />}>
        {page === "dashboard" && <Dashboard boot={boot} analytics={analytics} />}
        {page === "issue" && (
          <IssueLicense defaults={boot.defaults} keyFiles={boot.keys.files} onIssued={refresh} />
        )}
        {page === "records" && <Records />}
        {page === "keys" && (
          <Keys keyFiles={boot.keys.files} publicKeys={boot.keys.publicKeys} onChanged={refresh} />
        )}
        {page === "users" && <Users />}
      </Suspense>
    </AppShell>
  );
}

/** 后台初始加载和刷新阶段的占位界面 */
function LoadingState() {
  return (
    <main className="admin-surface admin-grid grid min-h-screen place-items-center text-foreground">
      <div className="rounded-3xl border bg-card/90 px-6 py-4 text-sm font-semibold shadow-xl backdrop-blur">
        加载授权后台中
      </div>
    </main>
  );
}

/** 后台页面 chunk 加载时的内容区占位 */
function PageLoadingState() {
  return (
    <div className="grid min-h-[360px] place-items-center rounded-2xl border bg-card/80 text-sm font-semibold text-muted-foreground">
      加载页面中
    </div>
  );
}

/** 登录和首次创建管理员共用的认证表单 */
function AuthPanel(props: {
  mode: "setup" | "login";
  form: typeof emptyAuthForm;
  error: string;
  onFormChange: (form: typeof emptyAuthForm) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const setup = props.mode === "setup";
  const passwordReady = setup ? props.form.password.trim().length >= 6 : props.form.password.trim();
  return (
    <main className="admin-surface admin-grid grid min-h-screen place-items-center p-6 text-foreground">
      <Card className="w-full max-w-md shadow-none">
        <CardContent className="p-6">
          <div>
            <div className="text-xl font-black tracking-[-0.04em]">
              {setup ? "创建管理员" : "登录授权后台"}
            </div>
            <div className="mt-2 text-sm leading-6 text-muted-foreground">
              {setup ? "首次使用需要创建一个管理员账号" : "请输入管理员账号和密码"}
            </div>
          </div>
          <form className="mt-6 grid gap-4" onSubmit={props.onSubmit}>
            <div className="grid gap-2">
              <Label htmlFor="auth-email">邮箱</Label>
              <Input
                id="auth-email"
                autoFocus
                type="email"
                value={props.form.email}
                placeholder="name@example.com"
                onChange={(event) =>
                  props.onFormChange({ ...props.form, email: event.target.value })
                }
              />
            </div>
            {setup && (
              <div className="grid gap-2">
                <Label htmlFor="auth-username">用户名</Label>
                <Input
                  id="auth-username"
                  value={props.form.username}
                  placeholder="管理员"
                  onChange={(event) =>
                    props.onFormChange({ ...props.form, username: event.target.value })
                  }
                />
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="auth-password">密码</Label>
              <Input
                id="auth-password"
                type="password"
                value={props.form.password}
                placeholder="至少 6 位"
                onChange={(event) =>
                  props.onFormChange({ ...props.form, password: event.target.value })
                }
              />
            </div>
            <Button type="submit" disabled={!props.form.email.trim() || !passwordReady}>
              {setup ? "创建并进入" : "登录"}
            </Button>
          </form>
          {props.error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {props.error}
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
