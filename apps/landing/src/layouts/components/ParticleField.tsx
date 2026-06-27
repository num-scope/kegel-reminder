import type { CSSProperties } from "react";

type ParticleFieldProps = {
  className?: string;
  density?: "soft" | "medium" | "rich";
};

const particleSeeds = [
  [8, 18, 1.1, 5.4, 0.1, 42],
  [16, 58, 0.8, 6.8, 1.2, 70],
  [24, 34, 1.5, 7.4, 0.4, 52],
  [33, 76, 1, 6.2, 1.8, 64],
  [42, 24, 0.7, 8.2, 0.8, 46],
  [51, 66, 1.3, 5.8, 2.1, 78],
  [59, 42, 0.9, 7.8, 1.4, 58],
  [68, 84, 1.6, 6.6, 0.2, 72],
  [76, 28, 0.8, 8.8, 2.4, 50],
  [84, 62, 1.2, 6.4, 1.1, 66],
  [91, 46, 0.7, 7.2, 0.6, 56],
  [13, 88, 1.4, 8.4, 1.7, 74],
  [37, 52, 0.6, 6.9, 2.2, 48],
  [63, 72, 1.1, 8.1, 0.9, 62],
  [88, 20, 0.9, 7.6, 1.5, 54],
  [6, 70, 1.5, 6.1, 0.3, 68],
  [19, 25, 1.2, 7.1, 2.8, 86],
  [29, 82, 0.9, 8.9, 3.1, 96],
  [45, 91, 1.7, 6.3, 2.7, 110],
  [54, 18, 0.8, 7.9, 3.4, 76],
  [72, 56, 1.4, 6.7, 2.9, 92],
  [79, 78, 0.7, 8.5, 3.6, 104],
  [94, 34, 1.1, 7.3, 2.6, 82],
  [3, 42, 0.8, 8.2, 3.2, 74],
  [21, 48, 0.6, 6.5, 3.8, 58],
  [67, 31, 1.8, 7.7, 2.3, 88],
  [81, 12, 0.7, 6.9, 4.1, 70],
  [96, 88, 1.3, 8.6, 3.3, 108],
];

export default function ParticleField({
  className = "",
  density = "medium",
}: ParticleFieldProps) {
  const particles =
    density === "soft"
      ? particleSeeds.slice(0, 10)
      : density === "medium"
        ? particleSeeds.slice(0, 16)
        : particleSeeds;

  return (
    <div aria-hidden="true" className={`particle-field ${className}`}>
      <div className="particle-field__glow" />
      {particles.map(([x, y, size, duration, delay, rise], index) => (
        <span
          className="particle-field__dot"
          key={`${x}-${y}-${index}`}
          style={
            {
              "--particle-x": `${x}%`,
              "--particle-y": `${y}%`,
              "--particle-size": `${size}px`,
              "--particle-duration": `${duration}s`,
              "--particle-delay": `${delay}s`,
              "--particle-rise": `${rise}px`,
            } as CSSProperties
          }
        />
      ))}
      <span className="particle-field__ring particle-field__ring--one" />
      <span className="particle-field__ring particle-field__ring--two" />
    </div>
  );
}
