import type { FC } from "react";

interface IDynamicIcon extends React.SVGProps<SVGSVGElement> {
  icon: string;
  className?: string;
}

const DynamicIcon: FC<IDynamicIcon> = ({ icon, className }) => {
  return (
    <span aria-hidden="true" className={className}>
      {icon?.slice(0, 2) || "•"}
    </span>
  );
};

export default DynamicIcon;
