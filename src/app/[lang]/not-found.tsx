import Link from "next/link";

// Rendered inside the locale layout; language-neutral until the CMS provides the text.
export default function NotFound() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-24 text-center">
      <h1 className="font-display text-4xl font-semibold">404</h1>
      <p className="mt-4">
        <Link href="/" className="text-action underline underline-offset-4">
          Love Travel
        </Link>
      </p>
    </div>
  );
}
