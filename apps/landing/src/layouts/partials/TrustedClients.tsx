import ImageFallback from "@/helpers/ImageFallback";
import type { LogoMarqueeType } from "@/types/index";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

interface PageData {
  notFound?: boolean;
  content?: string;
  frontmatter: LogoMarqueeType;
}

const LOGO_GAP_PX = 72;
const MARQUEE_SPEED_PX_PER_SECOND = 90;

const TrustedClients = ({ data }: { data: PageData }) => {
  const section = data.frontmatter;
  const groupRef = useRef<HTMLDivElement>(null);
  const [groupWidth, setGroupWidth] = useState(0);

  useEffect(() => {
    const updateGroupWidth = () => {
      setGroupWidth(groupRef.current?.scrollWidth ?? 0);
    };

    updateGroupWidth();

    window.addEventListener("resize", updateGroupWidth);

    return () => {
      window.removeEventListener("resize", updateGroupWidth);
    };
  }, [section.items]);

  if (!section.items.length) {
    return null;
  }

  const loopDistance = groupWidth + LOGO_GAP_PX;
  const loopDuration = loopDistance ? loopDistance / MARQUEE_SPEED_PX_PER_SECOND : 12;

  const renderLogoList = (listKey: string, hidden = false) => (
    <div ref={hidden ? undefined : groupRef} className="flex shrink-0 gap-5" aria-hidden={hidden}>
      {section.items.map((item) => {
        const content = (
          <>
            <span className="flex size-13 shrink-0 items-center justify-center rounded-2xl border border-border/6 bg-gradient-dark">
              <ImageFallback
                src={item.logo}
                alt={item.name}
                className="size-7 object-contain"
                width="28"
                height="28"
              />
            </span>
            <span className="min-w-0">
              {item.badge && (
                <span className="mb-1 block text-xs uppercase tracking-[0.24em] text-primary">
                  {item.badge}
                </span>
              )}
              <span className="block text-base font-medium text-text">{item.name}</span>
              {item.description && (
                <span className="mt-1 block text-sm leading-relaxed text-gray">
                  {item.description}
                </span>
              )}
            </span>
          </>
        );

        return (
          <div key={`${listKey}-${item.name}`} className="w-76 shrink-0">
            {item.link ? (
              <a
                href={item.link}
                tabIndex={hidden ? -1 : undefined}
                className="flex h-full items-center gap-4 rounded-3xl border border-border/6 bg-card/70 p-4 transition hover:border-primary/50"
              >
                {content}
              </a>
            ) : (
              <div className="flex h-full items-center gap-4 rounded-3xl border border-border/6 bg-card/70 p-4">
                {content}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <section>
      <div className="main-container">
        <div className="container">
          <div className="py-20">
            <h2 className="text-h6 text-center mb-10 text-text-light font-medium">
              {data.frontmatter.title}
            </h2>
            <div className="relative z-10 flex items-center overflow-hidden">
              <motion.div
                className="flex w-max gap-5"
                animate={loopDistance ? { x: [0, -loopDistance] } : undefined}
                transition={{
                  x: {
                    repeat: Infinity,
                    repeatType: "loop",
                    duration: loopDuration,
                    ease: "linear",
                  },
                }}
                style={{ willChange: "transform" }}
              >
                {renderLogoList("primary")}
                {renderLogoList("duplicate", true)}
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default TrustedClients;
