import logoMark from "../assets/logo-mark.svg";
import { Button } from "./ui/button";
import { cn } from "../lib/cn";
import type { AdminUser } from "../lib/types";

export type PageKey = "dashboard" | "issue" | "records" | "keys" | "users";

const NAV: { id: PageKey; label: string }[] = [
  { id: "dashboard", label: "概览" },
  { id: "keys", label: "密钥管理" },
  { id: "issue", label: "签发授权" },
  { id: "records", label: "授权记录" },
  { id: "users", label: "用户管理" },
];

const PAGE_META: Record<PageKey, { title: string; desc: string }> = {
  dashboard: {
    title: "授权运营概览",
    desc: "查看授权规模、增长趋势和即将到期客户",
  },
  keys: {
    title: "密钥管理",
    desc: "管理签名密钥与当前可验证的授权范围",
  },
  issue: {
    title: "签发授权",
    desc: "为客户机器生成绑定授权码",
  },
  records: {
    title: "授权记录",
    desc: "搜索、复制和核对已经签发的授权",
  },
  users: {
    title: "用户管理",
    desc: "管理授权后台登录账号",
  },
};

/** 授权后台主框架，固定左侧导航并让右侧内容独立滚动 */
export function AppShell(props: {
  page: PageKey;
  onPageChange: (page: PageKey) => void;
  user: AdminUser | null;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const meta = PAGE_META[props.page];

  return (
    <main className="admin-surface h-screen overflow-hidden text-foreground">
      <div className="h-screen w-full overflow-hidden">
        <div className="admin-app-shell grid h-screen overflow-hidden bg-card lg:grid-cols-[256px_minmax(0,1fr)]">
          <aside className="hidden h-screen overflow-hidden bg-stone-950 text-stone-50 lg:grid lg:grid-rows-[auto_1fr_auto]">
            <section className="border-b border-white/10 px-5 py-6">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/[0.055] ring-1 ring-white/10">
                  <img src={logoMark} alt="提肛了吗" className="h-6 w-6" />
                </span>
                <div>
                  <div className="text-lg font-black tracking-[-0.04em]">License Center</div>
                  <div className="mt-0.5 text-xs text-stone-400">提肛了吗授权后台</div>
                </div>
              </div>
            </section>

            <nav className="grid content-start gap-1 px-3 py-4">
              {NAV.map((item) => {
                const active = props.page === item.id;
                return (
                  <Button
                    key={item.id}
                    type="button"
                    variant="ghost"
                    aria-current={active ? "page" : undefined}
                    onClick={() => props.onPageChange(item.id)}
                    className={cn(
                      "relative h-12 justify-start rounded-xl px-3 text-left text-sm font-bold text-stone-400 hover:bg-white/[0.06] hover:text-stone-100",
                      active
                        ? "bg-primary/[0.13] text-stone-50 ring-1 ring-primary/[0.24] hover:bg-primary/[0.13]"
                        : "",
                    )}
                  >
                    {active && (
                      <span className="absolute -left-3 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-primary" />
                    )}
                    <span>{item.label}</span>
                  </Button>
                );
              })}
            </nav>

            <footer className="border-t border-white/10 px-5 py-5 text-xs leading-5 text-stone-500">
              本地授权运营台
              <br />
              签发、核对和维护客户授权
            </footer>
          </aside>

          <section className="grid h-screen min-w-0 grid-rows-[auto_1fr] overflow-hidden">
            <header className="flex min-h-[76px] flex-col gap-3 border-b border-border/70 bg-card/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-7">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-stone-950 ring-1 ring-border lg:hidden">
                  <img src={logoMark} alt="提肛了吗" className="h-5 w-5" />
                </span>
                <div className="min-w-0 text-sm text-muted-foreground">
                  <b className="font-bold text-foreground">授权后台</b> /{" "}
                  {NAV.find((item) => item.id === props.page)?.label}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="hidden items-center rounded-lg border bg-background/60 px-3 text-xs font-semibold text-muted-foreground sm:flex">
                  {props.user?.username || props.user?.email}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => props.onPageChange("records")}
                >
                  授权记录
                </Button>
                <Button type="button" onClick={() => props.onPageChange("issue")}>
                  签发授权
                </Button>
                <Button type="button" variant="ghost" onClick={props.onLogout}>
                  退出
                </Button>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-border/70 pt-3 lg:hidden sm:basis-full">
                {NAV.map((item) => (
                  <Button
                    key={item.id}
                    type="button"
                    size="sm"
                    variant={props.page === item.id ? "default" : "ghost"}
                    aria-current={props.page === item.id ? "page" : undefined}
                    onClick={() => props.onPageChange(item.id)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            </header>
            <div
              className="admin-reveal min-h-0 overflow-auto bg-secondary/70 px-5 py-5 lg:px-7 lg:py-6"
              key={props.page}
            >
              <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="text-3xl font-black leading-tight tracking-[-0.055em]">
                    {meta.title}
                  </h1>
                  <p className="mt-2 text-sm text-muted-foreground">{meta.desc}</p>
                </div>
              </header>
              {props.children}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
