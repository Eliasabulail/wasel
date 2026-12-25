import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cashHeldText, minorInputText, moneyText, plainDateText } from "@/lib/models/format";
import {
  useApproveHandoverMutation, useCreateHandoverMutation,
  useCreateSettlementMutation, useHandovers, useSettlements,
} from "@/lib/queries/cash";
import { useMerchantOptions } from "@/lib/queries/companies";
import { useDrivers } from "@/lib/queries/drivers";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useCashScreen() {
  const { lang, user } = useUi();
  const qc = useQueryClient();
  const [received, setReceived] = useState<Record<string, string>>({});
  const [merchantId, setMerchantId] = useState("");
  const [msg, setMsg] = useState("");
  const handovers = useHandovers(!!user);
  const settlements = useSettlements(!!user);
  const canDrivers = !!user && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(user.role);
  const drivers = useDrivers(canDrivers);
  const merchants = useMerchantOptions(!!user);
  const done = (m: string) => { qc.invalidateQueries(); setMsg(m); };
  const approve = useApproveHandoverMutation({
    onSuccess: () => done("Handover approved."), onError: (e: Error) => setMsg(e.message),
  });
  const createHandover = useCreateHandoverMutation({
    onSuccess: () => done("Handover created from unhanded collections."), onError: (e: Error) => setMsg(e.message),
  });
  const settle = useCreateSettlementMutation({
    onSuccess: (s) => done(`Settlement for ${s.merchantName}: net ${moneyText(s.netMinor, s.currency, lang)}`),
    onError: (e: Error) => setMsg(e.message),
  });
  const canApprove = user && ["accountant", "company_owner", "platform_admin"].includes(user.role);
  const onApproveHandover = (h: NonNullable<typeof handovers.data>[number]) =>
    approve.mutate({ handover: h, receivedText: received[h.id] });
  const onReceivedChange = (id: string, value: string) => setReceived({ ...received, [id]: value });
  const onCreateHandover = (driverId: string) => createHandover.mutate(driverId);
  const labels = {
    cash: t(lang, "cash"),
    handovers: t(lang, "handovers"),
    expected: t(lang, "expected"),
    received: t(lang, "received"),
    approve: t(lang, "approve"),
    noData: t(lang, "noData"),
    drivers: t(lang, "drivers"),
    cashHeld: t(lang, "cashHeld"),
    settlements: t(lang, "settlements"),
    fee: t(lang, "fee"),
    merchant: t(lang, "merchant"),
    generate: t(lang, "generate"),
  };
  const format = {
    money: (minor: Parameters<typeof moneyText>[0], currency: Parameters<typeof moneyText>[1]) => moneyText(minor, currency, lang),
    cashHeld: (cash: Parameters<typeof cashHeldText>[0]) => cashHeldText(cash, lang),
    plainDate: (iso: string) => plainDateText(iso),
    minorInput: (minor: Parameters<typeof minorInputText>[0], currency: Parameters<typeof minorInputText>[1]) => minorInputText(minor, currency),
  };
  const onMerchantIdChange = (e: React.ChangeEvent<HTMLSelectElement>) => setMerchantId(e.target.value);
  const onSettleClick = () => settle.mutate(merchantId);
  return { handovers, settlements, drivers, merchants, merchantId, received, msg, canApprove, onApproveHandover, onReceivedChange, onCreateHandover, labels, format, onMerchantIdChange, onSettleClick };
}
