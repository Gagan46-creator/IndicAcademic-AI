import { InputHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input ref={ref} type={type} className={cn("flex h-10 w-full rounded-md border border-white/15 bg-black px-3 py-2 text-sm text-white outline-none file:mr-4 file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-black focus:border-blue-500 focus:ring-1 focus:ring-blue-500", className)} {...props} />
  )
);
Input.displayName = "Input";

export { Input };
