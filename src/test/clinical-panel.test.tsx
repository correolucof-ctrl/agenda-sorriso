import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OnCallSettings } from "@/components/app/OnCallSettings";
import { Route } from "@/routes/_authenticated/conversas";
import type { ComponentType } from "react";

const mock = vi.hoisted(() => ({
  load: vi.fn(), save: vi.fn(), alerts: vi.fn(), update: vi.fn(), insert: vi.fn(), eq: vi.fn(),
  selected: "one", status: "human", clinic: "clinic-a",
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/clinical-on-call.functions", () => ({
  getOnCall: mock.load, saveOnCall: mock.save, getClinicalAlerts: mock.alerts, acknowledgeClinicalAlert: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ id: mock.selected }) }),
  useNavigate: () => vi.fn(), Link: "a",
}));
vi.mock("@/hooks/use-clinic", () => ({
  useClinic: () => ({ data: { id: mock.clinic } }),
  useConversations: () => ({ data: ["one", "two"].map(id => ({
    id, clinic_id: mock.clinic, contact_name: id, status: mock.status, channel: "simulador",
    last_message_at: "2026-12-16T12:00:00Z",
  })) }),
  useMessages: () => ({ data: [] }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ update: mock.update, insert: mock.insert }) },
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  mock.selected = "one";
  mock.status = "human";
  mock.clinic = "clinic-a";
});

const config = {
  primaryName: "Teste Principal", secondaryName: "Teste Secundário",
  primaryEmail: "a@example.com", secondaryEmail: "b@example.com",
  primaryPhone: "+15550100001", secondaryPhone: "+15550100002",
  professionalName: "Profissional Teste", professionalRegistration: "TESTE",
  generalGuidance: "Consulte a equipe.", approved: true,
};

it("bloqueia edição na falha de leitura e recupera os contatos ao tentar novamente", async () => {
  mock.load.mockRejectedValueOnce(new Error()).mockResolvedValueOnce({ config, notificationConfigured: true });
  render(<OnCallSettings />);
  const retry = await screen.findByText("Tentar novamente");
  expect(screen.queryByRole("checkbox")).toBeNull();
  fireEvent.click(retry);
  expect(await screen.findByLabelText("E-mail principal")).toHaveValue(config.primaryEmail);
  expect(screen.getByRole("checkbox")).not.toBeChecked();
  expect(mock.save).not.toHaveBeenCalled();
});

it("exige aprovação e contatos diferentes antes de salvar", async () => {
  mock.load.mockResolvedValue({ config, notificationConfigured: true });
  render(<OnCallSettings />);
  const field = await screen.findByLabelText("E-mail secundário");
  const form = field.closest("form")!;
  fireEvent.submit(form);
  expect(mock.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.change(field, { target: { value: config.primaryEmail } });
  fireEvent.submit(form);
  expect(mock.save).not.toHaveBeenCalled();
  fireEvent.change(field, { target: { value: config.secondaryEmail } });
  fireEvent.submit(form);
  await waitFor(() => expect(mock.save).toHaveBeenCalledWith({ data: config }));
});

function panel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Page = Route.options.component as ComponentType;
  mock.alerts.mockResolvedValue([]);
  const view = () => <QueryClientProvider client={client}><Page /></QueryClientProvider>;
  const { rerender } = render(view());
  return { client, refresh: () => rerender(view()) };
}

it("limpa o rascunho entre conversas e separa o cache dos alertas por clínica", async () => {
  const { client, refresh } = panel();
  const reply = () => screen.getByLabelText("Resposta da equipe");
  fireEvent.change(reply(), { target: { value: "Rascunho sintético" } });
  expect(reply()).toHaveValue("Rascunho sintético");
  mock.selected = "two";
  refresh();
  expect(reply()).toHaveValue("");
  mock.clinic = "clinic-b";
  refresh();
  await waitFor(() => expect(client.getQueryData(["clinical-alerts", "clinic-b"])).toEqual([]));
  expect(client.getQueryData(["clinical-alerts", "clinic-a"])).toEqual([]);
});

it.each([["bot", "Assumir atendimento", "human"], ["human", "Devolver ao agente", "bot"]])(
  "altera apenas a conversa selecionada de %s para %s", async (initial, label, target) => {
    mock.status = initial;
    mock.update.mockReturnValue({ eq: mock.eq });
    mock.eq.mockResolvedValue({ error: null });
    mock.insert.mockResolvedValue({ error: null });
    panel();
    fireEvent.click(screen.getByRole("button", { name: label }));
    await waitFor(() => expect(mock.insert).toHaveBeenCalledWith(expect.objectContaining({
      clinic_id: "clinic-a", conversation_id: "one", sender: "system",
    })));
    expect(mock.update).toHaveBeenCalledWith(expect.objectContaining({ status: target, ...(target === "bot" ? { state: {} } : {}) }));
    expect(mock.eq).toHaveBeenCalledWith("id", "one");
  },
);
