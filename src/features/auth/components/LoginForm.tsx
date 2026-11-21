import { Link, Redirect, router, type Href } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useSession } from "@/api/session";
import { BrandLogo, Button, Notice, Screen, Text, TextField } from "@/components/ui";
import { TrainerOnAppError, useLogin } from "@/features/auth/api/use-auth";
import {
  apiFieldErrors,
  formErrorMessage,
  zodFieldErrors,
  type FormErrors,
} from "@/features/auth/form-errors";
import { loginSchema } from "@/features/auth/schemas/auth.schema";
import { useTheme } from "@/theme";

interface LoginFormProps {
  /** Convite aberto antes do login: depois de entrar, o aluno volta para aceitá-lo. */
  inviteToken?: string;
  inviteCode?: string;
}

function inviteHref({ inviteToken, inviteCode }: LoginFormProps): Href | null {
  if (inviteToken)
    return { pathname: "/convite/[token]", params: { token: inviteToken } };
  if (inviteCode) return { pathname: "/convite", params: { codigo: inviteCode } };
  return null;
}

/** Design: app-login. */
export function LoginForm(props: LoginFormProps) {
  const returnTo = inviteHref(props);
  const theme = useTheme();
  const session = useSession();
  const login = useLogin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [message, setMessage] = useState<string | null>(null);

  if (session.status === "authenticated" && !login.isPending && !returnTo) {
    return <Redirect href="/inicio" />;
  }

  async function submit() {
    setMessage(null);
    const parsed = loginSchema.safeParse({ email: email.trim(), password });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    try {
      await login.mutateAsync(parsed.data);
      router.replace(returnTo ?? "/inicio");
    } catch (error) {
      setErrors(apiFieldErrors(error));
      setMessage(
        error instanceof TrainerOnAppError ? error.message : formErrorMessage(error),
      );
    }
  }

  return (
    <Screen scroll contentStyle={{ paddingTop: theme.spacing.xxl * 2 }}>
      <BrandLogo />
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="display">Bem-vindo de volta</Text>
        <Text tone="textMuted">
          {returnTo
            ? "Entre para aceitar o convite."
            : "Entre para ver o treino de hoje."}
        </Text>
      </View>
      {message ? <Notice message={message} tone="error" /> : null}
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
      <TextField
        autoComplete="current-password"
        error={errors.password}
        label="Senha"
        onChangeText={setPassword}
        secureTextEntry
        value={password}
      />
      <Link
        accessibilityRole="link"
        href="/esqueci-senha"
        style={{ alignSelf: "flex-end" }}
      >
        <Text tone="primary" variant="label">
          Esqueci a senha
        </Text>
      </Link>
      <Button label="Entrar" loading={login.isPending} onPress={() => void submit()} />
      {returnTo ? null : (
        <View style={{ alignItems: "center", gap: theme.spacing.md }}>
          <Link accessibilityRole="link" href="/convite">
            <Text tone="textMuted">
              Recebeu um código de convite?{" "}
              <Text tone="primary" variant="label">
                Abrir convite
              </Text>
            </Text>
          </Link>
          <Link accessibilityRole="link" href="/cadastro">
            <Text tone="textMuted">
              Novo por aqui?{" "}
              <Text tone="primary" variant="label">
                Criar conta
              </Text>
            </Text>
          </Link>
        </View>
      )}
    </Screen>
  );
}
