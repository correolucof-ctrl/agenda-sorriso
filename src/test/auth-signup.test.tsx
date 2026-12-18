import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType } from "react";
import { Route } from "@/routes/auth";

const mock = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  resend: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  useNavigate: () => mock.navigate,
  Link: "a",
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signUp: mock.signUp,
      signInWithPassword: mock.signInWithPassword,
      resend: mock.resend,
      getSession: mock.getSession,
      onAuthStateChange: mock.onAuthStateChange,
      resetPasswordForEmail: vi.fn(),
      signInWithOAuth: vi.fn(),
    },
  },
}));

vi.mock("@/integrations/lovable/index", () => ({
  lovable: { auth: { signInWithOAuth: vi.fn() } },
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function renderAuth() {
  mock.getSession.mockResolvedValue({ data: { session: null } });
  mock.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  const Page = Route.options.component as ComponentType;
  render(<Page />);
}

describe("Cadastro e reenvio de confirmação", () => {
  it("avisa quando o e-mail já possui conta (identities vazio) em vez de fingir envio", async () => {
    mock.signUp.mockResolvedValue({
      data: { session: null, user: { id: "u1", identities: [] } },
      error: null,
    });
    renderAuth();
    const tab = screen.getByRole("tab", { name: "Criar conta" });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
    const emailInput = await screen.findByLabelText("E-mail");
    const passwordInput = await screen.findByLabelText("Senha (mínimo 8 caracteres)");
    fireEvent.change(emailInput, { target: { value: "existente@example.com" } });
    fireEvent.change(passwordInput, { target: { value: "SenhaSegura123" } });
    fireEvent.submit(emailInput.closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent("Este e-mail já tem conta");
    expect(screen.queryByText("Confira seu e-mail")).toBeNull();
  });

  it("permite reenviar o e-mail de confirmação após novo cadastro", async () => {
    mock.signUp.mockResolvedValue({
      data: { session: null, user: { id: "u2", identities: [{ id: "id-1" }] } },
      error: null,
    });
    mock.resend.mockResolvedValue({ data: {}, error: null });
    renderAuth();
    const tab = screen.getByRole("tab", { name: "Criar conta" });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
    const emailInput = await screen.findByLabelText("E-mail");
    const passwordInput = await screen.findByLabelText("Senha (mínimo 8 caracteres)");
    fireEvent.change(emailInput, { target: { value: "novo@example.com" } });
    fireEvent.change(passwordInput, { target: { value: "SenhaSegura123" } });
    fireEvent.submit(emailInput.closest("form")!);

    const resendBtn = await screen.findByRole("button", { name: "Reenviar e-mail de confirmação" });
    fireEvent.click(resendBtn);
    await waitFor(() =>
      expect(mock.resend).toHaveBeenCalledWith({
        type: "signup",
        email: "novo@example.com",
        options: { emailRedirectTo: `${window.location.origin}/auth` },
      }),
    );
  });

  it("oferece reenvio quando o login falha por e-mail ainda não confirmado", async () => {
    mock.signInWithPassword.mockResolvedValue({ error: { message: "Email not confirmed" } });
    mock.resend.mockResolvedValue({ data: {}, error: null });
    renderAuth();
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "pendente@example.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "SenhaSegura123" } });
    fireEvent.submit(screen.getByLabelText("E-mail").closest("form")!);

    const resendBtn = await screen.findByRole("button", { name: "Reenviar e-mail de confirmação" });
    fireEvent.click(resendBtn);
    await waitFor(() =>
      expect(mock.resend).toHaveBeenCalledWith({
        type: "signup",
        email: "pendente@example.com",
        options: { emailRedirectTo: `${window.location.origin}/auth` },
      }),
    );
  });
});
