export function harnessBrowserUrl(value: string, browserHostname: string) {
    if (!value) return "";
    try {
        const url = new URL(value);
        const loopback = ["127.0.0.1", "localhost", "[::1]"];
        if (loopback.includes(url.hostname) && loopback.includes(browserHostname)) url.hostname = browserHostname;
        return url.href;
    } catch { return ""; }
}
