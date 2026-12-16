import "server-only";

/**
 * Builds a conservative SMTP transport from EMAIL_SERVER.
 *
 * `smtps://` and port 465 use implicit TLS; ports such as 587 use STARTTLS.
 * Treating 465 as a plain SMTP socket is a frequent cause of "Unexpected
 * socket close" errors, so we normalise that configuration in one place.
 */
export function getMagicLinkSmtpTransport() {
  const server = process.env.EMAIL_SERVER;
  if (!server) return null;

  try {
    const url = new URL(server);
    if (url.protocol !== "smtp:" && url.protocol !== "smtps:") return null;

    const port = Number(url.port || (url.protocol === "smtps:" ? 465 : 587));
    const secure = url.protocol === "smtps:" || port === 465;
    const user = decodeURIComponent(url.username);
    const pass = decodeURIComponent(url.password);

    if (!url.hostname || !Number.isInteger(port) || port < 1 || port > 65_535 || !user || !pass) {
      return null;
    }

    return {
      host: url.hostname,
      port,
      secure,
      // Port 587 must upgrade to TLS. Never weaken certificate validation.
      requireTLS: !secure,
      auth: { user, pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      tls: { minVersion: "TLSv1.2" as const },
    };
  } catch {
    return null;
  }
}

export function isMagicLinkConfigured() {
  return Boolean(process.env.EMAIL_FROM && getMagicLinkSmtpTransport());
}
