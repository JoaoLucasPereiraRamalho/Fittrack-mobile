import { Link, Redirect, router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSession } from "@/api/session";
import { Button, Checkbox, Notice, Screen, Text, TextField } from "@/components/ui";
import { detectedTimezone, useRegisterStudent } from "@/features/auth/api/use-auth";
import {
  apiFieldErrors,
  formErrorMessage,
  zodFieldErrors,
  type FormErrors,
} from "@/features/auth/form-errors";
import { registerStudentSchema } from "@/features/auth/schemas/auth.schema";
import { minTouchTarget, useTheme } from "@/theme";

/** "America/Sao_Paulo" → "Sao Paulo", só para mostrar o fuso detectado. */
function timezoneLabel(timezone: string): string {
  return timezone.split("/").at(-1)?.replace(/_/g, " ") ?? timezone;
}

interface RegisterFormProps {
  /** Link do convite: a conta já nasce vinculada ao treinador. */
  inviteToken?: string;
  /** Só o código: a API não vincula pelo código no cadastro, então o aluno volta ao convite. */
  inviteCode?: string;
}

/**
 * Design: app-cadastro. O consentimento de dados de saúde do protótipo entra com a anamnese (a
 * API ainda não o recebe).
 */
export function RegisterForm({ inviteToken, inviteCode }: RegisterFormProps) {
  const theme = useTheme();
  const session = useSession();
  const register = useRegisterStudent();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loadUnit, setLoadUnit] = useState<"KG" | "LBS">("KG");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const timezone = detectedTimezone();

  if (session.status === "authenticated" && !register.isPending && !inviteCode) {
    return <Redirect href="/inicio" />;
  }

  async function submit() {
    setMessage(null);
    const parsed = registerStudentSchema.safeParse({
      name,
      email: email.trim(),
      password,
      loadUnit,
      acceptedTerms,
    });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    try {
      await register.mutateAsync({ ...parsed.data, inviteToken });
      if (inviteCode)
        router.replace({ pathname: "/convite", params: { codigo: inviteCode } });
      else router.replace("/inicio");
    } catch (error) {
      setErrors(apiFieldErrors(error));
      setMessage(formErrorMessage(error));
    }
  }

  return (
    <Screen scroll>
      <Text variant="title">Criar conta</Text>
      {inviteToken ? (
        <Notice message="Sua conta já vai ficar vinculada ao treinador que convidou você." />
      ) : null}
      {message ? <Notice message={message} tone="error" /> : null}
      <TextField
        autoComplete="name"
        error={errors.name}
        label="Nome completo"
        onChangeText={setName}
        value={name}
      />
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
        autoComplete="new-password"
        error={errors.password}
        label="Senha"
        onChangeText={setPassword}
        secureTextEntry
        value={password}
      />
      <Text tone="textMuted" variant="caption">
        8 ou mais caracteres, com letra e número.
      </Text>
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="label">Fuso horário</Text>
        <Text>{timezoneLabel(timezone)}</Text>
        <Text tone="textMuted" variant="caption">
          Detectado no aparelho
        </Text>
      </View>
      <View accessibilityRole="radiogroup" style={{ gap: theme.spacing.xs }}>
        <Text variant="label">Unidade de carga</Text>
        <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
          {(["KG", "LBS"] as const).map((unit) => (
            <Pressable
              accessibilityLabel={unit === "KG" ? "Quilos" : "Libras"}
              accessibilityRole="radio"
              accessibilityState={{ selected: loadUnit === unit }}
              key={unit}
              onPress={() => setLoadUnit(unit)}
              style={{
                flex: 1,
                minHeight: minTouchTarget,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: theme.radii.md,
                borderWidth: 1,
                borderColor:
                  loadUnit === unit ? theme.colors.primary : theme.colors.border,
                backgroundColor:
                  loadUnit === unit ? theme.colors.primarySoft : theme.colors.surface,
              }}
            >
              <Text variant="label">{unit === "KG" ? "kg" : "lb"}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Checkbox
        checked={acceptedTerms}
        error={errors.acceptedTerms}
        label="Aceito os Termos e a Política de privacidade."
        onChange={setAcceptedTerms}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm }}>
        <Link asChild href="/termos">
          <Button label="Ler os Termos de uso" variant="link" />
        </Link>
        <Link asChild href="/politica-de-privacidade">
          <Button label="Ler a Política de privacidade" variant="link" />
        </Link>
      </View>
      <Button
        label="Criar conta"
        loading={register.isPending}
        onPress={() => void submit()}
      />
    </Screen>
  );
}
