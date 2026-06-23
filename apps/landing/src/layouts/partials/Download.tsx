import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { fadeInUpVariants, staggerContainerVariants, staggerItemVariants } from "@/lib/animations";
import {
  assetLabel,
  contactUrl,
  detectPlatform,
  externalLinkAttrs,
  formatSize,
  isReleaseManifest,
  manifestRequestUrl,
  normalizeReleaseManifest,
  platformNames,
  type Platform,
  type ReleaseManifest,
} from "@/lib/kegel";

type ReleaseManifestState = {
  manifest: ReleaseManifest | null;
  loading: boolean;
  error: string;
};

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
        setState({ manifest: normalizeReleaseManifest(value), loading: false, error: "" });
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

export default function Download() {
  const release = useReleaseManifest();
  const [currentPlatform, setCurrentPlatform] = useState<Platform>("windows");
  const platforms = useMemo<Platform[]>(() => ["windows", "macos", "linux"], []);

  useEffect(() => {
    setCurrentPlatform(detectPlatform());
  }, []);

  return (
    <section id="download">
      <div className="main-container">
        <div className="container">
          <div className="container-padding-y container-padding-x">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: "0px", amount: 0.05 }}
              variants={fadeInUpVariants}
              className="mb-14 text-center"
            >
              <div className="mb-2 inline-block rounded-full bg-gradient-primary p-px">
                <div className="rounded-full bg-gradient-black-grid px-4 py-1.5">
                  <span className="gradient-text-primary">Download</span>
                </div>
              </div>
              <h2 className="mx-auto text-h2 font-medium lg:w-2/5">下载桌面应用</h2>
            </motion.div>

            {release.manifest ? (
              <motion.div
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, margin: "0px", amount: 0.05 }}
                variants={staggerContainerVariants}
                className="grid gap-4 md:grid-cols-3"
              >
                {platforms.map((platform) => {
                  const assets =
                    release.manifest?.assets.filter((asset) => asset.platform === platform) ?? [];
                  return (
                    <motion.div key={platform} variants={staggerItemVariants}>
                      <div
                        className={`h-full rounded-3xl border bg-card/70 p-2.5 ${
                          platform === currentPlatform ? "border-primary/50" : "border-border/6"
                        }`}
                      >
                        <div className="h-full rounded-3xl border border-border/6 bg-card p-7.5">
                          <div className="mb-5 flex items-center justify-between gap-4">
                            <div>
                              <h3 className="text-h5 font-medium">{platformNames[platform]}</h3>
                              <p className="mt-1 text-gray">
                                {platform === currentPlatform ? "推荐下载" : "桌面版本"}
                              </p>
                            </div>
                            <span className="rounded-full border border-border/10 bg-gradient-dark px-3 py-1 text-sm text-text-light">
                              {release.manifest?.version}
                            </span>
                          </div>
                          <div className="flex flex-col gap-3">
                            {assets.map((asset) => (
                              <a
                                className="rounded-2xl border border-border/6 bg-gradient-dark px-4 py-3 transition hover:border-primary/50"
                                href={asset.url}
                                key={`${asset.file}-${asset.sha256 || asset.url}`}
                              >
                                <span className="block font-medium text-text">
                                  {assetLabel(asset)}
                                </span>
                                <span className="mt-1 block text-sm text-gray">
                                  {formatSize(asset.size)}
                                </span>
                              </a>
                            ))}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </motion.div>
            ) : (
              <motion.div
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, margin: "0px", amount: 0.05 }}
                variants={fadeInUpVariants}
                className="mx-auto max-w-2xl rounded-3xl border border-border/6 bg-card p-8 text-center"
              >
                <h3 className="text-h5 font-medium">
                  {release.loading ? "正在读取下载清单" : "下载清单暂时无法读取"}
                </h3>
                <p className="mt-3 text-gray">请稍后刷新页面，或通过 QQ 联系支持获取下载方式。</p>
                <a className="btn btn-primary mt-6" {...externalLinkAttrs(contactUrl)}>
                  QQ 支持
                </a>
              </motion.div>
            )}

            <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-border/6 bg-card/60 p-5 text-gray">
              <details>
                <summary className="cursor-pointer font-medium text-text">
                  macOS 提示“已损坏，无法打开”？
                </summary>
                <p className="mt-3">
                  这是未签名应用常见提示。将应用拖入「应用程序」后，打开终端执行：
                </p>
                <code className="mt-3 inline-block max-w-full overflow-x-auto rounded-lg bg-body px-3 py-2 text-text">
                  xattr -cr &quot;/Applications/Kegel Reminder.app&quot;
                </code>
              </details>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
