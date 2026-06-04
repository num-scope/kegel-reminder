import * as React from "react";
import { ResponsiveContainer } from "recharts";
import { cn } from "../../lib/cn";

export type ChartConfig = Record<
  string,
  {
    label: string;
    color: string;
  }
>;

export function ChartContainer(props: {
  config: ChartConfig;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn("h-[260px] w-full text-xs", props.className)}
      style={
        Object.fromEntries(
          Object.entries(props.config).map(([key, item]) => [`--color-${key}`, item.color]),
        ) as React.CSSProperties
      }
    >
      <ResponsiveContainer width="100%" height="100%">
        {props.children as React.ReactElement}
      </ResponsiveContainer>
    </div>
  );
}

export function ChartTooltipContent(props: {
  active?: boolean;
  payload?: Array<{ dataKey?: string | number; value?: number | string; color?: string }>;
  label?: string;
  config: ChartConfig;
}) {
  if (!props.active || !props.payload?.length) return null;

  return (
    <div className="min-w-36 rounded-xl border bg-card/95 px-3 py-2 text-sm shadow-[0_18px_50px_rgba(61,45,25,0.14)] backdrop-blur">
      {props.label && (
        <div className="mb-2 text-xs font-semibold text-muted-foreground">{props.label}</div>
      )}
      <div className="grid gap-1.5">
        {props.payload.map((item) => {
          const key = String(item.dataKey || "value");
          const config = props.config[key];
          return (
            <div key={key} className="flex items-center justify-between gap-5">
              <div className="flex items-center gap-2 text-muted-foreground">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: item.color || config?.color }}
                />
                <span>{config?.label || key}</span>
              </div>
              <span className="font-bold text-foreground">{item.value}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
