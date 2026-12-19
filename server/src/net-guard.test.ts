import { describe, expect, it } from "vitest";
import { isBlockedAddress, parseSafeHttpUrl, UnsafeUrlError } from "./net-guard.js";

describe("isBlockedAddress", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.5",
    "192.168.1.20",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "::1",
    "::",
    "fe80::1",
    "fc00::1",
    "::ffff:10.0.0.1",
  ])("blocks %s", (address) => {
    expect(isBlockedAddress(address)).toBe(true);
  });

  it.each(["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])("allows public %s", (address) => {
    expect(isBlockedAddress(address)).toBe(false);
  });

  it("blocks input that is not an IP address", () => {
    expect(isBlockedAddress("example.com")).toBe(true);
  });
});

describe("parseSafeHttpUrl", () => {
  it("accepts public http and https URLs", () => {
    expect(parseSafeHttpUrl("https://example.com/list.m3u").hostname).toBe("example.com");
    expect(parseSafeHttpUrl("http://8.8.8.8/stream").hostname).toBe("8.8.8.8");
  });

  it.each(["file:///etc/passwd", "ftp://example.com/a.m3u", "javascript:alert(1)"])(
    "rejects the scheme of %s",
    (url) => {
      expect(() => parseSafeHttpUrl(url)).toThrow(UnsafeUrlError);
    },
  );

  it("rejects literal private and loopback addresses", () => {
    expect(() => parseSafeHttpUrl("http://192.168.1.1/x")).toThrow(UnsafeUrlError);
    expect(() => parseSafeHttpUrl("http://127.0.0.1:3001/api/health")).toThrow(UnsafeUrlError);
    expect(() => parseSafeHttpUrl("http://[::1]/x")).toThrow(UnsafeUrlError);
    expect(() => parseSafeHttpUrl("http://169.254.169.254/latest/meta-data")).toThrow(
      UnsafeUrlError,
    );
  });

  it("rejects URLs with embedded credentials", () => {
    expect(() => parseSafeHttpUrl("https://user:pass@example.com/a.m3u")).toThrow(UnsafeUrlError);
  });

  it("rejects strings that are not URLs", () => {
    expect(() => parseSafeHttpUrl("not a url")).toThrow(UnsafeUrlError);
  });
});
