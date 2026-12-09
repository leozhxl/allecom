import { expect, test } from "@playwright/test";

// Testes sem banco: protegem rotas, validação e o terminal. Fluxos com dados exigem um projeto Supabase de teste
// (E2E_EMAIL / E2E_PASSWORD) — ver o bloco "com banco" abaixo.

test("rotas protegidas redirecionam para o login", async ({ page }) => {
  for (const path of ["/ponto", "/admin", "/admin/funcionarios", "/meu-espelho"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("login exibe a marca e valida o formulário", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: /Bem-vindo/ })).toBeVisible();
  await page.getByLabel("E-mail").fill("pessoa@allecom.com.br");
  await page.getByLabel("Senha").fill("123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText(/6 caracteres/)).toBeVisible(); // o Next também injeta um role=alert vazio (route announcer)
});

test("terminal não ativado pede o código", async ({ page }) => {
  await page.goto("/terminal");
  await expect(page).toHaveURL(/\/terminal\/ativar$/);
  await page.getByLabel("Código de ativação").fill("curto");
  await page.getByRole("button", { name: "Ativar" }).click();
  await expect(page.getByText(/Código inválido/)).toBeVisible();
});

test("exportação exige autenticação", async ({ request }) => {
  const r = await request.get("/api/export?type=mensal&f=csv&m=2026-01", { maxRedirects: 0 });
  expect([307, 401]).toContain(r.status());
  const c = await request.get("/api/cron?job=daily");
  expect(c.status()).toBe(401);
});

test.describe("admin com banco", () => {
  test.skip(!process.env.E2E_ADMIN_EMAIL, "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_PASSWORD.");
  test("superadmin entra e navega pelo painel", async ({ page }) => {
    test.setTimeout(180_000); // compilação sob demanda do next dev
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(process.env.E2E_ADMIN_EMAIL!);
    await page.getByLabel("Senha").fill(process.env.E2E_ADMIN_PASSWORD!);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL(/\/admin$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    for (const [path, title] of [["/admin/funcionarios", "Funcionários"], ["/admin/escalas", "Escalas e jornadas"], ["/admin/estrutura", "Departamentos, unidades e locais"], ["/admin/configuracoes", "Configurações"], ["/admin/intelligence", "Allecom Intelligence"], ["/admin/fechamento", "Fechamento mensal"], ["/admin/auditoria", "Auditoria"], ["/admin/extras", "Extras e descargas"]] as const) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    }
    await page.goto("/admin/estrutura");
    await expect(page.getByRole("main").getByText("Operacional", { exact: true })).toBeVisible(); // departamento criado pelo seed
  });
});

test.describe("com banco", () => {
  test.skip(!process.env.E2E_EMAIL, "Defina E2E_EMAIL e E2E_PASSWORD de um usuário funcionário de teste.");
  test("registro de ponto não duplica ao clicar duas vezes", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(process.env.E2E_EMAIL!);
    await page.getByLabel("Senha").fill(process.env.E2E_PASSWORD!);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL(/\/ponto/);
    const before = await page.locator("ol li").count();
    const btn = page.getByRole("button", { name: /Registrar ponto/ });
    await Promise.all([btn.click(), btn.click({ force: true }).catch(() => null)]);
    await expect(page.getByRole("status")).toContainText("registrada");
    await page.reload();
    await expect(page.locator("ol li")).toHaveCount(before + 1);
  });
});

// Smart Check-in (sem banco): rotas do aparelho exigem sessão própria; QR nunca autentica
test("smart check-in protege as rotas do aparelho", async ({ page, request }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/\/app\/entrar$/);
  await expect(page.getByRole("button", { name: "Entrar com passkey" })).toBeVisible();
  await page.goto("/c/" + "y".repeat(43));
  await expect(page).toHaveURL(/\/ativar\?qr=expirado$/);
  await page.goto("/ativar/" + "x".repeat(43));
  await expect(page.getByText("QR Code inválido")).toBeVisible();
  expect((await request.get("/terminal/qr")).status()).toBe(401);
});
