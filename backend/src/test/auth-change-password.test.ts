import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "../app";
import { prisma } from "../config/prisma";
import { Role } from "../domain/enums";

// POST /auth/senha — o próprio usuário logado (qualquer perfil) troca a senha,
// informando a senha atual.

const EMAIL = "tec.senha.test@cmms.local";
let token: string;

beforeAll(async () => {
  const passwordHash = await bcrypt.hash("senha123", 10);
  await prisma.user.create({
    data: { name: "Técnico Senha", email: EMAIL, role: Role.TECNICO, passwordHash },
  });
  const res = await request(app).post("/auth/login").send({ email: EMAIL, password: "senha123" });
  token = res.body.token as string;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /auth/senha", () => {
  it("401 sem token", async () => {
    const res = await request(app).post("/auth/senha").send({ currentPassword: "senha123", newPassword: "Nova@1234" });
    expect(res.status).toBe(401);
  });

  it("422 INVALID_CURRENT_PASSWORD quando a senha atual está errada", async () => {
    const res = await request(app)
      .post("/auth/senha")
      .set("Authorization", `Bearer ${token}`)
      .send({ currentPassword: "errada", newPassword: "Nova@1234" });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("INVALID_CURRENT_PASSWORD");
  });

  it("400 quando a nova senha não cumpre a regra forte", async () => {
    const res = await request(app)
      .post("/auth/senha")
      .set("Authorization", `Bearer ${token}`)
      .send({ currentPassword: "senha123", newPassword: "fraca" });
    expect(res.status).toBe(400);
  });

  it("400 quando a nova senha é igual à atual", async () => {
    await prisma.user.update({
      where: { email: EMAIL },
      data: { passwordHash: await bcrypt.hash("Igual@1234", 10) },
    });
    const res = await request(app)
      .post("/auth/senha")
      .set("Authorization", `Bearer ${token}`)
      .send({ currentPassword: "Igual@1234", newPassword: "Igual@1234" });
    expect(res.status).toBe(400);
    await prisma.user.update({
      where: { email: EMAIL },
      data: { passwordHash: await bcrypt.hash("senha123", 10) },
    });
  });

  it("204 troca a senha: a nova entra e a antiga deixa de funcionar", async () => {
    const res = await request(app)
      .post("/auth/senha")
      .set("Authorization", `Bearer ${token}`)
      .send({ currentPassword: "senha123", newPassword: "Nova@1234" });
    expect(res.status).toBe(204);

    const antiga = await request(app).post("/auth/login").send({ email: EMAIL, password: "senha123" });
    expect(antiga.status).toBe(401);
    const nova = await request(app).post("/auth/login").send({ email: EMAIL, password: "Nova@1234" });
    expect(nova.status).toBe(200);
  });
});
