import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ResetPassword } from "@/routes/reset-password";

const auth = vi.hoisted(() => ({
  subscribe: vi.fn(),
  updateUser: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => () => ({}),
  useNavigate: () => auth.navigate,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { onAuthStateChange: auth.subscribe, updateUser: auth.updateUser } },
}));
vi.mock("@/components/app/Logo", () => ({ Logo: () => null }));

describe("Recuperação de senha", () => {
  let notify: (event: string, session: object | null) => void;

  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, "", "/reset-password#type=recovery");
    auth.subscribe.mockImplementation((callback) => {
      notify = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    auth.updateUser.mockResolvedValue({ error: null });
  });

  it("não libera o formulário apenas pela presença de um fragmento na URL", () => {
    render(<ResetPassword />);
    expect(screen.queryByLabelText("Nova senha")).toBeNull();
    act(() => notify("INITIAL_SESSION", {}));
    act(() => notify("PASSWORD_RECOVERY", null));
    expect(screen.queryByLabelText("Nova senha")).toBeNull();
  });

  it("permite salvar após o evento de recuperação com sessão e bloqueia após saída", async () => {
    render(<ResetPassword />);
    act(() => notify("PASSWORD_RECOVERY", {}));
    fireEvent.change(screen.getByLabelText("Nova senha"), { target: { value: "senha-teste-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
    await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ password: "senha-teste-123" }));
    expect(auth.navigate).toHaveBeenCalledWith({ to: "/painel", replace: true });
    act(() => notify("SIGNED_OUT", null));
    expect(screen.queryByLabelText("Nova senha")).toBeNull();
  });
});
