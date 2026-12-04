/**
 * tests/redaction.test.ts
 * Proves: each kind of sensitive data is removed before text can reach the
 * AI, including when the writer tries to hide it (adversarial cases), and
 * that ordinary text is left alone.
 */
import { describe, expect, it } from "vitest";
import { redactSensitiveData } from "../src/security/redaction";

describe("redaction: basic types", () => {
  it("redacts email addresses", () => {
    const result = redactSensitiveData("Contact maria.popescu+test@firma-mea.ro for details.");
    expect(result.text).toBe("Contact [REDACTED_EMAIL] for details.");
    expect(result.types).toEqual(["email"]);
  });

  it("redacts phone numbers in common Romanian and international formats", () => {
    for (const phone of ["0722 123 456", "+40 722 123 456", "+40722123456", "0040-722-123-456", "(021) 312 45 67"]) {
      const result = redactSensitiveData(`Call me at ${phone} today.`);
      expect(result.text, phone).not.toMatch(/\d{3}/);
      expect(result.types, phone).toContain("phone");
    }
  });

  it("redacts IBANs with and without spaces", () => {
    for (const iban of ["RO49AAAA1B31007593840000", "RO49 AAAA 1B31 0075 9384 0000", "GB82 WEST 1234 5698 7654 32"]) {
      const result = redactSensitiveData(`Please pay into ${iban} and confirm.`);
      expect(result.text, iban).toBe("Please pay into [REDACTED_IBAN] and confirm.");
      expect(result.types, iban).toEqual(["iban"]);
    }
  });

  it("redacts a Romanian CNP (13 digits)", () => {
    const result = redactSensitiveData("CNP-ul meu este 1960229123457, verificati.");
    expect(result.text).not.toContain("1960229123457");
    expect(result.types).toContain("cnp");
  });

  it("redacts IPv4 and IPv6 addresses", () => {
    const result = redactSensitiveData("Login from 192.168.10.25 and from 2001:db8:85a3::8a2e:370:7334 and ::1.");
    expect(result.text).toBe("Login from [REDACTED_IPV4] and from [REDACTED_IPV6] and [REDACTED_IPV6].");
    expect(result.types).toEqual(["ipv4", "ipv6"]);
  });

  it("redacts URLs that carry tokens, but keeps plain URLs", () => {
    const withToken = redactSensitiveData("Reset link: https://portal.example.com/reset?token=abc123def456 was sent.");
    expect(withToken.text).toBe("Reset link: [REDACTED_URL_TOKEN] was sent.");
    expect(withToken.types).toEqual(["url_token"]);

    const withLogin = redactSensitiveData("See ftp://admin:hunter2@files.example.com/backup");
    expect(withLogin.text).toBe("See [REDACTED_URL_TOKEN]");

    const plain = redactSensitiveData("The phishing page was http://evil-login.example.net/index.html");
    expect(plain.text).toContain("http://evil-login.example.net/index.html");
    expect(plain.types).toEqual([]);
  });

  it("redacts API keys and JWTs", () => {
    const fakeKeys = [
      "sk-ant-api03-" + "A1b2C3d4E5f6G7h8I9j0",
      "AKIA" + "IOSFODNN7EXAMPLE",
      "ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8",
      "xoxb-" + "123456789012-abcdefghijkl",
    ];
    for (const key of fakeKeys) {
      const result = redactSensitiveData(`I pasted ${key} in the chat by mistake.`);
      expect(result.text, key).toBe("I pasted [REDACTED_API_KEY] in the chat by mistake.");
    }

    // A structurally valid (but meaningless) JWT built at runtime.
    const part = (value: object): string => Buffer.from(JSON.stringify(value)).toString("base64url");
    const jwt = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: "user-1", role: "admin" })}.c2lnbmF0dXJlLXBhcnQ`;
    const result = redactSensitiveData(`Token found in logs: ${jwt}`);
    expect(result.text).toBe("Token found in logs: [REDACTED_JWT]");
    expect(result.types).toEqual(["jwt"]);
  });

  it("redacts passwords written after a label, in English and Romanian", () => {
    const english = redactSensitiveData("My password: Tr0ub4dor&3 was on a sticky note.");
    expect(english.text).toBe("My password: [REDACTED_CREDENTIAL] was on a sticky note.");
    const romanian = redactSensitiveData("parola este Vara2026!");
    expect(romanian.text).toBe("parola este [REDACTED_CREDENTIAL]");
    expect(romanian.types).toEqual(["credential"]);
  });

  it("redacts payment card numbers", () => {
    const result = redactSensitiveData("Card 4111 1111 1111 1111 was charged twice.");
    expect(result.text).toBe("Card [REDACTED_CARD] was charged twice.");
  });
});

describe("redaction: adversarial cases", () => {
  it("catches emails hidden with (at) / [dot] spelling", () => {
    const result = redactSensitiveData("write to john.doe (at) example [dot] com please");
    expect(result.text).toBe("write to [REDACTED_EMAIL] please");
  });

  it("catches data split by invisible zero-width characters", () => {
    const hidden = "jo​hn@exam‍ple.com and 07​22 123 456";
    const result = redactSensitiveData(hidden);
    expect(result.text).toBe("[REDACTED_EMAIL] and [REDACTED_PHONE]");
  });

  it("catches full-width (look-alike) digits and letters", () => {
    const result = redactSensitiveData("IP is １９２.１６８.１.１ and CNP ２９６０２２９１２３４５６");
    expect(result.text).not.toMatch(/[0-9０-９]{3}/);
    expect(result.types).toEqual(["cnp", "ipv4"]);
  });

  it("catches defanged IP addresses used by security teams", () => {
    const result = redactSensitiveData("C2 server at 10[.]20[.]30[.]40 and 172(.)16(.)0(.)9");
    expect(result.text).toBe("C2 server at [REDACTED_IPV4] and [REDACTED_IPV4]");
  });

  it("catches a CNP written with separators and a lowercase IBAN", () => {
    const cnp = redactSensitiveData("id: 1 960229 123457 end");
    expect(cnp.text).not.toMatch(/\d{4}/);
    const iban = redactSensitiveData("cont ro49 aaaa 1b31 0075 9384 0000 multumesc");
    expect(iban.text).toBe("cont [REDACTED_IBAN] multumesc");
  });

  it("catches unknown long random strings (generic secrets)", () => {
    const random = "q7Zp2Lx9Vb4Nc8Md1Fg6Hj3Kt5Rw0Ys2Ua7Ei9Oo";
    const result = redactSensitiveData(`found this in the repo: ${random}`);
    expect(result.text).toBe("found this in the repo: [REDACTED_API_KEY]");
  });

  it("redacts every occurrence, not just the first", () => {
    const result = redactSensitiveData("a@b.ro, c@d.ro and e@f.ro");
    expect(result.text).toBe("[REDACTED_EMAIL], [REDACTED_EMAIL] and [REDACTED_EMAIL]");
  });

  it("handles many kinds of data in one message and lists all types", () => {
    const result = redactSensitiveData(
      "User ana@corp.ro (tel 0733 111 222) logged in from 10.0.0.7, password: abc12345, IBAN RO49AAAA1B31007593840000.",
    );
    expect(result.text).not.toMatch(/ana@|0733|10\.0\.0\.7|abc12345|RO49/);
    expect(result.types).toEqual(["credential", "email", "iban", "ipv4", "phone"]);
  });
});

describe("redaction: does not destroy normal text", () => {
  it("leaves ordinary sentences, dates, times and short numbers unchanged", () => {
    const text = "On 2026-11-16 at 10:30:45 I saw 3 people near door 12. Ticket 4521 was opened on 16.11.2026.";
    const result = redactSensitiveData(text);
    expect(result.text).toBe(text);
    expect(result.types).toEqual([]);
  });

  it("returns an empty type list when nothing was redacted", () => {
    expect(redactSensitiveData("A stranger followed me through the badge door.").types).toEqual([]);
  });
});
