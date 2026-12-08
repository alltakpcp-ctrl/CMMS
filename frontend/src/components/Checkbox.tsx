import { InputHTMLAttributes, forwardRef } from "react";

interface CheckboxProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(({ label, id, className = "", ...props }, ref) => (
  <label htmlFor={id} className="flex items-center gap-2 text-sm text-foreground">
    <input
      ref={ref}
      id={id}
      type="checkbox"
      className={`h-4 w-4 shrink-0 rounded-sm border-primary accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${className}`}
      {...props}
    />
    {label}
  </label>
));
Checkbox.displayName = "Checkbox";
