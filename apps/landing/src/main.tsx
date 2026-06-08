import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, CircleHelp, Download, Github, MessageCircle, Moon, Sun } from "lucide-react";
import "./styles.css";

declare const landingReleaseManifestUrl: string;

type Platform = "windows" | "macos" | "linux";

type ReleaseAsset = {
  platform: Platform;
  arch: string;
  file: string;
  size: number;
  sha256: string;
  url: string;
};

type ReleaseManifest = {
  version: string;
  tag: string;
  releasedAt: string;
  assets: ReleaseAsset[];
};

const fallbackDownloadBaseUrl = "https://kegel-reminder-downloads.wu-clan.cc";
const legacyDownloadBaseUrl = "https://pub-7bfc012d55b349fba6968555e34d5894.r2.dev";
const qqUrl = "https://pd.qq.com/s/ckdyhy4vy?b=5";
const contactUrl = qqUrl;

type ReleaseManifestState = {
  manifest: ReleaseManifest | null;
  loading: boolean;
  error: string;
};

const platformNames: Record<Platform, string> = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
};

const partnerItems = [
  "研发团队",
  "设计团队",
  "产品团队",
  "运营团队",
  "内容创作",
  "财务行政",
  "客服支持",
  "远程办公",
  "个人效率",
  "Windows",
  "macOS",
  "Linux",
];

type FeatureKey = "appearance" | "schedule" | "whitelist";

type FeatureTab = {
  key: FeatureKey;
  title: string;
  text: string;
  image: string;
  caption: string;
};

const featureTabs: FeatureTab[] = [
  {
    key: "schedule",
    title: "提醒间隔与工作时段",
    text: "设置提醒间隔、倒计时、工作时段和生效星期，让提醒只在合适的时间出现",
    image: "/desktop-reminder-real.png",
    caption: "真实应用截图：提醒间隔、倒计时、工作时段和生效星期",
  },
  {
    key: "appearance",
    title: "提示文字与提醒外观",
    text: "配置提示文字、文字颜色、背景类型和倒计时预览，触发前就能确认实际效果",
    image: "/desktop-appearance-real.png",
    caption: "真实应用截图：提示文字、背景类型、颜色值和提醒预览",
  },
  {
    key: "whitelist",
    title: "白名单降低打扰",
    text: "将会议、演示、剪辑等应用加入白名单，命中当前应用时自动跳过本次提醒",
    image: "/desktop-whitelist-real.png",
    caption: "真实应用截图：白名单按进程名称逐行配置",
  },
];

const productivityItems = ["提醒文案可配置", "工作时段可设定", "白名单降低打扰", "托盘后台运行"];

const stats = [
  ["自定义", "提醒文案"],
  ["3 个", "桌面系统"],
  ["7 天", "完整试用"],
];

const integrations = [
  ["研发工作", "长时间编码、调试和阅读代码时，用全屏倒计时提醒中断久坐"],
  ["设计创作", "面对画布、稿件和细节调整时，定时离开屏幕片刻"],
  ["产品运营", "会议、文档和数据分析之间，通过白名单减少误打扰"],
  ["内容生产", "剪辑、写作、排版和审核时，让桌面提醒适时暂停"],
  ["远程办公", "缺少自然打断的工作环境里，用桌面提醒打断连续久坐"],
  ["跨平台桌面", "支持 Windows、macOS、Linux，覆盖常见办公电脑"],
];

const pricingPlans = [
  [
    "7 天试用",
    "先完整体验所有功能，不需要注册账号",
    "¥0",
    ["7 天完整试用", "无需账号即可体验", "到期后激活继续使用"],
  ],
  [
    "个人年度授权",
    "适合一台常用电脑使用，激活后即可持续使用",
    "¥9.9 / 年",
    ["单设备授权 1 年", "激活后完全离线可用", "授权期内持续使用"],
  ],
  [
    "长期授权",
    "适合同一台常用电脑长期使用，一次购买长期有效",
    "¥19.9",
    ["单设备长期授权", "激活后完全离线可用", "一次购买长期有效"],
  ],
];

const faqs = [
  [
    "为什么叫凯格尔提醒",
    "“凯格尔提醒”是一个更有辨识度的产品名，背后想解决的是长期伏案久坐。实际提醒文字完全由你决定，也可以用于起身活动、补水、拉伸、眺望远处或活动肩颈",
  ],
  [
    "会议或演示时会不会被打断",
    "可以通过白名单降低打扰。把会议、演示、剪辑等应用加入白名单后，命中当前应用时会自动跳过本次提醒",
  ],
  [
    "为什么使用全屏倒计时提醒",
    "普通通知很容易被忽略。全屏倒计时会明确打断连续久坐，倒计时结束后自动退场，不需要额外操作",
  ],
  [
    "试用结束后如何继续使用",
    "7 天试用结束后，需要激活授权才能继续使用。激活完成后，应用内会显示授权状态和有效期限",
  ],
  [
    "更换电脑后怎么办",
    "授权会与当前设备关联。重新安装同一台电脑通常不影响使用；更换电脑需要为新设备购买或获取新的授权",
  ],
  [
    "日常使用需要联网吗",
    "不需要。激活完成后，授权校验和日常提醒都在本机完成。联网主要用于下载新版本和获取支持",
  ],
];

const testimonials = [
  ["研发团队", "长时间编码和排查问题时，用桌面提醒打断连续久坐"],
  ["设计团队", "面对画布和稿件细节时，提醒自己定时离开屏幕片刻"],
  ["产品团队", "会议、文档和评审切换频繁，白名单可以减少关键时刻误打扰"],
  ["运营支持", "处理表格、后台和用户问题时，让桌面主动提醒自己暂停片刻"],
  ["远程办公", "没有自然打断的工作环境里，用可预期的提醒中断久坐"],
  ["个人用户", "提醒内容不受产品名限制，本质是给电脑前的人一个清晰、不可忽略的久坐提醒"],
];

function detectPlatform(): Platform {
  const userAgent = navigator.userAgent.toLowerCase();
  if (userAgent.includes("mac")) return "macos";
  if (userAgent.includes("linux")) return "linux";
  return "windows";
}

function formatSize(size: number) {
  if (!size) return "安装包";
  const units = ["B", "KB", "MB", "GB"];
  let value = size;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

function assetLabel(asset: ReleaseAsset) {
  if (asset.platform === "windows") return "Windows 安装程序";
  if (asset.platform === "macos" && asset.arch === "arm64") return "macOS Apple Silicon";
  if (asset.platform === "macos") return "macOS Intel";
  if (asset.file.endsWith(".deb")) return "Linux deb";
  if (asset.file.endsWith(".rpm")) return "Linux rpm";
  return "Linux AppImage";
}

function normalizeReleaseManifest(manifest: ReleaseManifest): ReleaseManifest {
  return {
    ...manifest,
    assets: manifest.assets.map((asset) => ({
      ...asset,
      url: asset.url.replace(legacyDownloadBaseUrl, fallbackDownloadBaseUrl),
    })),
  };
}

function manifestRequestUrl() {
  const url = new URL(landingReleaseManifestUrl, window.location.origin);
  url.searchParams.set("_", String(Date.now()));
  return url.toString();
}

function isReleaseManifest(value: unknown): value is ReleaseManifest {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<ReleaseManifest>;
  return (
    typeof item.version === "string" &&
    typeof item.tag === "string" &&
    typeof item.releasedAt === "string" &&
    Array.isArray(item.assets)
  );
}

function useReleaseManifest(): ReleaseManifestState {
  const [state, setState] = useState<ReleaseManifestState>({
    manifest: null,
    loading: true,
    error: "",
  });

  useEffect(() => {
    const controller = new AbortController();
    fetch(manifestRequestUrl(), {
      cache: "no-store",
      headers: { "cache-control": "no-cache" },
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error(`manifest ${response.status}`);
        return response.json() as Promise<unknown>;
      })
      .then((value) => {
        if (!isReleaseManifest(value)) throw new Error("invalid manifest");
        setState({
          manifest: normalizeReleaseManifest(value),
          loading: false,
          error: "",
        });
        return undefined;
      })
      .catch((error) => {
        if (controller.signal.aborted) return undefined;
        setState({
          manifest: null,
          loading: false,
          error: error instanceof Error ? error.message : String(error),
        });
        return undefined;
      });
    return () => controller.abort();
  }, []);

  return state;
}

function App() {
  const release = useReleaseManifest();
  const { mode, effectiveTheme, setMode } = useLandingTheme();
  const currentPlatform = useMemo(detectPlatform, []);
  const primaryAsset =
    release.manifest?.assets.find((asset) => asset.platform === currentPlatform) ||
    release.manifest?.assets[0];

  return (
    <main>
      <Header
        mode={mode}
        effectiveTheme={effectiveTheme}
        onThemeToggle={() => setMode(effectiveTheme === "dark" ? "light" : "dark")}
      />
      <Hero primaryAsset={primaryAsset} release={release} />
      <Partners />
      <FeatureOne />
      <FeatureTwo />
      <ReadyCta />
      <Stats />
      <Integrations />
      <IntegrationsCta />
      <Pricing currentPlatform={currentPlatform} release={release} />
      <Faq />
      <Testimonials />
      <SupportCta />
      <Footer />
    </main>
  );
}

type LandingTheme = "light" | "dark";
type LandingThemeMode = "system" | LandingTheme;

function systemTheme(): LandingTheme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function useLandingTheme() {
  const [mode, setModeState] = useState<LandingThemeMode>(() => {
    const saved = window.localStorage.getItem("landing-theme");
    if (saved === "light" || saved === "dark" || saved === "system") return saved;
    return "system";
  });
  const [effectiveTheme, setEffectiveTheme] = useState<LandingTheme>(() =>
    mode === "system" ? systemTheme() : mode,
  );

  const setMode = (next: LandingThemeMode) => {
    setModeState(next);
    window.localStorage.setItem("landing-theme", next);
  };

  useEffect(() => {
    if (mode !== "system") {
      setEffectiveTheme(mode);
      document.documentElement.dataset.theme = mode;
      return undefined;
    }

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => {
      const next = media.matches ? "dark" : "light";
      setEffectiveTheme(next);
      document.documentElement.dataset.theme = next;
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [mode]);

  return { mode, effectiveTheme, setMode };
}

function externalLinkAttrs(url: string) {
  const external = url.startsWith("http");
  return {
    href: url,
    rel: external ? "noreferrer" : undefined,
    target: external ? "_blank" : undefined,
  };
}

function QqLink({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <a className={className} {...externalLinkAttrs(qqUrl)}>
      {children}
    </a>
  );
}

function Header({
  mode,
  effectiveTheme,
  onThemeToggle,
}: {
  mode: LandingThemeMode;
  effectiveTheme: LandingTheme;
  onThemeToggle: () => void;
}) {
  return (
    <header className="site-header">
      <nav className="nav-shell" aria-label="Main navigation">
        <div className="brand" aria-label="提肛了吗">
          <img src="/logo.svg" alt="" />
          <span>提肛了吗</span>
        </div>
        <div className="nav-center">
          <a href="#features">功能</a>
          <a href="#pricing">价格</a>
          <a href="#download">下载</a>
          <a href="#faq">问题</a>
        </div>
        <div className="nav-actions">
          <button
            className="theme-toggle"
            type="button"
            aria-label={effectiveTheme === "dark" ? "切换到亮色模式" : "切换到暗色模式"}
            title={mode === "system" ? "当前跟随系统" : "当前为手动选择"}
            onClick={onThemeToggle}
          >
            {effectiveTheme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            <span>
              {mode === "system" ? "跟随系统" : effectiveTheme === "dark" ? "亮色" : "暗色"}
            </span>
          </button>
          <a className="signup" {...externalLinkAttrs(qqUrl)}>
            联系购买
          </a>
        </div>
      </nav>
    </header>
  );
}

function Hero({
  release,
  primaryAsset,
}: {
  release: ReleaseManifestState;
  primaryAsset?: ReleaseAsset;
}) {
  return (
    <section id="top" className="hero-section">
      <div className="announcement">面向电脑工作者的凯格尔提醒</div>
      <h1>让每一次久坐都有结束点</h1>
      <p>
        提肛了吗是一款面向长期电脑工作者的凯格尔提醒工具。它用明确的全屏倒计时提醒中断久坐；提醒文字完全可配置，起身活动、补水、拉伸、活动肩颈，都可以按你的需要准时出现
      </p>
      <div className="hero-actions">
        {primaryAsset ? (
          <a className="primary-link" href={primaryAsset.url}>
            <Download size={16} /> 下载 {assetLabel(primaryAsset)}
          </a>
        ) : (
          <a className="primary-link disabled" {...externalLinkAttrs(contactUrl)}>
            <Download size={16} /> 获取下载支持
          </a>
        )}
      </div>
      <div className="hero-meta">
        <span>
          {release.manifest ? `当前版本 ${release.manifest.version}` : "正在读取最新版本"}
        </span>
        {release.error ? <span>下载清单暂时无法读取</span> : null}
      </div>
      <figure className="hero-shot">
        <img src="/desktop-overlay-real.png" alt="提肛了吗触发提醒后的真实全屏提醒截图" />
      </figure>
    </section>
  );
}

function FeatureVisual({ tab }: { tab: FeatureTab }) {
  return (
    <figure className="feature-visual">
      <img src={tab.image} alt={`提肛了吗真实应用截图：${tab.title}`} />
      <figcaption>{tab.caption}</figcaption>
    </figure>
  );
}

function SectionHeading({ kicker, title, text }: { kicker: string; title: string; text: string }) {
  return (
    <div className="section-heading">
      <span>{kicker}</span>
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}

function Partners() {
  return (
    <section className="partners-section">
      <h2>为长期面对电脑的工作者设计</h2>
      <div className="partner-grid">
        {partnerItems.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </div>
    </section>
  );
}

function FeatureOne() {
  const [activeFeature, setActiveFeature] = useState(0);
  const current = featureTabs[activeFeature];

  return (
    <section id="features" className="section-block feature-one">
      <SectionHeading
        kicker="功能"
        text="它不是复杂的管理系统，只负责一件事：在连续伏案太久时，用明确的桌面提醒帮你及时停顿"
        title="提醒内容自己定，场景不受限"
      />
      <div className="feature-panel">
        <div className="feature-tabs">
          <span>功能</span>
          <h3>凯格尔久坐提醒功能</h3>
          {featureTabs.map((item, index) => (
            <button
              className={index === activeFeature ? "active" : ""}
              key={item.title}
              type="button"
              onClick={() => setActiveFeature(index)}
            >
              <strong>{item.title}</strong>
              <p>{item.text}</p>
            </button>
          ))}
        </div>
        <FeatureVisual tab={current} />
      </div>
    </section>
  );
}

function FeatureTwo() {
  return (
    <section className="section-block feature-two">
      <div className="feature-two-heading">
        <SectionHeading
          kicker="功能"
          text="真实触发时进入全屏倒计时：提示文字居中，倒计时位于下方，倒计时结束后自动退场"
          title="真实的全屏提醒效果"
        />
      </div>
      <div className="productivity-card">
        <img
          className="overlay-real-shot"
          src="/desktop-overlay-real.png"
          alt="提肛了吗触发提醒真实截图"
        />
        <div className="productivity-list">
          {productivityItems.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

function ReadyCta() {
  return (
    <section className="ready-section">
      <h2>给今天的久坐按下暂停键</h2>
      <p>下载桌面应用，配置提醒文字、工作时段和白名单，开始 7 天完整试用</p>
      <div>
        <a className="primary-link" href="#download">
          开始试用
        </a>
        <QqLink className="secondary-link">联系购买</QqLink>
      </div>
    </section>
  );
}

function Stats() {
  return (
    <section className="section-block stats-section">
      <SectionHeading
        kicker="产品边界"
        text="用尽量轻的产品形态，解决一个每天都会出现的问题：连续面对电脑时，久坐需要被及时打断"
        title="轻量产品，边界清晰"
      />
      <div className="stats-grid">
        {stats.map(([value, label]) => (
          <article key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </article>
        ))}
      </div>
    </section>
  );
}

function Integrations() {
  return (
    <section className="section-block integrations-section">
      <SectionHeading
        kicker="使用场景"
        text="覆盖真实桌面工作场景，让提醒在合适的时间出现，也能在不合适的场景保持安静"
        title="覆盖真实桌面工作场景"
      />
      <div className="integration-grid">
        {integrations.map(([title, text]) => (
          <article key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
            <a href="#features">查看功能</a>
          </article>
        ))}
      </div>
    </section>
  );
}

function IntegrationsCta() {
  return (
    <section className="integration-cta">
      <img className="large-mark" src="/logo.svg" alt="" />
      <h2>让凯格尔提醒成为桌面日常的一部分</h2>
      <p>你负责定义提醒内容，它负责准时出现，并在倒计时结束后自动退场</p>
      <div>
        <a className="primary-link" href="#download">
          开始试用
        </a>
        <a className="secondary-link" {...externalLinkAttrs(contactUrl)}>
          QQ 支持
        </a>
      </div>
    </section>
  );
}

function Pricing({
  release,
  currentPlatform,
}: {
  release: ReleaseManifestState;
  currentPlatform: Platform;
}) {
  const platforms: Platform[] = ["windows", "macos", "linux"];

  return (
    <section id="pricing" className="section-block pricing-section">
      <SectionHeading
        kicker="价格"
        text="先完整体验，再决定是否长期使用。授权价格保持克制，适合个人电脑长期使用"
        title="价格与下载"
      />
      <div className="pricing-grid">
        {pricingPlans.map(([name, label, price, features], index) => (
          <article
            className={index === 1 ? "popular" : index === 2 ? "discounted" : ""}
            key={name as string}
          >
            {index === 1 ? <em>推荐</em> : null}
            {index === 2 ? <em>早期优惠</em> : null}
            <h3>{name}</h3>
            {index === 2 ? (
              <div className="discount-price">
                <strong>{price}</strong>
                <span>原价 ¥29.9</span>
              </div>
            ) : (
              <strong>{price}</strong>
            )}
            <p>{label}</p>
            {index === 0 ? <a href="#download">下载试用</a> : <QqLink>联系购买</QqLink>}
            <ul>
              {(features as string[]).map((feature) => (
                <li key={feature}>
                  <Check size={14} /> {feature}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <div id="download" className="download-panel">
        <div>
          <h3>下载</h3>
          <p>{release.manifest ? `当前版本 ${release.manifest.version}` : "正在读取最新版本"}</p>
        </div>
        {release.manifest ? (
          <div className="download-grid">
            {platforms.map((platform) => {
              const assets = release.manifest.assets.filter((asset) => asset.platform === platform);
              return (
                <section className={platform === currentPlatform ? "preferred" : ""} key={platform}>
                  <header>
                    <h4>{platformNames[platform]}</h4>
                    <p>{platform === currentPlatform ? "推荐下载" : "桌面版本"}</p>
                  </header>
                  {assets.map((asset) => (
                    <a href={asset.url} key={`${asset.file}-${asset.sha256 || asset.url}`}>
                      <span>{assetLabel(asset)}</span>
                      <small>{formatSize(asset.size)}</small>
                      <Download size={15} />
                    </a>
                  ))}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="download-empty">
            <strong>{release.loading ? "正在读取下载清单" : "下载清单暂时无法读取"}</strong>
            <p>请稍后刷新页面，或通过 QQ 联系支持</p>
            <a {...externalLinkAttrs(contactUrl)}>QQ 支持</a>
          </div>
        )}
        <details className="macos-install-help">
          <summary>
            <CircleHelp size={16} /> macOS 提示“已损坏，无法打开”？
          </summary>
          <p>这是未签名应用常见提示。将应用拖入「应用程序」后，打开终端执行：</p>
          <code>xattr -cr &quot;/Applications/Kegel Reminder.app&quot;</code>
        </details>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section id="faq" className="section-block faq-section">
      <SectionHeading kicker="问题" text="" title="常见问题" />
      <div className="faq-list">
        {faqs.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Testimonials() {
  return (
    <section className="section-block testimonials-section">
      <SectionHeading
        kicker="使用理由"
        text="不同角色、同一个问题：工作越专注，越容易忽略久坐时间"
        title="为什么需要凯格尔提醒"
      />
      <div className="testimonial-grid">
        {testimonials.map(([title, text], index) => (
          <article key={title}>
            <div className="avatar">{String.fromCharCode(65 + index)}</div>
            <h3>{title}</h3>
            <span>电脑前的坐班用户</span>
            <p>{text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function SupportCta() {
  return (
    <section className="support-section">
      <span>授权支持</span>
      <h2>授权与激活支持</h2>
      <p>
        试用满意后可购买正式授权继续使用；如需激活协助、设备信息核对或售后支持，可以通过 QQ
        联系授权支持
      </p>
      <div>
        <a className="primary-link" {...externalLinkAttrs(contactUrl)}>
          <MessageCircle size={16} /> QQ 授权支持
        </a>
        <a className="secondary-link" href="#faq">
          查看常见问题
        </a>
      </div>
    </section>
  );
}

function Footer() {
  const columns = [
    [
      "产品",
      [
        ["功能介绍", "#features"],
        ["价格与授权", "#pricing"],
        ["下载应用", "#download"],
      ],
    ],
    [
      "支持",
      [
        ["常见问题", "#faq"],
        ["联系购买", qqUrl],
      ],
    ],
  ];

  return (
    <footer className="site-footer">
      <div className="footer-grid">
        <div className="footer-intro">
          <div className="brand">
            <img src="/logo.svg" alt="" />
            <span>提肛了吗</span>
          </div>
          <p>面向 PC 电脑工作者的凯格尔提醒应用</p>
          <div className="social-row">
            <a {...externalLinkAttrs(contactUrl)} aria-label="QQ 支持">
              <MessageCircle size={14} />
            </a>
            <a href="https://github.com/wu-clan" aria-label="GitHub">
              <Github size={14} />
            </a>
          </div>
        </div>
        {columns.map(([title, links]) => (
          <nav aria-label={title as string} key={title as string}>
            <strong>{title}</strong>
            {(links as string[][]).map(([label, href]) => {
              const external = href.startsWith("https://");
              return (
                <a
                  href={href}
                  key={label}
                  rel={external ? "noreferrer" : undefined}
                  target={external ? "_blank" : undefined}
                >
                  {label}
                </a>
              );
            })}
          </nav>
        ))}
        <a className="footer-qr" {...externalLinkAttrs(contactUrl)} aria-label="加入 QQ 频道">
          <img src="/qq_channel.jpg" alt="提肛了吗 QQ 频道二维码" />
          <span>扫码加入 QQ 频道</span>
        </a>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Kegel Reminder. 保留所有权利</span>
        <p>wu-clan 出品</p>
      </div>
    </footer>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
