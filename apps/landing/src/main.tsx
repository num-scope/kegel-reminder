import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, Download, ExternalLink, Mail, Moon, Star } from "lucide-react";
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

const fallbackManifest: ReleaseManifest = {
  version: "0.0.1",
  tag: "v0.0.1",
  releasedAt: "",
  assets: [
    {
      platform: "windows",
      arch: "x64",
      file: "kegel-reminder-0.0.1-windows-x64.exe",
      size: 0,
      sha256: "",
      url: `${fallbackDownloadBaseUrl}/releases/v0.0.1/kegel-reminder-0.0.1-windows-x64.exe`,
    },
    {
      platform: "macos",
      arch: "arm64",
      file: "kegel-reminder-0.0.1-macos-arm64.dmg",
      size: 0,
      sha256: "",
      url: `${fallbackDownloadBaseUrl}/releases/v0.0.1/kegel-reminder-0.0.1-macos-arm64.dmg`,
    },
    {
      platform: "macos",
      arch: "x64",
      file: "kegel-reminder-0.0.1-macos-x64.dmg",
      size: 0,
      sha256: "",
      url: `${fallbackDownloadBaseUrl}/releases/v0.0.1/kegel-reminder-0.0.1-macos-x64.dmg`,
    },
    {
      platform: "linux",
      arch: "x64",
      file: "kegel-reminder-0.0.1-linux-x64.AppImage",
      size: 0,
      sha256: "",
      url: `${fallbackDownloadBaseUrl}/releases/v0.0.1/kegel-reminder-0.0.1-linux-x64.AppImage`,
    },
  ],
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

const featureTabs = [
  ["可配置提醒内容", "将提示文字设置为起身活动、补水、拉伸、活动肩颈，或任何适合你的健康习惯"],
  ["工作时段与间隔", "按你的工作节奏设置提醒频率、开始时间和结束时间，避免提醒失控"],
  ["场景白名单", "会议、演示、游戏或其他专注场景可自动跳过，保持低打扰体验"],
  ["视觉与状态", "浅色、暗色、跟随系统和倒计时预览，让提醒触发前后都清楚可控"],
];

const productivityItems = ["提醒内容可配置", "工作时段可设定", "白名单降低打扰", "托盘后台运行"];

const stats = [
  ["不限", "提示文案"],
  ["3 个", "桌面系统"],
  ["7 天", "完整试用"],
];

const integrations = [
  ["研发工作", "长时间编码、调试和阅读代码时，用固定提醒中断久坐"],
  ["设计创作", "面对画布、稿件和细节调整时，定时给身体一次短暂停顿"],
  ["产品运营", "会议、文档和数据分析之间，通过白名单控制提醒边界"],
  ["内容生产", "剪辑、写作、排版和审核时，不再完全依赖主观记忆"],
  ["远程办公", "缺少自然打断的工作环境里，用桌面提醒建立活动节奏"],
  ["跨平台桌面", "Windows、macOS、Linux 都可使用，适合不同办公设备"],
];

const pricingPlans = [
  ["试用", "免费开始", "7 天", ["完整功能开放", "提醒内容可配置", "无需账号即可开始"]],
  ["授权", "购买后激活", "手动发放", ["绑定当前设备", "显示授权期限", "激活后可离线使用"]],
  ["长期", "持续使用", "可选", ["适合长期桌面办公", "后续版本延续", "授权信息便于核对"]],
];

const faqs = [
  [
    "只能提醒凯格尔吗",
    "不是。提肛了吗是一个有记忆点的产品名，实际提醒内容完全可配置，可以用于起身活动、补水、拉伸、活动肩颈或任何你希望固定执行的习惯",
  ],
  [
    "适合哪些人使用",
    "适合长期面对电脑的专业人群，包括研发、设计、产品、运营、内容创作、财务行政、客服支持和远程办公用户",
  ],
  ["支持移动端吗", "不支持。当前产品专注 Windows、macOS 和 Linux 桌面系统"],
  ["退出应用后还会提醒吗", "不会。当前版本退出应用后，提醒计时也会停止"],
  ["需要一直联网吗", "不需要。激活完成后，日常提醒可以离线运行"],
];

const testimonials = [
  ["研发团队", "长时间编码和排查问题时，用固定提醒把短暂活动纳入工作节奏"],
  ["设计团队", "面对画布和稿件细节时，提醒自己定时离开屏幕，降低连续久坐负担"],
  ["产品团队", "会议、文档和评审切换频繁，白名单可以避免关键时刻被打断"],
  ["运营支持", "处理表格、后台和用户问题时，让桌面主动提醒自己恢复身体节奏"],
  ["远程办公", "没有自然打断的工作环境里，用可预期的提醒建立边界"],
  ["个人用户", "提醒内容不受产品名限制，本质是为电脑前的人提供稳定活动提醒"],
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

function useReleaseManifest() {
  const [manifest, setManifest] = useState<ReleaseManifest>(() =>
    normalizeReleaseManifest(fallbackManifest),
  );
  const [synced, setSynced] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(landingReleaseManifestUrl, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error(`manifest ${response.status}`);
        return response.json() as Promise<ReleaseManifest>;
      })
      .then((value) => {
        if (!active) return undefined;
        setManifest(normalizeReleaseManifest(value));
        setSynced(true);
        return undefined;
      })
      .catch(() => {
        if (!active) return undefined;
        setSynced(false);
        return undefined;
      });
    return () => {
      active = false;
    };
  }, []);

  return { manifest, synced };
}

function App() {
  const { manifest, synced } = useReleaseManifest();
  const currentPlatform = useMemo(detectPlatform, []);
  const primaryAsset =
    manifest.assets.find((asset) => asset.platform === currentPlatform) || manifest.assets[0];

  return (
    <main>
      <Header />
      <Hero manifest={manifest} primaryAsset={primaryAsset} synced={synced} />
      <Partners />
      <FeatureOne />
      <FeatureTwo />
      <ReadyCta />
      <Stats />
      <Integrations />
      <IntegrationsCta />
      <Pricing manifest={manifest} currentPlatform={currentPlatform} />
      <Faq />
      <Testimonials />
      <Newsletter />
      <Footer manifest={manifest} />
    </main>
  );
}

function Header() {
  return (
    <header className="site-header">
      <nav className="nav-shell" aria-label="Main navigation">
        <a className="brand" href="#top" aria-label="提肛了吗首页">
          <span className="brand-mark">K</span>
          <span>提肛了吗</span>
        </a>
        <div className="nav-center">
          <a href="#features">功能</a>
          <a href="#pricing">授权</a>
          <a href="#faq">问题</a>
          <button type="button">更多</button>
        </div>
        <div className="nav-actions">
          <button aria-label="Toggle theme" type="button">
            <Moon size={14} />
          </button>
          <a href="#license">授权</a>
          <a className="signup" href="#download">
            下载
          </a>
        </div>
      </nav>
    </header>
  );
}

function Hero({
  manifest,
  primaryAsset,
  synced,
}: {
  manifest: ReleaseManifest;
  primaryAsset?: ReleaseAsset;
  synced: boolean;
}) {
  return (
    <section id="top" className="hero-section">
      <a className="announcement" href="#download">
        面向电脑工作者的健康节奏提醒
      </a>
      <h1>让久坐不再成为默认状态</h1>
      <p>
        提肛了吗是一款面向长期电脑工作者的桌面提醒工具。产品名足够直接，提醒内容足够自由：起身活动、补水、拉伸、活动肩颈，都可以按你的工作节奏准时出现
      </p>
      <div className="hero-actions">
        {primaryAsset ? (
          <a className="primary-link" href={primaryAsset.url}>
            <Download size={16} /> 下载 {assetLabel(primaryAsset)}
          </a>
        ) : null}
        <a className="secondary-link" href="#pricing">
          查看授权
        </a>
      </div>
      <div className="hero-meta">
        <span>{manifest.tag}</span>
        <span>{synced ? "Release synced" : "Fallback manifest"}</span>
        <span>7-day trial</span>
      </div>
      <figure className="hero-shot">
        <img src="/desktop-settings.png" alt="提肛了吗桌面应用真实暗色界面截图" />
      </figure>
    </section>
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
      <h2>为长期面对屏幕的专业人群设计</h2>
      <div className="partner-grid">
        {partnerItems.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </div>
    </section>
  );
}

function FeatureOne() {
  return (
    <section id="features" className="section-block feature-one">
      <SectionHeading
        kicker="FEATURES"
        text="不绑定单一训练，也不制造复杂流程。你只需要配置提醒内容、时间节奏和跳过场景"
        title="提醒内容可配置，适用场景不设限"
      />
      <div className="feature-panel">
        <div className="feature-tabs">
          <span>FEATURES</span>
          <h3>Desktop wellness reminder</h3>
          {featureTabs.map(([title, text], index) => (
            <article className={index === 0 ? "active" : ""} key={title}>
              <strong>{title}</strong>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <div className="feature-visual">
          <img src="/desktop-settings-light.png" alt="提肛了吗浅色模式设置界面" />
        </div>
      </div>
    </section>
  );
}

function FeatureTwo() {
  return (
    <section className="section-block feature-two">
      <div className="feature-two-heading">
        <SectionHeading
          kicker="FEATURES"
          text="成熟的提醒工具不应该抢夺注意力。它需要准时、明确，也要懂得在不合适的场景保持安静"
          title="为长时间桌面工作设计"
        />
      </div>
      <div className="productivity-card">
        <div className="mini-reminder">
          <strong>现在开始一组</strong>
          <span>00:45</span>
        </div>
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
      <h2>把短暂活动加入今天的工作节奏</h2>
      <p>下载桌面应用，设置你的提醒文字、工作时段和白名单，开始 7 天完整试用</p>
      <div>
        <a className="primary-link" href="#download">
          开始试用
        </a>
        <a className="secondary-link" href="#pricing">
          查看授权
        </a>
      </div>
    </section>
  );
}

function Stats() {
  return (
    <section className="section-block stats-section">
      <SectionHeading
        kicker="STATS"
        text="用尽量轻的产品形态，解决一个每天都会出现的问题：长时间面对电脑后，身体需要被提醒"
        title="轻量产品，清晰边界"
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
        kicker="INTEGRATIONS"
        text="覆盖真实的桌面工作场景，让提醒融入工作流，而不是成为新的干扰源"
        title="覆盖真实的桌面工作场景"
      />
      <div className="integration-grid">
        {integrations.map(([title, text]) => (
          <article key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
            <a href="#features">了解更多</a>
          </article>
        ))}
      </div>
    </section>
  );
}

function IntegrationsCta() {
  return (
    <section className="integration-cta">
      <span className="large-mark">K</span>
      <h2>让健康节奏成为桌面日常的一部分</h2>
      <p>你负责定义提醒内容，它负责在合适的时间出现，并在完成后安静退场</p>
      <div>
        <a className="primary-link" href="#download">
          开始试用
        </a>
        <a className="secondary-link" href="#pricing">
          查看授权
        </a>
      </div>
    </section>
  );
}

function Pricing({
  manifest,
  currentPlatform,
}: {
  manifest: ReleaseManifest;
  currentPlatform: Platform;
}) {
  const platforms: Platform[] = ["windows", "macos", "linux"];

  return (
    <section id="pricing" className="section-block pricing-section">
      <SectionHeading
        kicker="PRICING"
        text="先完整体验，再决定是否长期使用。授权信息在应用内清楚展示"
        title="授权与下载"
      />
      <div className="billing-toggle">
        <button className="active" type="button">
          试用
        </button>
        <button type="button">授权</button>
      </div>
      <div className="pricing-grid">
        {pricingPlans.map(([name, label, price, features], index) => (
          <article className={index === 1 ? "popular" : ""} key={name as string}>
            {index === 1 ? <em>推荐</em> : null}
            <h3>{name}</h3>
            <strong>{price}</strong>
            <p>{label}</p>
            <a href={index === 0 ? "#download" : "#license"}>
              {index === 0 ? "免费试用" : "开始试用"}
            </a>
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
          <p>当前版本 {manifest.version}</p>
        </div>
        <div className="download-grid">
          {platforms.map((platform) => {
            const assets = manifest.assets.filter((asset) => asset.platform === platform);
            return (
              <section className={platform === currentPlatform ? "preferred" : ""} key={platform}>
                <header>
                  <h4>{platformNames[platform]}</h4>
                  <p>{platform === currentPlatform ? "Recommended" : "Desktop build"}</p>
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
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section id="faq" className="section-block faq-section">
      <SectionHeading kicker="FAQS" text="" title="常见问题" />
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
        kicker="TESTIMONIALS"
        text="不同角色、同一个问题：工作越专注，越容易忽略身体反馈"
        title="为什么需要一个桌面活动提醒"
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

function Newsletter() {
  return (
    <section className="newsletter-section">
      <span>NEWSLETTER</span>
      <h2>关注新版本发布</h2>
      <p>订阅版本更新、授权说明和后续产品计划</p>
      <form>
        <label className="sr-only" htmlFor="newsletter-email">
          Email
        </label>
        <input id="newsletter-email" placeholder="you@example.com" type="email" />
        <button type="button">
          <Mail size={16} />
        </button>
      </form>
    </section>
  );
}

function Footer({ manifest }: { manifest: ReleaseManifest }) {
  const columns = [
    ["PRODUCT", ["功能", "授权", "问题"]],
    ["RESOURCES", ["下载", "更新记录", "路线图"]],
    ["COMPANY", ["关于", "联系", "候补"]],
    ["LEGAL", ["Cookie 政策", "隐私政策", "服务条款"]],
  ];

  return (
    <footer className="site-footer">
      <div className="footer-grid">
        <div className="footer-intro">
          <a className="brand" href="#top">
            <span className="brand-mark">K</span>
            <span>提肛了吗</span>
          </a>
          <p>面向 PC 电脑工作者的健康节奏提醒应用</p>
          <div className="social-row">
            <a href={landingReleaseManifestUrl} aria-label="Release manifest">
              <ExternalLink size={14} />
            </a>
            <a href="mailto:support@example.com" aria-label="Email">
              <Mail size={14} />
            </a>
            <a href="#top" aria-label="Star">
              <Star size={14} />
            </a>
          </div>
        </div>
        {columns.map(([title, links]) => (
          <nav aria-label={title as string} key={title as string}>
            <strong>{title}</strong>
            {(links as string[]).map((link) => (
              <a href={link === "下载" ? "#download" : "#top"} key={link}>
                {link}
              </a>
            ))}
          </nav>
        ))}
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Kegel Reminder. All Rights Reserved</span>
        <a href={landingReleaseManifestUrl}>下载清单</a>
        <span>Version {manifest.version}</span>
      </div>
    </footer>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
