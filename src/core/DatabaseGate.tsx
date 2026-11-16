import { useCallback, useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { ErrorState, LoadingState } from "@/components/states";
import { prepareDatabase } from "@/db";
import { useTheme } from "@/theme";

type Status = "loading" | "ready" | "error";

interface DatabaseGateProps {
  children: ReactNode;
  prepare?: () => Promise<void>;
}

export function DatabaseGate({
  children,
  prepare = prepareDatabase,
}: DatabaseGateProps) {
  const theme = useTheme();
  const [status, setStatus] = useState<Status>("loading");

  const start = useCallback(() => {
    prepare().then(
      () => setStatus("ready"),
      () => setStatus("error"),
    );
  }, [prepare]);

  useEffect(start, [start]);

  const retry = () => {
    setStatus("loading");
    start();
  };

  if (status === "ready") {
    return children;
  }

  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        padding: theme.spacing.xl,
        backgroundColor: theme.colors.surface,
      }}
    >
      {status === "loading" ? (
        <LoadingState message="Preparando o aplicativo…" />
      ) : (
        <ErrorState
          description="Não foi possível abrir os dados salvos no aparelho."
          onRetry={retry}
          title="Falha ao iniciar"
        />
      )}
    </View>
  );
}
