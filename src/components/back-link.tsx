import Link from "next/link";

// A quiet way up one level, shown above a page's title like a breadcrumb.
export function BackLink({
  href,
  label,
  tone = "onLight",
}: {
  href: string;
  label: string;
  tone?: "onLight" | "onDark";
}) {
  return (
    <Link
      href={href}
      className={`inline-block w-fit text-[13px] font-medium underline-offset-4 transition-colors hover:underline ${
        tone === "onDark" ? "text-white/70 hover:text-white" : "text-gray-500 hover:text-gray-900"
      }`}
    >
      {label}
    </Link>
  );
}
