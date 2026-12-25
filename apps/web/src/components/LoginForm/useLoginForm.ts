import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLoginMutation } from "@/lib/queries/auth";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useLoginForm() {
  const { lang, setAuth } = useUi();
  const qc = useQueryClient();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = useLoginMutation({
    onSuccess: (res) => {
      setAuth(res.token, res.user);
      qc.invalidateQueries();
      router.push(res.user.role === "driver" ? "/driver"
        : res.user.role === "merchant" ? "/merchant" : "/");
    },
  });
  const labels = {
    email: t(lang, "email"),
    password: t(lang, "password"),
    login: t(lang, "login"),
  };
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); login.mutate({ email, password }); };
  const onEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value);
  const onPasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value);
  return { email, password, login, labels, onSubmit, onEmailChange, onPasswordChange };
}
