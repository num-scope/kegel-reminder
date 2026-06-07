import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker, type DayPickerProps } from "react-day-picker";
import { zhCN } from "react-day-picker/locale";
import { cn } from "../../lib/cn";

export type CalendarProps = DayPickerProps;

function CalendarChevron({
  orientation,
  ...iconProps
}: React.ComponentProps<typeof ChevronLeft> & { orientation?: "left" | "right" | "up" | "down" }) {
  return orientation === "left" ? <ChevronLeft {...iconProps} /> : <ChevronRight {...iconProps} />;
}

function Calendar({ className, classNames, locale = zhCN, style, ...props }: CalendarProps) {
  return (
    <DayPicker
      locale={locale}
      className={cn("bg-popover p-4", className)}
      style={{ ...style, backgroundColor: "hsl(var(--popover))" }}
      classNames={{
        root: "w-full",
        months: "relative flex flex-col gap-3",
        month: "space-y-3",
        month_caption:
          "flex h-9 items-center justify-center px-10 text-sm font-bold text-foreground",
        caption_label: "text-sm font-bold",
        nav: "absolute inset-x-0 top-4 flex items-center justify-between px-4",
        button_previous:
          "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-input bg-card text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40",
        button_next:
          "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-input bg-card text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40",
        chevron: "h-4 w-4",
        month_grid: "w-full border-collapse",
        weekdays: "grid grid-cols-7",
        weekday: "grid h-8 w-9 place-items-center text-xs font-semibold text-muted-foreground",
        week: "grid grid-cols-7",
        day: "grid h-9 w-9 place-items-center p-0 text-center text-sm",
        day_button:
          "grid h-8 w-8 place-items-center rounded-full text-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/35",
        outside: "text-muted-foreground/35",
        disabled: "pointer-events-none text-muted-foreground/30",
        today: "[&>button]:border [&>button]:border-primary/55 [&>button]:font-bold",
        selected:
          "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary [&>button]:hover:text-primary-foreground",
        ...classNames,
      }}
      components={{ Chevron: CalendarChevron }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };
