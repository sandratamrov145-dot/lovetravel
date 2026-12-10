/** Absolute base URL for links in emails and shared messages. Set SITE_URL in production. */
export const siteUrl = () => (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
