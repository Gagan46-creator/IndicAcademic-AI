import { SelectHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => <select ref={ref} className={cn("flex h-10 w-full rounded-md border border-white/15 bg-black px-3 text-sm text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500", className)} {...props}>{children}</select>
);
Select.displayName = "Select";

export { Select };
