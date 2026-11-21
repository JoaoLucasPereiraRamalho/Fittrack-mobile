import { useState } from "react";
import { Button, Notice, Screen, Text, TextField } from "@/components/ui";
import { useForgotPassword } from "@/features/auth/api/use-auth";
import {
  formErrorMessage,
  zodFieldErrors,
  type FormErrors,
} from "@/features/auth/form-errors";
import { forgotPasswordSchema } from "@/features/auth/schemas/auth.schema";

/** Design: app-recuperar. A resposta é a mesma exista ou não a conta. */
export function ForgotPasswordForm() {
  const forgot = useForgotPassword();
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit() {
    setMessage(null);
    const parsed = forgotPasswordSchema.safeParse({ email: email.trim() });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    try {
      await forgot.mutateAsync(parsed.data.email);
      setSent(true);
    } catch (error) {
      setMessage(formErrorMessage(error));
    }
  }

  return (
    <Screen scroll>
      <Text variant="title">Recuperar senha</Text>
      <Text tone="textMuted">
        Informe seu e-mail. Se houver uma conta, enviaremos um link válido por 1 hora.
      </Text>
      {message ? <Notice message={message} tone="error" /> : null}
      {sent ? (
        <Notice
          message="Se houver uma conta com este e-mail, o link chega em alguns minutos."
          tone="success"
        />
      ) : null}
      <TextField
        autoCapitalize="none"
        autoComplete="email"
        error={errors.email}
        inputMode="email"
        keyboardType="email-address"
        label="E-mail"
        onChangeText={setEmail}
        value={email}
      />
      <Button
        label="Enviar link"
        loading={forgot.isPending}
        onPress={() => void submit()}
      />
      <Notice message="Por segurança, a mensagem é a mesma exista ou não uma conta com este e-mail." />
    </Screen>
  );
}
