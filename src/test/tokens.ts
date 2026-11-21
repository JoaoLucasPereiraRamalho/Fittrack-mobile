/** JWT de teste (só o payload importa; a assinatura é a API que confere). */
export function fakeAccessToken(
  sub: string,
  role: "TRAINER" | "STUDENT" = "STUDENT",
): string {
  const encode = (value: object) =>
    globalThis
      .btoa(JSON.stringify(value))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  return `${encode({ alg: "EdDSA" })}.${encode({ sub, role })}.assinatura`;
}

export function jsonResponse(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
